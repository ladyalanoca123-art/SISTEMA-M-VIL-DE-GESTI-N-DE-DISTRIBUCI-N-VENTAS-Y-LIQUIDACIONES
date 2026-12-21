-- Capa 9. Historial de movimientos, registro de accesos y respaldo.
-- Referencia: Capa 1, apartados 2.2 (respaldo), 7.4 (historial y gancho de acceso) y plan de la Capa 9.

-- ---------------------------------------------------------------------------
-- 1. Registro de inicios de sesión y accesos por recuperación (7.4).
-- Gancho "Custom Access Token" de Supabase Auth. Supabase Auth lo ejecuta en el servidor
-- antes de emitir cada token. Solo se registran los accesos nuevos: una renovación de la
-- misma sesión (token_refresh) no es un inicio de sesión.
-- Se guarda usuario, fecha y hora del servidor, acción y método. Nunca el token ni credenciales.
-- El token se devuelve sin cambios. Sin SECURITY DEFINER, como recomienda Supabase:
-- el rol supabase_auth_admin recibe solo lo mínimo (uso del esquema, ejecutar esta función
-- e insertar registros de acceso).
-- ---------------------------------------------------------------------------
create function public.registrar_acceso(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_metodo text := event ->> 'authentication_method';
begin
  if v_metodo is distinct from 'token_refresh' then
    insert into public.historial_movimientos (usuario_id, tabla, registro_id, accion, datos_despues)
    values (
      (event ->> 'user_id')::uuid,
      'accesos',
      event ->> 'user_id',
      case v_metodo
        when 'password' then 'iniciar sesión'
        when 'recovery' then 'acceso por recuperación de contraseña'
        else 'acceso: ' || coalesce(v_metodo, 'sin método')
      end,
      jsonb_build_object('metodo', coalesce(v_metodo, 'sin método'))
    );
  end if;
  return event;
end;
$$;

revoke execute on function public.registrar_acceso(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.registrar_acceso(jsonb) to supabase_auth_admin;
grant insert on table public.historial_movimientos to supabase_auth_admin;

-- El gancho solo puede agregar registros de acceso: nada de editar, borrar ni escribir otras cosas.
create policy historial_registro_accesos
on public.historial_movimientos
for insert
to supabase_auth_admin
with check (
  tabla = 'accesos'
  and datos_antes is null
  and motivo is null
  and registro_id = usuario_id::text
  and (accion in ('iniciar sesión', 'acceso por recuperación de contraseña') or accion like 'acceso: %')
);

-- Comprobar que el gancho está activo (Capa 9): se compara el último inicio de sesión que
-- conoce Supabase Auth con el último acceso registrado en el historial.
create function public.estado_registro_accesos()
returns table (ultimo_inicio_auth timestamptz, ultimo_registrado timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
  select (select max(u.last_sign_in_at) from auth.users u),
         (select max(h.fecha_hora) from public.historial_movimientos h where h.tabla = 'accesos');
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Consulta del historial (RF-38): por fecha, usuario, tienda o tipo de operación.
-- Solo el administrador. Se pagina hacia atrás por id.
-- ---------------------------------------------------------------------------
create index historial_movimientos_usuario_idx on public.historial_movimientos (usuario_id, fecha_hora desc);
create index historial_movimientos_tabla_idx on public.historial_movimientos (tabla, fecha_hora desc);

create function public.consultar_historial(
  p_desde timestamptz,
  p_hasta timestamptz,
  p_usuario_id uuid default null,
  p_tienda_id uuid default null,
  p_tablas text[] default null,
  p_antes_de bigint default null,
  p_limite integer default 50
)
returns table (
  id bigint,
  fecha_hora timestamptz,
  usuario_id uuid,
  usuario text,
  tabla text,
  registro_id text,
  accion text,
  datos_antes jsonb,
  datos_despues jsonb,
  motivo text
)
language plpgsql
stable
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
  select h.id, h.fecha_hora, h.usuario_id, u.nombre, h.tabla, h.registro_id, h.accion, h.datos_antes, h.datos_despues, h.motivo
  from public.historial_movimientos h
  left join public.usuarios u on u.id = h.usuario_id
  where h.fecha_hora >= p_desde and h.fecha_hora < p_hasta
    and (p_usuario_id is null or h.usuario_id = p_usuario_id)
    and (p_tablas is null or h.tabla = any (p_tablas))
    and (
      p_tienda_id is null
      or coalesce(h.datos_despues, h.datos_antes) ->> 'tienda_id' = p_tienda_id::text
      or (h.tabla = 'tiendas' and h.registro_id = p_tienda_id::text)
    )
    and (p_antes_de is null or h.id < p_antes_de)
  order by h.id desc
  limit least(greatest(coalesce(p_limite, 50), 1), 200);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Respaldo (2.2).
-- La copia nocturna la hace una tarea programada fuera de la app y deja constancia aquí,
-- sin datos del negocio: solo fecha, nombre del archivo cifrado, tamaño y huella.
-- La app solo puede leerla (administrador).
-- ---------------------------------------------------------------------------
create table public.registro_respaldos (
  id bigint generated always as identity primary key,
  fecha_hora timestamptz not null default now(),
  tipo text not null check (tipo in ('nocturno', 'prueba de restauración')),
  archivo text,
  bytes bigint,
  sha256 text,
  nota text
);
alter table public.registro_respaldos enable row level security;
revoke all on table public.registro_respaldos from anon, authenticated;
grant select on table public.registro_respaldos to authenticated;
create policy registro_respaldos_administrador on public.registro_respaldos for select to authenticated
using ((select public.es_administrador()));
create trigger registro_respaldos_auditar after insert or update or delete on public.registro_respaldos
for each row execute function public.auditar_cambio();

-- Exportación manual completa (solo administrador). Queda en el historial.
-- Devuelve todas las tablas del sistema; la app la descarga como archivo y advierte
-- que contiene datos financieros.
create function public.exportar_datos()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tabla text;
  v_filas jsonb;
  v_tablas jsonb := '{}';
begin
  perform public.exigir_administrador();
  for v_tabla in
    select c.relname from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
    order by c.relname
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from public.%I t', v_tabla) into v_filas;
    v_tablas := v_tablas || jsonb_build_object(v_tabla, v_filas);
  end loop;
  insert into public.historial_movimientos (usuario_id, tabla, registro_id, accion, datos_despues)
  values ((select auth.uid()), 'respaldo', null, 'exportar datos',
    jsonb_build_object('tablas', (select count(*) from jsonb_object_keys(v_tablas))));
  return jsonb_build_object('generado_en', now(), 'formato', 'sistema-distribucion/1', 'tablas', v_tablas);
end;
$$;

revoke execute on function
  public.estado_registro_accesos(),
  public.consultar_historial(timestamptz, timestamptz, uuid, uuid, text[], bigint, integer),
  public.exportar_datos()
from public, anon;
grant execute on function
  public.estado_registro_accesos(),
  public.consultar_historial(timestamptz, timestamptz, uuid, uuid, text[], bigint, integer),
  public.exportar_datos()
to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Crédito por confianza (decisión del 21 de diciembre de 2026): además del administrador,
-- quien tiene el permiso "Puede vender al crédito" (por ejemplo, el repartidor que vende)
-- puede autorizar o retirar el crédito de una tienda. Sigue pidiendo motivo y queda en el historial.
-- ---------------------------------------------------------------------------
create or replace function public.cambiar_credito_tienda(p_tienda_id uuid, p_autorizado boolean, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_usuario_activo();
  if not (public.es_administrador() or exists (
    select 1 from public.usuarios where id = (select auth.uid()) and activo and puede_vender_credito
  )) then
    raise exception 'Solo el administrador o quien puede vender al crédito autoriza el crédito de una tienda'
      using errcode = 'insufficient_privilege';
  end if;
  if p_motivo is null or length(btrim(p_motivo)) = 0 then
    raise exception 'El motivo es obligatorio' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', case when p_autorizado then 'autorizar crédito' else 'retirar crédito' end, true);
  perform set_config('app.motivo', btrim(p_motivo), true);

  update public.tiendas
  set credito_autorizado = p_autorizado,
      credito_autorizado_por = (select auth.uid()),
      credito_autorizado_en = now(),
      credito_motivo = btrim(p_motivo)
  where id = p_tienda_id;
  if not found then
    raise exception 'El cliente no existe' using errcode = 'no_data_found';
  end if;

  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Devoluciones opcionales (respuesta a D-08, 21 de diciembre de 2026): este negocio no acepta
-- devoluciones, pero el sistema es general. El administrador las activa o desactiva en
-- Parámetros comerciales. Empiezan desactivadas. Las devoluciones ya registradas no cambian
-- y se pueden seguir consultando y anulando.
-- ---------------------------------------------------------------------------
insert into public.configuracion (clave, valor) values ('funciones', '{"devoluciones": false}')
on conflict (clave) do nothing;

create function public.devoluciones_activas()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (valor ->> 'devoluciones')::boolean from public.configuracion where clave = 'funciones'), false)
$$;

create function public.activar_devoluciones(p_activas boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  if p_activas is null then
    raise exception 'Indica si se activan o no' using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'cambiar parámetro', true);
  insert into public.configuracion (clave, valor) values ('funciones', jsonb_build_object('devoluciones', p_activas))
  on conflict (clave) do update set valor = public.configuracion.valor || excluded.valor;
  perform set_config('app.accion', '', true);
end;
$$;

create function public.exigir_devoluciones_activas()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.devoluciones_activas() then
    raise exception 'Las devoluciones están desactivadas. El administrador las activa en Parámetros comerciales.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger devoluciones_exigir_activas before insert on public.devoluciones
for each row execute function public.exigir_devoluciones_activas();

revoke execute on function public.devoluciones_activas(), public.activar_devoluciones(boolean), public.exigir_devoluciones_activas()
from public, anon;
revoke execute on function public.exigir_devoluciones_activas() from authenticated;
grant execute on function public.devoluciones_activas(), public.activar_devoluciones(boolean) to authenticated;
