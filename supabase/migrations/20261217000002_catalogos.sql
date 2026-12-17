-- Capa 3. Catálogos: proveedores, productos, precios con vigencia, tiendas,
-- medios de pago, motivos de devolución y datos del negocio.
-- Referencia: Capa 1, apartados 3.3, 3.4, 7.1 y RF-03, RF-05 a RF-10, RF-42, RF-46, RF-56.
-- Nada es propio de un rubro o de una empresa: todo lo carga el administrador.
-- Nada se borra: los registros se desactivan.

-- ---------------------------------------------------------------------------
-- Usuarios: fecha de desactivación (3.3) y gestión por el administrador.
-- ---------------------------------------------------------------------------
alter table public.usuarios add column desactivado_en timestamptz;

-- ---------------------------------------------------------------------------
-- Proveedores (3.4). base_liquidacion queda sin valor hasta responder D-06.
-- ---------------------------------------------------------------------------
create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  identificacion_fiscal text,
  contacto text,
  telefono text,
  base_liquidacion text check (base_liquidacion in ('vendido', 'cobrado', 'recibido', 'entregado')),
  activo boolean not null default true,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  version integer not null default 1
);
create unique index proveedores_nombre_unico on public.proveedores (lower(btrim(nombre)));

-- ---------------------------------------------------------------------------
-- Productos (RF-05). La unidad es texto libre (pieza, barra, caja, kilo...).
-- ---------------------------------------------------------------------------
create table public.productos (
  id uuid primary key default gen_random_uuid(),
  proveedor_id uuid not null references public.proveedores (id),
  codigo text not null check (length(btrim(codigo)) > 0),
  codigo_barras text check (codigo_barras is null or length(btrim(codigo_barras)) > 0),
  nombre text not null check (length(btrim(nombre)) > 0),
  unidad text not null check (length(btrim(unidad)) > 0),
  categoria text,
  activo boolean not null default true,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  version integer not null default 1
);
-- Código único sin distinguir mayúsculas ni espacios al inicio o al final.
create unique index productos_codigo_unico on public.productos (upper(btrim(codigo)));
create unique index productos_codigo_barras_unico on public.productos (upper(btrim(codigo_barras))) where codigo_barras is not null;
create index productos_proveedor_idx on public.productos (proveedor_id);

-- ---------------------------------------------------------------------------
-- Precios con vigencia (RF-06, RF-07). Un cambio de precio nunca altera
-- operaciones registradas: cada precio tiene su período y no se edita.
-- ---------------------------------------------------------------------------
create table public.precios_producto (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos (id),
  precio_venta numeric(12, 2) not null check (precio_venta > 0),
  costo_empresa numeric(12, 2) check (costo_empresa >= 0),
  vigente_desde timestamptz not null,
  vigente_hasta timestamptz,
  motivo text,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  check (vigente_hasta is null or vigente_hasta > vigente_desde)
);
-- Un solo precio abierto por producto, y nunca dos que empiecen al mismo tiempo.
create unique index precios_producto_abierto_unico on public.precios_producto (producto_id) where vigente_hasta is null;
create unique index precios_producto_desde_unico on public.precios_producto (producto_id, vigente_desde);

-- ---------------------------------------------------------------------------
-- Tiendas o clientes (RF-09). El nombre es libre: como el usuario conoce al
-- cliente (nombre del local, de la persona o un apodo). Ningún cliente tiene
-- crédito por defecto (RF-46).
-- ---------------------------------------------------------------------------
create table public.tiendas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  responsable text,
  telefono text,
  direccion text,
  zona text,
  notas text,
  activo boolean not null default true,
  credito_autorizado boolean not null default false,
  credito_autorizado_por uuid references public.usuarios (id),
  credito_autorizado_en timestamptz,
  credito_motivo text,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  version integer not null default 1
);
create index tiendas_nombre_idx on public.tiendas (lower(nombre));

-- ---------------------------------------------------------------------------
-- Catálogos auxiliares y datos del negocio.
-- ---------------------------------------------------------------------------
create table public.medios_pago (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  version integer not null default 1
);
create unique index medios_pago_nombre_unico on public.medios_pago (lower(btrim(nombre)));

create table public.motivos_devolucion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  version integer not null default 1
);
create unique index motivos_devolucion_nombre_unico on public.motivos_devolucion (lower(btrim(nombre)));

