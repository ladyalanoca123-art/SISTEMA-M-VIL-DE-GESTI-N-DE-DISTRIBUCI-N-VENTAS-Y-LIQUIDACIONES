-- Capa 4. Distribuciones: mercadería que se deja en cada tienda.
-- Referencia: Capa 1, apartados 3.1, 3.2, 3.3 (tablas 8, 9 y 19), 3.6, 6.1, 6.2 y 7.5.
--
-- Reglas que se aplican aquí (todas vienen del diseño aprobado, ninguna es comercial):
--   * Cantidad × Precio = Subtotal; el total lo calcula la base de datos, nunca el celular.
--   * El precio y el costo vigentes se guardan congelados en cada línea al confirmar.
--   * Solo lo confirmado cuenta: el borrador no mueve el kardex.
--   * Nada confirmado se edita ni se borra; se anula con motivo (solo el administrador).
--   * La clave de operación generada en el celular impide registrar dos veces lo mismo.
-- D-03 respondida: la mercadería va directo a las tiendas; no hay recepciones ni stock propio.
-- Pendiente (D-01): si una distribución genera una venta se resuelve en la Capa 5.

create sequence public.distribuciones_numero_seq;

create table public.distribuciones (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.distribuciones_numero_seq'),
  tienda_id uuid not null references public.tiendas (id),
  total numeric(14, 2) not null default 0 check (total >= 0),
  observacion text,
  estado text not null default 'borrador' check (estado in ('borrador', 'confirmada', 'anulada')),
  clave_operacion uuid not null unique,
  creado_por uuid references public.usuarios (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  confirmado_por uuid references public.usuarios (id),
  confirmado_en timestamptz,
  anulado_por uuid references public.usuarios (id),
  anulado_en timestamptz,
  motivo_anulacion text,
  actualizado_en timestamptz not null default now(),
  version integer not null default 1,
  check (estado <> 'confirmada' or (confirmado_por is not null and confirmado_en is not null)),
  check (estado <> 'anulada' or (anulado_en is not null and length(btrim(coalesce(motivo_anulacion, ''))) > 0))
);
alter sequence public.distribuciones_numero_seq owned by public.distribuciones.numero;
create index distribuciones_tienda_idx on public.distribuciones (tienda_id, creado_en desc);
create index distribuciones_creado_idx on public.distribuciones (creado_en desc);

comment on table public.distribuciones is 'Entrega de mercadería a una tienda (RF-13 a RF-17).';

create table public.detalle_distribucion (
  id uuid primary key default gen_random_uuid(),
  distribucion_id uuid not null references public.distribuciones (id),
  producto_id uuid not null references public.productos (id),
  cantidad numeric(12, 3) not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null check (precio_unitario > 0),
  costo_unitario numeric(12, 2) check (costo_unitario >= 0),
  subtotal numeric(14, 2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  unique (distribucion_id, producto_id)
);
create index detalle_distribucion_producto_idx on public.detalle_distribucion (producto_id);

-- Kardex: cada entrada y salida de mercadería con su documento de origen.
-- Solo se agregan movimientos; una anulación agrega el movimiento inverso.
create table public.movimientos_inventario (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  producto_id uuid not null references public.productos (id),
  tienda_id uuid not null references public.tiendas (id),
  tipo text not null check (tipo in ('entrega', 'anulacion_entrega')),
  cantidad numeric(12, 3) not null check (cantidad <> 0),
  documento_tipo text not null,
  documento_id uuid not null,
  creado_por uuid default auth.uid()
);
create index movimientos_inventario_tienda_idx on public.movimientos_inventario (tienda_id, producto_id);
create index movimientos_inventario_documento_idx on public.movimientos_inventario (documento_tipo, documento_id);

comment on table public.movimientos_inventario is 'Kardex de la mercadería en cada tienda.';

create function public.kardex_solo_agregar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'El kardex no se puede modificar ni borrar: se corrige con un movimiento inverso'
    using errcode = 'insufficient_privilege';
end;
$$;
revoke execute on function public.kardex_solo_agregar() from public, anon, authenticated;

create trigger movimientos_inventario_inmutable
before update or delete on public.movimientos_inventario
for each row execute function public.kardex_solo_agregar();
create trigger movimientos_inventario_sin_truncate
before truncate on public.movimientos_inventario
for each statement execute function public.kardex_solo_agregar();

-- Estados: borrador -> confirmada | anulada; confirmada -> anulada; anulada es final.
-- Una distribución confirmada solo puede cambiar para anularse.
create function public.distribucion_controlar_estado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.estado = 'anulada' then
    raise exception 'Una distribución anulada no se puede modificar' using errcode = 'check_violation';
  end if;
  if old.estado = 'confirmada' then
    if new.estado <> 'anulada'
       or new.tienda_id <> old.tienda_id
       or new.total <> old.total
       or new.numero <> old.numero
       or new.clave_operacion <> old.clave_operacion
       or new.confirmado_en is distinct from old.confirmado_en
       or new.confirmado_por is distinct from old.confirmado_por
       or new.observacion is distinct from old.observacion then
      raise exception 'Una distribución confirmada no se edita: solo se puede anular' using errcode = 'check_violation';
    end if;
  end if;
  new.actualizado_en := now();
  new.version := old.version + 1;
  return new;
end;
$$;
revoke execute on function public.distribucion_controlar_estado() from public, anon, authenticated;

create trigger distribuciones_controlar_estado
before update on public.distribuciones
for each row execute function public.distribucion_controlar_estado();

-- Las líneas solo cambian mientras su distribución es borrador.
create function public.detalle_distribucion_solo_borrador()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_estado text;
begin
  select estado into v_estado from public.distribuciones
  where id = coalesce(new.distribucion_id, old.distribucion_id);
  if v_estado is distinct from 'borrador' then
    raise exception 'Las líneas de una distribución confirmada o anulada no se modifican' using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
revoke execute on function public.detalle_distribucion_solo_borrador() from public, anon, authenticated;

create trigger detalle_distribucion_solo_borrador
before insert or update or delete on public.detalle_distribucion
for each row execute function public.detalle_distribucion_solo_borrador();

create trigger distribuciones_auditar after insert or update or delete on public.distribuciones
for each row execute function public.auditar_cambio();
create trigger detalle_distribucion_auditar after insert or update or delete on public.detalle_distribucion
for each row execute function public.auditar_cambio();

-- Mercadería en poder de cada tienda, por producto, calculada desde el kardex (3.6).
-- Hoy solo hay entregas; en la Capa 5 se restan ventas y devoluciones.
create view public.mercaderia_en_poder
with (security_invoker = true)
as
select
  m.tienda_id,
  m.producto_id,
  sum(m.cantidad) filter (where m.documento_tipo = 'distribucion') as entregado,
  sum(m.cantidad) as en_poder,
  max(m.fecha) as ultimo_movimiento
from public.movimientos_inventario m
group by m.tienda_id, m.producto_id;

-- ---------------------------------------------------------------------------
-- Permisos: la app solo lee. Todo cambio pasa por las funciones de abajo.
-- El costo congelado no se expone al operador (7.1).
-- ---------------------------------------------------------------------------
alter table public.distribuciones enable row level security;
alter table public.detalle_distribucion enable row level security;
alter table public.movimientos_inventario enable row level security;

revoke all on table public.distribuciones, public.detalle_distribucion, public.movimientos_inventario,
  public.mercaderia_en_poder from anon, authenticated;
revoke all on sequence public.distribuciones_numero_seq from anon, authenticated;

grant select on table public.distribuciones, public.movimientos_inventario, public.mercaderia_en_poder to authenticated;
grant select (id, distribucion_id, producto_id, cantidad, precio_unitario, subtotal)
  on table public.detalle_distribucion to authenticated;

create policy distribuciones_leer on public.distribuciones
for select to authenticated using ((select public.usuario_activo()));
create policy detalle_distribucion_leer on public.detalle_distribucion
for select to authenticated using ((select public.usuario_activo()));
create policy movimientos_inventario_leer on public.movimientos_inventario
for select to authenticated using ((select public.usuario_activo()));

-- ---------------------------------------------------------------------------
-- Funciones.
-- SECURITY DEFINER porque escriben tablas que la app no puede escribir.
-- Cada una vuelve a comprobar en ese momento que el usuario esté activo y
-- tenga permiso (7.5), tiene search_path vacío y solo la ejecuta authenticated.
-- ---------------------------------------------------------------------------

create function public.exigir_usuario_activo()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.usuario_activo() then
    raise exception 'Tu usuario no está activo' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- Guarda una distribución como borrador y, si p_confirmar es verdadero, la confirma
-- en la misma operación (todo o nada).
--   p_clave: clave de operación generada en el celular al abrir el formulario.
--   p_lineas: [{"producto_id": "...", "cantidad": 3}, ...]
--   p_id y p_version: para modificar un borrador existente.
--   p_total_esperado: el total que vio el usuario. Si al confirmar los precios
--     vigentes dan otro total, no se guarda nada y se avisa (7.5).
-- Si ya existe una distribución con esa clave, devuelve su id sin crear otra.
create function public.guardar_distribucion(
  p_clave uuid,
  p_tienda_id uuid,
  p_lineas jsonb,
  p_observacion text default null,
  p_confirmar boolean default false,
  p_total_esperado numeric default null,
  p_id uuid default null,
  p_version integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_dist public.distribuciones;
  v_id uuid;
  v_linea jsonb;
  v_producto public.productos;
  v_cantidad numeric;
  v_precio public.precios_producto;
  v_total numeric(14, 2);
  v_ahora timestamptz := now();
begin
  perform public.exigir_usuario_activo();

  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;

  -- Reintento del mismo envío: devolver lo ya registrado.
  if p_id is null then
    select * into v_dist from public.distribuciones where clave_operacion = p_clave;
    if found then
      if p_confirmar and v_dist.estado = 'borrador' then
        p_id := v_dist.id;
        p_version := v_dist.version;
      else
        return v_dist.id;
      end if;
    end if;
  end if;

  perform 1 from public.tiendas where id = p_tienda_id and activo for share;
  if not found then
    raise exception 'La tienda no existe o está inactiva' using errcode = 'check_violation';
  end if;

  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'Agrega al menos un producto' using errcode = 'check_violation';
  end if;

  if p_id is null then
    insert into public.distribuciones (tienda_id, observacion, clave_operacion, creado_por)
    values (p_tienda_id, nullif(btrim(p_observacion), ''), p_clave, v_usuario)
    on conflict (clave_operacion) do nothing
    returning * into v_dist;
    if v_dist.id is null then
      -- Dos envíos simultáneos con la misma clave: gana el primero.
      select id into v_id from public.distribuciones where clave_operacion = p_clave;
      return v_id;
    end if;
  else
    select * into v_dist from public.distribuciones where id = p_id for update;
    if not found then
      raise exception 'La distribución no existe' using errcode = 'no_data_found';
    end if;
    if v_dist.estado = 'confirmada' and p_confirmar then
      return v_dist.id;
    end if;
    if v_dist.estado <> 'borrador' then
      raise exception 'Solo se puede modificar un borrador' using errcode = 'check_violation';
    end if;
    if v_dist.creado_por is distinct from v_usuario and not public.es_administrador() then
      raise exception 'Solo quien creó el borrador o el administrador pueden modificarlo' using errcode = 'insufficient_privilege';
    end if;
    if p_version is not null and p_version <> v_dist.version then
      raise exception 'Este borrador cambió en otro celular. Vuelve a abrirlo.' using errcode = 'serialization_failure';
    end if;
    perform set_config('app.accion', 'editar borrador', true);
    delete from public.detalle_distribucion where distribucion_id = v_dist.id;
    update public.distribuciones
    set tienda_id = p_tienda_id, observacion = nullif(btrim(p_observacion), '')
    where id = v_dist.id;
  end if;

  -- Líneas con el precio y el costo vigentes ahora.
  for v_linea in select * from jsonb_array_elements(p_lineas) loop
    begin
      v_cantidad := (v_linea ->> 'cantidad')::numeric;
    exception when others then
      raise exception 'Cantidad no válida' using errcode = 'check_violation';
    end;
    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cada cantidad debe ser mayor a cero' using errcode = 'check_violation';
    end if;
    if v_cantidad <> round(v_cantidad, 3) then
      raise exception 'La cantidad admite como máximo 3 decimales' using errcode = 'check_violation';
    end if;

    select * into v_producto from public.productos where id = (v_linea ->> 'producto_id')::uuid;
    if not found or not v_producto.activo then
      raise exception 'Un producto no existe o está inactivo' using errcode = 'check_violation';
    end if;

    select * into v_precio from public.precios_producto pp
    where pp.producto_id = v_producto.id
      and pp.vigente_desde <= v_ahora
      and (pp.vigente_hasta is null or v_ahora < pp.vigente_hasta);
    if not found then
      raise exception 'El producto % no tiene precio vigente', v_producto.codigo using errcode = 'check_violation';
    end if;

    begin
      insert into public.detalle_distribucion (distribucion_id, producto_id, cantidad, precio_unitario, costo_unitario)
      values (v_dist.id, v_producto.id, v_cantidad, v_precio.precio_venta, v_precio.costo_empresa);
    exception when unique_violation then
      raise exception 'El producto % está repetido', v_producto.codigo using errcode = 'unique_violation';
    end;
  end loop;

  select coalesce(sum(subtotal), 0) into v_total from public.detalle_distribucion where distribucion_id = v_dist.id;

  if p_confirmar then
    if p_total_esperado is not null and round(p_total_esperado, 2) <> v_total then
      raise exception 'Los precios cambiaron: el total ahora es %. Revisa antes de confirmar.', v_total
        using errcode = 'SDV01';
    end if;
    perform set_config('app.accion', 'confirmar', true);
    update public.distribuciones
    set total = v_total, estado = 'confirmada', confirmado_por = v_usuario, confirmado_en = v_ahora
    where id = v_dist.id;

    insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
    select v_ahora, d.producto_id, p_tienda_id, 'entrega', d.cantidad, 'distribucion', v_dist.id, v_usuario
    from public.detalle_distribucion d
    where d.distribucion_id = v_dist.id;
  else
    perform set_config('app.accion', 'editar borrador', true);
    update public.distribuciones set total = v_total where id = v_dist.id;
  end if;

  perform set_config('app.accion', '', true);
  return v_dist.id;
end;
$$;

-- Descartar un borrador: no se borra, queda anulado con su motivo.
create function public.descartar_borrador_distribucion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dist public.distribuciones;
begin
  perform public.exigir_usuario_activo();
  select * into v_dist from public.distribuciones where id = p_id for update;
  if not found then
    raise exception 'La distribución no existe' using errcode = 'no_data_found';
  end if;
  if v_dist.estado <> 'borrador' then
    raise exception 'Solo se puede descartar un borrador' using errcode = 'check_violation';
  end if;
  if v_dist.creado_por is distinct from (select auth.uid()) and not public.es_administrador() then
    raise exception 'Solo quien creó el borrador o el administrador pueden descartarlo' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('app.accion', 'descartar borrador', true);
  perform set_config('app.motivo', 'Borrador descartado', true);
  update public.distribuciones
  set estado = 'anulada', anulado_por = (select auth.uid()), anulado_en = now(), motivo_anulacion = 'Borrador descartado'
  where id = p_id;
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- Anular una distribución confirmada (RF-17 y 3.2): solo el administrador, con motivo,
-- y solo si la tienda todavía tiene esa mercadería. Revierte el kardex.
create function public.anular_distribucion(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dist public.distribuciones;
  v_falta record;
  v_ahora timestamptz := now();
begin
  perform public.exigir_administrador();
  if length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El motivo de anulación es obligatorio' using errcode = 'check_violation';
  end if;

  select * into v_dist from public.distribuciones where id = p_id;
  if not found then
    raise exception 'La distribución no existe' using errcode = 'no_data_found';
  end if;
  -- Primero la tienda y luego el documento, siempre en este orden, para que dos
  -- operaciones sobre la misma tienda no se crucen.
  perform 1 from public.tiendas where id = v_dist.tienda_id for update;
  select * into v_dist from public.distribuciones where id = p_id for update;

  if v_dist.estado <> 'confirmada' then
    raise exception 'Solo se puede anular una distribución confirmada' using errcode = 'check_violation';
  end if;

  select p.codigo, d.cantidad, coalesce(m.en_poder, 0) as en_poder into v_falta
  from public.detalle_distribucion d
  join public.productos p on p.id = d.producto_id
  left join public.mercaderia_en_poder m on m.tienda_id = v_dist.tienda_id and m.producto_id = d.producto_id
  where d.distribucion_id = p_id and coalesce(m.en_poder, 0) < d.cantidad
  limit 1;
  if found then
    raise exception 'No se puede anular: la tienda ya no tiene % unidades de %', v_falta.cantidad, v_falta.codigo
      using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', 'anular', true);
  perform set_config('app.motivo', btrim(p_motivo), true);

  insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
  select v_ahora, d.producto_id, v_dist.tienda_id, 'anulacion_entrega', -d.cantidad, 'distribucion', p_id, (select auth.uid())
  from public.detalle_distribucion d
  where d.distribucion_id = p_id;

  update public.distribuciones
  set estado = 'anulada', anulado_por = (select auth.uid()), anulado_en = v_ahora, motivo_anulacion = btrim(p_motivo)
  where id = p_id;

  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

revoke execute on function
  public.exigir_usuario_activo(),
  public.guardar_distribucion(uuid, uuid, jsonb, text, boolean, numeric, uuid, integer),
  public.descartar_borrador_distribucion(uuid),
  public.anular_distribucion(uuid, text)
from public, anon;

grant execute on function
  public.exigir_usuario_activo(),
  public.guardar_distribucion(uuid, uuid, jsonb, text, boolean, numeric, uuid, integer),
  public.descartar_borrador_distribucion(uuid),
  public.anular_distribucion(uuid, text)
to authenticated;
