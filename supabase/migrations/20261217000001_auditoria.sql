-- Capa 3. Historial de movimientos (auditoría base).
-- Referencia: Capa 1, apartados 3.3 (tabla 20) y 7.4.
-- Cada cambio de datos queda registrado por disparadores de la base de datos,
-- aunque se haga fuera de la app. Nadie puede editar ni borrar el historial.

create table public.historial_movimientos (
  id bigint generated always as identity primary key,
  fecha_hora timestamptz not null default now(),
  usuario_id uuid,
  tabla text not null,
  registro_id text,
  accion text not null,
  datos_antes jsonb,
  datos_despues jsonb,
  motivo text
);

create index historial_movimientos_fecha_idx on public.historial_movimientos (fecha_hora desc);
create index historial_movimientos_registro_idx on public.historial_movimientos (tabla, registro_id);

comment on table public.historial_movimientos is 'Auditoría: quién cambió qué y cuándo. Solo se agregan registros.';

-- El historial no se puede modificar ni borrar, ni siquiera por el dueño de la base.
create function public.historial_solo_agregar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'El historial de movimientos no se puede modificar ni borrar'
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger historial_movimientos_inmutable
before update or delete on public.historial_movimientos
for each row execute function public.historial_solo_agregar();

create trigger historial_movimientos_sin_truncate
before truncate on public.historial_movimientos
for each statement execute function public.historial_solo_agregar();

-- Disparador genérico de auditoría.
-- La acción y el motivo pueden venir de la función que hace el cambio
-- (por ejemplo "cambiar precio" o "autorizar crédito"), mediante las variables
-- de transacción app.accion y app.motivo. Si no vienen, se usa crear o editar.
-- SECURITY DEFINER: la app no tiene permiso de escritura sobre el historial;
-- solo este disparador puede agregar registros. search_path vacío y sin
-- permiso de ejecución para nadie más.
create function public.auditar_cambio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_accion text := nullif(current_setting('app.accion', true), '');
  v_motivo text := nullif(current_setting('app.motivo', true), '');
  v_antes jsonb;
  v_despues jsonb;
  v_id text;
begin
  if tg_op = 'INSERT' then
    v_despues := to_jsonb(new);
    v_id := v_despues ->> 'id';
    v_accion := coalesce(v_accion, 'crear');
  elsif tg_op = 'UPDATE' then
    v_antes := to_jsonb(old);
    v_despues := to_jsonb(new);
    if v_antes = v_despues then
      return new;
    end if;
    v_id := v_despues ->> 'id';
    v_accion := coalesce(v_accion, 'editar');
  else
    v_antes := to_jsonb(old);
    v_id := v_antes ->> 'id';
    v_accion := coalesce(v_accion, 'eliminar');
  end if;

  insert into public.historial_movimientos (usuario_id, tabla, registro_id, accion, datos_antes, datos_despues, motivo)
  values ((select auth.uid()), tg_table_name, v_id, v_accion, v_antes, v_despues, v_motivo);

  return coalesce(new, old);
end;
$$;

revoke execute on function public.auditar_cambio() from public, anon, authenticated;
revoke execute on function public.historial_solo_agregar() from public, anon, authenticated;

-- Solo el administrador activo puede leer el historial (RF-38). Nadie escribe desde la app.
alter table public.historial_movimientos enable row level security;
revoke all on table public.historial_movimientos from anon, authenticated;
grant select on table public.historial_movimientos to authenticated;

create policy historial_solo_administrador
on public.historial_movimientos
for select
to authenticated
using ((select public.es_administrador()));

-- La tabla de usuarios (Capa 2) también queda auditada.
create trigger usuarios_auditar
after insert or update or delete on public.usuarios
for each row execute function public.auditar_cambio();