-- Datos del negocio y parámetros: una fila por clave.
create table public.configuracion (
  clave text primary key check (clave ~ '^[a-z_]+$'),
  valor jsonb not null,
  actualizado_por uuid default auth.uid(),
  actualizado_en timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Control de versión y auditoría en todas las tablas.
-- ---------------------------------------------------------------------------
create trigger proveedores_marcar before update on public.proveedores for each row execute function public.marcar_actualizacion();
create trigger productos_marcar before update on public.productos for each row execute function public.marcar_actualizacion();
create trigger tiendas_marcar before update on public.tiendas for each row execute function public.marcar_actualizacion();
create trigger medios_pago_marcar before update on public.medios_pago for each row execute function public.marcar_actualizacion();
create trigger motivos_devolucion_marcar before update on public.motivos_devolucion for each row execute function public.marcar_actualizacion();

create function public.configuracion_marcar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := (select auth.uid());
  return new;
end;
$$;
revoke execute on function public.configuracion_marcar() from public, anon, authenticated;
create trigger configuracion_marcar before update on public.configuracion for each row execute function public.configuracion_marcar();

create trigger proveedores_auditar after insert or update or delete on public.proveedores for each row execute function public.auditar_cambio();
create trigger productos_auditar after insert or update or delete on public.productos for each row execute function public.auditar_cambio();
create trigger precios_producto_auditar after insert or update or delete on public.precios_producto for each row execute function public.auditar_cambio();
create trigger tiendas_auditar after insert or update or delete on public.tiendas for each row execute function public.auditar_cambio();
create trigger medios_pago_auditar after insert or update or delete on public.medios_pago for each row execute function public.auditar_cambio();
create trigger motivos_devolucion_auditar after insert or update or delete on public.motivos_devolucion for each row execute function public.auditar_cambio();
create trigger configuracion_auditar after insert or update or delete on public.configuracion for each row execute function public.auditar_cambio();

-- ---------------------------------------------------------------------------
-- Seguridad (7.1). Todo usuario activo puede leer los catálogos; solo el
-- administrador activo crea y edita. Nadie borra. Los cambios con reglas
-- propias (precios, crédito, usuarios) solo se hacen con las funciones de abajo.
-- ---------------------------------------------------------------------------
alter table public.proveedores enable row level security;
alter table public.productos enable row level security;
alter table public.precios_producto enable row level security;
alter table public.tiendas enable row level security;
alter table public.medios_pago enable row level security;
alter table public.motivos_devolucion enable row level security;
alter table public.configuracion enable row level security;

revoke all on table public.proveedores, public.productos, public.precios_producto, public.tiendas,
  public.medios_pago, public.motivos_devolucion, public.configuracion from anon, authenticated;

grant select on table public.proveedores, public.productos, public.tiendas,
  public.medios_pago, public.motivos_devolucion, public.configuracion to authenticated;
-- El operador no ve costos: el costo solo se lee con una función del administrador.
grant select (id, producto_id, precio_venta, vigente_desde, vigente_hasta, motivo, creado_por, creado_en)
  on table public.precios_producto to authenticated;

grant insert (nombre, identificacion_fiscal, contacto, telefono, activo),
  update (nombre, identificacion_fiscal, contacto, telefono, activo) on table public.proveedores to authenticated;
grant insert (proveedor_id, codigo, codigo_barras, nombre, unidad, categoria, activo),
  update (proveedor_id, codigo, codigo_barras, nombre, unidad, categoria, activo) on table public.productos to authenticated;
-- El crédito de una tienda no se puede cambiar con un update directo (ver cambiar_credito_tienda).
grant insert (nombre, responsable, telefono, direccion, zona, notas, activo),
  update (nombre, responsable, telefono, direccion, zona, notas, activo) on table public.tiendas to authenticated;
grant insert (nombre, activo), update (nombre, activo) on table public.medios_pago to authenticated;
grant insert (nombre, activo), update (nombre, activo) on table public.motivos_devolucion to authenticated;
grant insert (clave, valor), update (clave, valor) on table public.configuracion to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['proveedores', 'productos', 'tiendas', 'medios_pago', 'motivos_devolucion', 'configuracion'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.usuario_activo()))', t || '_leer', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.es_administrador()))', t || '_crear_admin', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.es_administrador())) with check ((select public.es_administrador()))', t || '_editar_admin', t);
  end loop;
end;
$$;

create policy precios_producto_leer on public.precios_producto
for select to authenticated using ((select public.usuario_activo()));

-- ---------------------------------------------------------------------------
-- Funciones del administrador.
-- SECURITY DEFINER porque escriben columnas que la app no puede escribir
-- directamente. Cada una comprueba primero que quien llama sea un
-- administrador activo, tiene search_path vacío y solo la ejecuta authenticated.
-- ---------------------------------------------------------------------------

create function public.exigir_administrador()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.es_administrador() then
    raise exception 'Solo el administrador puede hacer esta operación' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- Precio vigente de un producto en una fecha (por defecto, ahora).
create function public.precio_vigente(p_producto_id uuid, p_fecha timestamptz default now())
returns numeric
language sql
stable
set search_path = ''
as $$
  select pp.precio_venta
  from public.precios_producto pp
  where pp.producto_id = p_producto_id
    and pp.vigente_desde <= p_fecha
    and (pp.vigente_hasta is null or p_fecha < pp.vigente_hasta)
$$;

-- Cambiar precio (RF-07): el precio actual se cierra donde empieza el nuevo.
-- No se aceptan fechas pasadas, para no alterar operaciones ya registradas.
create function public.cambiar_precio(
  p_producto_id uuid,
  p_precio_venta numeric,
  p_costo_empresa numeric default null,
  p_vigente_desde timestamptz default null,
  p_motivo text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_desde timestamptz := coalesce(p_vigente_desde, now());
  v_ultimo public.precios_producto;
  v_id uuid;
begin
  perform public.exigir_administrador();
  if p_precio_venta is null or p_precio_venta <= 0 then
    raise exception 'El precio de venta debe ser mayor a cero' using errcode = 'check_violation';
  end if;
  if v_desde < now() - interval '1 minute' then
    raise exception 'La vigencia no puede empezar en el pasado' using errcode = 'check_violation';
  end if;

  perform 1 from public.productos where id = p_producto_id for update;
  if not found then
    raise exception 'El producto no existe' using errcode = 'no_data_found';
  end if;

  select * into v_ultimo from public.precios_producto
  where producto_id = p_producto_id
  order by vigente_desde desc
  limit 1;

  if v_ultimo.id is not null and v_desde <= v_ultimo.vigente_desde then
    raise exception 'La vigencia debe empezar después del último precio registrado' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', 'cambiar precio', true);
  perform set_config('app.motivo', coalesce(p_motivo, ''), true);

  if v_ultimo.id is not null then
    update public.precios_producto set vigente_hasta = v_desde where id = v_ultimo.id;
  end if;

  insert into public.precios_producto (producto_id, precio_venta, costo_empresa, vigente_desde, motivo, creado_por)
  values (p_producto_id, round(p_precio_venta, 2), round(p_costo_empresa, 2), v_desde, nullif(btrim(p_motivo), ''), (select auth.uid()))
  returning id into v_id;

  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
  return v_id;
end;
$$;

-- Crear un producto con su primer precio en una sola operación.
create function public.crear_producto(
  p_proveedor_id uuid,
  p_codigo text,
  p_nombre text,
  p_unidad text,
  p_precio_venta numeric,
  p_costo_empresa numeric default null,
  p_codigo_barras text default null,
  p_categoria text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.exigir_administrador();
  insert into public.productos (proveedor_id, codigo, codigo_barras, nombre, unidad, categoria, creado_por)
  values (p_proveedor_id, btrim(p_codigo), nullif(btrim(p_codigo_barras), ''), btrim(p_nombre), btrim(p_unidad),
          nullif(btrim(p_categoria), ''), (select auth.uid()))
  returning id into v_id;
  perform public.cambiar_precio(v_id, p_precio_venta, p_costo_empresa, now(), 'Precio inicial');
  return v_id;
end;
$$;

-- Historial de precios con costo: solo para el administrador.
create function public.precios_con_costo(p_producto_id uuid)
returns table (
  id uuid,
  precio_venta numeric,
  costo_empresa numeric,
  vigente_desde timestamptz,
  vigente_hasta timestamptz,
  motivo text,
  creado_en timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
    select pp.id, pp.precio_venta, pp.costo_empresa, pp.vigente_desde, pp.vigente_hasta, pp.motivo, pp.creado_en
    from public.precios_producto pp
    where pp.producto_id = p_producto_id
    order by pp.vigente_desde desc;
end;
$$;

-- Autorizar o retirar el crédito de un cliente (RF-46). Siempre con motivo.
create function public.cambiar_credito_tienda(p_tienda_id uuid, p_autorizado boolean, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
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

-- Cuentas creadas en Supabase Auth que todavía no tienen perfil en la app.
-- El administrador crea o invita la cuenta en Supabase y aquí le asigna nombre y rol.
create function public.cuentas_sin_perfil()
returns table (id uuid, correo text, creado_en timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
    select u.id, u.email::text, u.created_at
    from auth.users u
    where not exists (select 1 from public.usuarios p where p.id = u.id)
    order by u.created_at desc;
end;
$$;

-- Correos de los usuarios con perfil: solo para el administrador.
create function public.correos_usuarios()
returns table (id uuid, correo text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
    select u.id, u.email::text
    from auth.users u
    join public.usuarios p on p.id = u.id;
end;
$$;

-- Dar de alta a una cuenta en la app (RF-03). Los permisos empiezan desactivados.
create function public.registrar_usuario(p_id uuid, p_nombre text, p_rol text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  if not exists (select 1 from auth.users where id = p_id) then
    raise exception 'La cuenta no existe en Supabase Auth' using errcode = 'no_data_found';
  end if;
  insert into public.usuarios (id, nombre, rol) values (p_id, btrim(p_nombre), p_rol);
end;
$$;

-- Cambiar nombre, rol, estado o permisos de un usuario (RF-03, RF-56).
-- El administrador no puede quitarse a sí mismo el rol ni desactivarse, y
-- siempre debe quedar al menos un administrador activo.
create function public.actualizar_usuario(
  p_id uuid,
  p_nombre text,
  p_rol text,
  p_activo boolean,
  p_puede_vender_credito boolean,
  p_puede_registrar_pagos boolean,
  p_puede_ver_deudas boolean,
  p_motivo text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actual public.usuarios;
begin
  perform public.exigir_administrador();
  select * into v_actual from public.usuarios where id = p_id for update;
  if v_actual.id is null then
    raise exception 'El usuario no existe' using errcode = 'no_data_found';
  end if;

  if p_id = (select auth.uid()) and (p_rol <> 'administrador' or not p_activo) then
    raise exception 'No puedes quitarte el rol de administrador ni desactivarte' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion',
    case
      when v_actual.activo and not p_activo then 'desactivar usuario'
      when v_actual.rol <> p_rol or v_actual.activo <> p_activo then 'cambiar rol o estado'
      when (v_actual.puede_vender_credito, v_actual.puede_registrar_pagos, v_actual.puede_ver_deudas)
           is distinct from (p_puede_vender_credito, p_puede_registrar_pagos, p_puede_ver_deudas) then 'cambiar permisos'
      else 'editar'
    end, true);
  perform set_config('app.motivo', coalesce(btrim(p_motivo), ''), true);

  update public.usuarios
  set nombre = btrim(p_nombre),
      rol = p_rol,
      activo = p_activo,
      puede_vender_credito = p_puede_vender_credito,
      puede_registrar_pagos = p_puede_registrar_pagos,
      puede_ver_deudas = p_puede_ver_deudas,
      desactivado_en = case
        when not p_activo and v_actual.activo then now()
        when p_activo then null
        else v_actual.desactivado_en
      end
  where id = p_id;

  if not exists (select 1 from public.usuarios where rol = 'administrador' and activo) then
    raise exception 'Debe quedar al menos un administrador activo' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

revoke execute on function
  public.exigir_administrador(),
  public.precio_vigente(uuid, timestamptz),
  public.cambiar_precio(uuid, numeric, numeric, timestamptz, text),
  public.crear_producto(uuid, text, text, text, numeric, numeric, text, text),
  public.precios_con_costo(uuid),
  public.cambiar_credito_tienda(uuid, boolean, text),
  public.cuentas_sin_perfil(),
  public.correos_usuarios(),
  public.registrar_usuario(uuid, text, text),
  public.actualizar_usuario(uuid, text, text, boolean, boolean, boolean, boolean, text)
from public, anon;

grant execute on function
  public.exigir_administrador(),
  public.precio_vigente(uuid, timestamptz),
  public.cambiar_precio(uuid, numeric, numeric, timestamptz, text),
  public.crear_producto(uuid, text, text, text, numeric, numeric, text, text),
  public.precios_con_costo(uuid),
  public.cambiar_credito_tienda(uuid, boolean, text),
  public.cuentas_sin_perfil(),
  public.correos_usuarios(),
  public.registrar_usuario(uuid, text, text),
  public.actualizar_usuario(uuid, text, text, boolean, boolean, boolean, boolean, text)
to authenticated;

-- Medio de pago básico, común a cualquier negocio. El resto lo agrega el administrador.
insert into public.medios_pago (nombre) values ('Efectivo');
