-- Capa 5. Ventas al contado y al crédito, y devoluciones.
-- Referencia: Capa 1, apartados 3.1, 3.2, 3.3 (tablas 10 a 15 y 21), 3.6, 3.7, 6.3 y 7.5.
--
-- Decisiones de lady aplicadas aquí:
--   D-01: cada tienda tiene su forma de trabajo (modalidad), elegida por el administrador:
--         * consignacion: la tienda paga solo lo que vende; las ventas se registran aparte.
--         * firme: la tienda debe todo lo entregado; al confirmar la distribución se genera
--           su venta en la misma operación (RF-49), con la condición de pago elegida al distribuir.
--         No hay valor por defecto: hasta que se elija, la tienda no recibe distribuciones.
--   D-03: sin stock propio.
-- Reglas del diseño (no comerciales):
--   * Venta al contado = venta + cobro + aplicación + reparto en una sola operación; saldo 0 (RF-47).
--   * Venta al crédito solo a clientes autorizados y por usuarios con permiso; saldo = total (RF-48).
--   * Sin intereses, vencimientos ni límites de crédito (D-28).
--   * No se vende ni se devuelve más de lo que la tienda tiene en su poder (RF-19, RF-22).
--   * Solo el administrador anula, con motivo; anular revierte el kardex (3.2).
-- Pendientes: D-25 (devoluciones de tiendas en firme y su efecto en la deuda), D-08 (destino
-- de lo devuelto), D-27 (se mantiene: una venta al contado exige el pago completo).

-- ---------------------------------------------------------------------------
-- Forma de trabajo de cada tienda (D-01).
-- ---------------------------------------------------------------------------
alter table public.tiendas
  add column modalidad text check (modalidad in ('consignacion', 'firme'));
comment on column public.tiendas.modalidad is
  'consignacion: paga solo lo vendido. firme: debe todo lo entregado. Vacío: todavía no definida.';
grant insert (modalidad), update (modalidad) on table public.tiendas to authenticated;

-- ---------------------------------------------------------------------------
-- Kardex: nuevos tipos de movimiento.
-- ---------------------------------------------------------------------------
alter table public.movimientos_inventario drop constraint movimientos_inventario_tipo_check;
alter table public.movimientos_inventario add constraint movimientos_inventario_tipo_check check (tipo in (
  'entrega', 'anulacion_entrega', 'venta', 'anulacion_venta', 'devolucion', 'anulacion_devolucion'
));

-- ---------------------------------------------------------------------------
-- Ventas.
-- ---------------------------------------------------------------------------
create sequence public.ventas_numero_seq;
create table public.ventas (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.ventas_numero_seq'),
  tienda_id uuid not null references public.tiendas (id),
  condicion_pago text not null check (condicion_pago in ('contado', 'credito')),
  distribucion_id uuid unique references public.distribuciones (id),
  total numeric(14, 2) not null check (total > 0),
  observacion text,
  estado text not null default 'confirmada' check (estado in ('borrador', 'confirmada', 'anulada')),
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
alter sequence public.ventas_numero_seq owned by public.ventas.numero;
create index ventas_tienda_idx on public.ventas (tienda_id, creado_en desc);
create index ventas_creado_idx on public.ventas (creado_en desc);

create table public.detalle_venta (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references public.ventas (id),
  producto_id uuid not null references public.productos (id),
  cantidad numeric(12, 3) not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null check (precio_unitario > 0),
  costo_unitario numeric(12, 2) check (costo_unitario >= 0),
  subtotal numeric(14, 2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  unique (venta_id, producto_id)
);
create index detalle_venta_producto_idx on public.detalle_venta (producto_id);

-- ---------------------------------------------------------------------------
-- Cobros. En esta capa solo nace el cobro de una venta al contado; los pagos
-- en cuotas de las ventas al crédito llegan en la Capa 6.
-- ---------------------------------------------------------------------------
create sequence public.cobros_numero_seq;
create table public.cobros (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.cobros_numero_seq'),
  tienda_id uuid not null references public.tiendas (id),
  fecha timestamptz not null default now(),
  monto numeric(14, 2) not null check (monto > 0),
  medio_pago_id uuid not null references public.medios_pago (id),
  referencia text,
  venta_contado_id uuid unique references public.ventas (id),
  estado text not null default 'confirmado' check (estado in ('borrador', 'confirmado', 'anulado')),
  clave_operacion uuid unique,
  creado_por uuid references public.usuarios (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  confirmado_por uuid references public.usuarios (id),
  confirmado_en timestamptz,
  anulado_por uuid references public.usuarios (id),
  anulado_en timestamptz,
  motivo_anulacion text,
  actualizado_en timestamptz not null default now(),
  version integer not null default 1,
  check (estado <> 'anulado' or (anulado_en is not null and length(btrim(coalesce(motivo_anulacion, ''))) > 0))
);
alter sequence public.cobros_numero_seq owned by public.cobros.numero;
create index cobros_tienda_idx on public.cobros (tienda_id, fecha desc);

create table public.aplicacion_cobro (
  id uuid primary key default gen_random_uuid(),
  cobro_id uuid not null references public.cobros (id),
  venta_id uuid not null references public.ventas (id),
  monto_aplicado numeric(14, 2) not null check (monto_aplicado > 0),
  creado_por uuid references public.usuarios (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  anulado_por uuid references public.usuarios (id),
  anulado_en timestamptz,
  motivo_anulacion text
);
create index aplicacion_cobro_venta_idx on public.aplicacion_cobro (venta_id) where anulado_en is null;
create index aplicacion_cobro_cobro_idx on public.aplicacion_cobro (cobro_id);

create table public.reparto_cobro (
  id uuid primary key default gen_random_uuid(),
  aplicacion_cobro_id uuid not null references public.aplicacion_cobro (id),
  detalle_venta_id uuid not null references public.detalle_venta (id),
  producto_id uuid not null references public.productos (id),
  monto numeric(14, 2) not null check (monto > 0),
  regla_usada text not null,
  creado_en timestamptz not null default now(),
  anulado_en timestamptz
);
create index reparto_cobro_aplicacion_idx on public.reparto_cobro (aplicacion_cobro_id);

-- ---------------------------------------------------------------------------
-- Devoluciones.
-- ---------------------------------------------------------------------------
create sequence public.devoluciones_numero_seq;
create table public.devoluciones (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.devoluciones_numero_seq'),
  tienda_id uuid not null references public.tiendas (id),
  venta_id uuid references public.ventas (id),
  total numeric(14, 2) not null check (total >= 0),
  observacion text,
  estado text not null default 'confirmada' check (estado in ('borrador', 'confirmada', 'anulada')),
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
alter sequence public.devoluciones_numero_seq owned by public.devoluciones.numero;
create index devoluciones_tienda_idx on public.devoluciones (tienda_id, creado_en desc);

create table public.detalle_devolucion (
  id uuid primary key default gen_random_uuid(),
  devolucion_id uuid not null references public.devoluciones (id),
  producto_id uuid not null references public.productos (id),
  cantidad numeric(12, 3) not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null check (precio_unitario > 0),
  costo_unitario numeric(12, 2) check (costo_unitario >= 0),
  subtotal numeric(14, 2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  motivo_id uuid not null references public.motivos_devolucion (id),
  unique (devolucion_id, producto_id)
);

-- ---------------------------------------------------------------------------
-- Documentos confirmados: solo pueden pasar a anulados; las líneas no cambian.
-- ---------------------------------------------------------------------------
create function public.documento_controlar_estado()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_antes jsonb := to_jsonb(old) - array['estado', 'anulado_por', 'anulado_en', 'motivo_anulacion', 'actualizado_en', 'version'];
  v_despues jsonb := to_jsonb(new) - array['estado', 'anulado_por', 'anulado_en', 'motivo_anulacion', 'actualizado_en', 'version'];
begin
  if old.estado in ('anulada', 'anulado') then
    raise exception 'Un documento anulado no se puede modificar' using errcode = 'check_violation';
  end if;
  if old.estado in ('confirmada', 'confirmado') and (new.estado not in ('anulada', 'anulado') or v_antes <> v_despues) then
    raise exception 'Un documento confirmado no se edita: solo se puede anular' using errcode = 'check_violation';
  end if;
  new.actualizado_en := now();
  new.version := old.version + 1;
  return new;
end;
$$;
revoke execute on function public.documento_controlar_estado() from public, anon, authenticated;

create trigger ventas_controlar_estado before update on public.ventas
for each row execute function public.documento_controlar_estado();
create trigger cobros_controlar_estado before update on public.cobros
for each row execute function public.documento_controlar_estado();
create trigger devoluciones_controlar_estado before update on public.devoluciones
for each row execute function public.documento_controlar_estado();

-- Las líneas de ventas y devoluciones, y los repartos, nunca se modifican ni se borran
-- (estos documentos nacen confirmados). Aplicación y reparto solo pueden marcarse anulados.
create function public.lineas_inmutables()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and tg_table_name in ('aplicacion_cobro', 'reparto_cobro') then
    if to_jsonb(old) ->> 'anulado_en' is null and to_jsonb(new) ->> 'anulado_en' is not null
       and (to_jsonb(old) - array['anulado_en', 'anulado_por', 'motivo_anulacion'])
         = (to_jsonb(new) - array['anulado_en', 'anulado_por', 'motivo_anulacion']) then
      return new;
    end if;
  end if;
  raise exception 'Este registro no se modifica ni se borra: se anula con su documento' using errcode = 'check_violation';
end;
$$;
revoke execute on function public.lineas_inmutables() from public, anon, authenticated;

create trigger detalle_venta_inmutable before update or delete on public.detalle_venta
for each row execute function public.lineas_inmutables();
create trigger detalle_devolucion_inmutable before update or delete on public.detalle_devolucion
for each row execute function public.lineas_inmutables();
create trigger aplicacion_cobro_inmutable before update or delete on public.aplicacion_cobro
for each row execute function public.lineas_inmutables();
create trigger reparto_cobro_inmutable before update or delete on public.reparto_cobro
for each row execute function public.lineas_inmutables();

create trigger ventas_auditar after insert or update or delete on public.ventas
for each row execute function public.auditar_cambio();
create trigger detalle_venta_auditar after insert or update or delete on public.detalle_venta
for each row execute function public.auditar_cambio();
create trigger cobros_auditar after insert or update or delete on public.cobros
for each row execute function public.auditar_cambio();
create trigger aplicacion_cobro_auditar after insert or update or delete on public.aplicacion_cobro
for each row execute function public.auditar_cambio();
create trigger reparto_cobro_auditar after insert or update or delete on public.reparto_cobro
for each row execute function public.auditar_cambio();
create trigger devoluciones_auditar after insert or update or delete on public.devoluciones
for each row execute function public.auditar_cambio();
create trigger detalle_devolucion_auditar after insert or update or delete on public.detalle_devolucion
for each row execute function public.auditar_cambio();

-- ---------------------------------------------------------------------------
-- Cálculos derivados (3.6): nunca se guardan a mano.
-- ---------------------------------------------------------------------------

-- Entregado, vendido, devuelto y en poder de la tienda, por producto.
create or replace view public.mercaderia_en_poder
with (security_invoker = true)
as
select
  m.tienda_id,
  m.producto_id,
  coalesce(sum(m.cantidad) filter (where m.documento_tipo = 'distribucion'), 0) as entregado,
  sum(m.cantidad) as en_poder,
  max(m.fecha) as ultimo_movimiento,
  coalesce(-sum(m.cantidad) filter (where m.documento_tipo = 'venta'), 0) as vendido,
  coalesce(-sum(m.cantidad) filter (where m.documento_tipo = 'devolucion'), 0) as devuelto
from public.movimientos_inventario m
group by m.tienda_id, m.producto_id;

-- Pagado, saldo y estado de pago de cada venta (6.4).
create view public.ventas_estado_pago
with (security_invoker = true)
as
select
  v.id as venta_id,
  v.total,
  coalesce(a.pagado, 0) as pagado,
  v.total - coalesce(a.pagado, 0) as saldo,
  case
    when coalesce(a.pagado, 0) = 0 then 'pendiente'
    when v.total - coalesce(a.pagado, 0) > 0 then 'pago_parcial'
    else 'pagado'
  end as estado_pago
from public.ventas v
left join (
  select ac.venta_id, sum(ac.monto_aplicado) as pagado
  from public.aplicacion_cobro ac
  where ac.anulado_en is null
  group by ac.venta_id
) a on a.venta_id = v.id;

-- ---------------------------------------------------------------------------
-- Permisos: la app solo lee; todo cambio pasa por funciones. Costos ocultos (7.1).
-- ---------------------------------------------------------------------------
alter table public.ventas enable row level security;
alter table public.detalle_venta enable row level security;
alter table public.cobros enable row level security;
alter table public.aplicacion_cobro enable row level security;
alter table public.reparto_cobro enable row level security;
alter table public.devoluciones enable row level security;
alter table public.detalle_devolucion enable row level security;

revoke all on table public.ventas, public.detalle_venta, public.cobros, public.aplicacion_cobro, public.reparto_cobro,
  public.devoluciones, public.detalle_devolucion, public.ventas_estado_pago from anon, authenticated;
revoke all on table public.mercaderia_en_poder from anon, authenticated;
revoke all on sequence public.ventas_numero_seq, public.cobros_numero_seq, public.devoluciones_numero_seq from anon, authenticated;

grant select on table public.ventas, public.cobros, public.aplicacion_cobro, public.devoluciones,
  public.ventas_estado_pago, public.mercaderia_en_poder to authenticated;
grant select (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) on table public.detalle_venta to authenticated;
grant select (id, devolucion_id, producto_id, cantidad, precio_unitario, subtotal, motivo_id)
  on table public.detalle_devolucion to authenticated;
-- reparto_cobro solo se usa en liquidaciones (Capa 7): sin acceso desde la app.

do $$
declare t text;
begin
  foreach t in array array['ventas', 'detalle_venta', 'cobros', 'aplicacion_cobro', 'reparto_cobro', 'devoluciones', 'detalle_devolucion'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.usuario_activo()))', t || '_leer', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Funciones internas (sin permiso de ejecución para la app).
-- ---------------------------------------------------------------------------

-- Comprueba que la tienda tenga en su poder cada cantidad pedida.
create function public.exigir_en_poder(p_tienda_id uuid, p_lineas jsonb, p_accion text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_falta record;
begin
  select p.codigo, (l ->> 'cantidad')::numeric as cantidad, coalesce(m.en_poder, 0) as en_poder into v_falta
  from jsonb_array_elements(p_lineas) l
  join public.productos p on p.id = (l ->> 'producto_id')::uuid
  left join public.mercaderia_en_poder m on m.tienda_id = p_tienda_id and m.producto_id = p.id
  where coalesce(m.en_poder, 0) < (l ->> 'cantidad')::numeric
  limit 1;
  if found then
    raise exception 'No se puede % % de %: la tienda tiene %', p_accion, v_falta.cantidad, v_falta.codigo, v_falta.en_poder
      using errcode = 'check_violation';
  end if;
end;
$$;

-- Valida cantidades y productos, y agrega a cada línea el precio y el costo vigentes ahora.
-- Entrada: [{"producto_id", "cantidad", ...}]. Salida: lo mismo con precio_unitario y costo_unitario.
create function public.lineas_con_precio(p_lineas jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_linea jsonb;
  v_cantidad numeric;
  v_producto public.productos;
  v_precio public.precios_producto;
  v_vistos uuid[] := '{}';
  v_salida jsonb := '[]';
begin
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'Agrega al menos un producto' using errcode = 'check_violation';
  end if;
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
    if v_producto.id = any (v_vistos) then
      raise exception 'El producto % está repetido', v_producto.codigo using errcode = 'unique_violation';
    end if;
    v_vistos := v_vistos || v_producto.id;
    select * into v_precio from public.precios_producto pp
    where pp.producto_id = v_producto.id and pp.vigente_desde <= now() and (pp.vigente_hasta is null or now() < pp.vigente_hasta);
    if not found then
      raise exception 'El producto % no tiene precio vigente', v_producto.codigo using errcode = 'check_violation';
    end if;
    v_salida := v_salida || jsonb_build_object(
      'producto_id', v_producto.id, 'cantidad', v_cantidad,
      'precio_unitario', v_precio.precio_venta, 'costo_unitario', v_precio.costo_empresa,
      'motivo_id', v_linea -> 'motivo_id');
  end loop;
  return v_salida;
end;
$$;

-- Crea una venta confirmada con sus líneas y su movimiento de kardex; si es al contado,
-- también su cobro, la aplicación y el reparto por producto, todo en la misma transacción.
-- La tienda ya debe estar bloqueada por quien llama.
create function public.crear_venta_interna(
  p_clave uuid,
  p_tienda_id uuid,
  p_condicion text,
  p_lineas jsonb,
  p_distribucion_id uuid,
  p_medio_pago_id uuid,
  p_referencia text,
  p_observacion text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_tienda public.tiendas;
  v_venta_id uuid;
  v_total numeric(14, 2);
  v_cobro_id uuid;
  v_aplicacion_id uuid;
  v_ahora timestamptz := now();
begin
  select * into v_tienda from public.tiendas where id = p_tienda_id;

  if p_condicion not in ('contado', 'credito') then
    raise exception 'Elige si la venta es al contado o al crédito' using errcode = 'check_violation';
  end if;
  if p_condicion = 'credito' then
    if not v_tienda.credito_autorizado then
      raise exception 'Esta tienda no tiene crédito autorizado: solo puede comprar al contado' using errcode = 'check_violation';
    end if;
    if not public.es_administrador()
       and not exists (select 1 from public.usuarios where id = v_usuario and activo and puede_vender_credito) then
      raise exception 'No tienes permiso para vender al crédito' using errcode = 'insufficient_privilege';
    end if;
  else
    perform 1 from public.medios_pago where id = p_medio_pago_id and activo;
    if not found then
      raise exception 'Elige un medio de pago activo' using errcode = 'check_violation';
    end if;
  end if;

  perform set_config('app.accion', 'confirmar', true);
  insert into public.ventas (tienda_id, condicion_pago, distribucion_id, total, observacion, estado, clave_operacion,
    creado_por, confirmado_por, confirmado_en)
  select p_tienda_id, p_condicion, p_distribucion_id,
    sum(round((l ->> 'cantidad')::numeric * (l ->> 'precio_unitario')::numeric, 2)),
    nullif(btrim(p_observacion), ''), 'confirmada', p_clave, v_usuario, v_usuario, v_ahora
  from jsonb_array_elements(p_lineas) l
  returning id, total into v_venta_id, v_total;

  insert into public.detalle_venta (venta_id, producto_id, cantidad, precio_unitario, costo_unitario)
  select v_venta_id, (l ->> 'producto_id')::uuid, (l ->> 'cantidad')::numeric, (l ->> 'precio_unitario')::numeric,
    (l ->> 'costo_unitario')::numeric
  from jsonb_array_elements(p_lineas) l;

  perform public.exigir_en_poder(p_tienda_id, p_lineas, 'vender');
  insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
  select v_ahora, d.producto_id, p_tienda_id, 'venta', -d.cantidad, 'venta', v_venta_id, v_usuario
  from public.detalle_venta d where d.venta_id = v_venta_id;

  if p_condicion = 'contado' then
    insert into public.cobros (tienda_id, fecha, monto, medio_pago_id, referencia, venta_contado_id, estado, creado_por,
      confirmado_por, confirmado_en)
    values (p_tienda_id, v_ahora, v_total, p_medio_pago_id, nullif(btrim(p_referencia), ''), v_venta_id, 'confirmado', v_usuario,
      v_usuario, v_ahora)
    returning id into v_cobro_id;
    insert into public.aplicacion_cobro (cobro_id, venta_id, monto_aplicado, creado_por, creado_en)
    values (v_cobro_id, v_venta_id, v_total, v_usuario, v_ahora)
    returning id into v_aplicacion_id;
    -- Pago completo: a cada producto le corresponde exactamente su subtotal.
    insert into public.reparto_cobro (aplicacion_cobro_id, detalle_venta_id, producto_id, monto, regla_usada, creado_en)
    select v_aplicacion_id, d.id, d.producto_id, d.subtotal, 'contado: subtotal de cada línea', v_ahora
    from public.detalle_venta d where d.venta_id = v_venta_id;
  end if;

  perform set_config('app.accion', '', true);
  return v_venta_id;
end;
$$;

-- Anula una venta y, si fue al contado, su cobro, aplicación y reparto; revierte el kardex.
create function public.anular_venta_interna(p_venta_id uuid, p_motivo text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_venta public.ventas;
  v_usuario uuid := (select auth.uid());
  v_ahora timestamptz := now();
begin
  select * into v_venta from public.ventas where id = p_venta_id for update;
  if v_venta.estado <> 'confirmada' then
    raise exception 'Solo se puede anular una venta confirmada' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.devoluciones where venta_id = p_venta_id and estado = 'confirmada') then
    raise exception 'Esta venta tiene devoluciones vigentes: anúlalas primero' using errcode = 'check_violation';
  end if;

  if v_venta.condicion_pago = 'credito' then
    if exists (select 1 from public.aplicacion_cobro where venta_id = p_venta_id and anulado_en is null) then
      raise exception 'Esta venta tiene pagos vigentes: anúlalos primero, uno por uno' using errcode = 'check_violation';
    end if;
  else
    -- Procedimiento de 3.2: reparto, aplicación, cobro y venta, con el mismo usuario, hora y motivo.
    perform set_config('app.accion', 'anular', true);
    update public.reparto_cobro set anulado_en = v_ahora
    where aplicacion_cobro_id in (select id from public.aplicacion_cobro where venta_id = p_venta_id and anulado_en is null);
    update public.aplicacion_cobro set anulado_en = v_ahora, anulado_por = v_usuario, motivo_anulacion = p_motivo
    where venta_id = p_venta_id and anulado_en is null;
    update public.cobros set estado = 'anulado', anulado_en = v_ahora, anulado_por = v_usuario, motivo_anulacion = p_motivo
    where venta_contado_id = p_venta_id and estado = 'confirmado';
  end if;

  perform set_config('app.accion', 'anular', true);
  insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
  select v_ahora, d.producto_id, v_venta.tienda_id, 'anulacion_venta', d.cantidad, 'venta', p_venta_id, v_usuario
  from public.detalle_venta d where d.venta_id = p_venta_id;

  update public.ventas set estado = 'anulada', anulado_en = v_ahora, anulado_por = v_usuario, motivo_anulacion = p_motivo
  where id = p_venta_id;
end;
$$;

revoke execute on function
  public.exigir_en_poder(uuid, jsonb, text),
  public.lineas_con_precio(jsonb),
  public.crear_venta_interna(uuid, uuid, text, jsonb, uuid, uuid, text, text),
  public.anular_venta_interna(uuid, text)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funciones para la app.
-- ---------------------------------------------------------------------------

-- Registrar una venta (tiendas en consignación). Si ya existe una venta con esa clave,
-- devuelve su id sin crear otra. p_total_esperado: el total que vio el usuario (7.5).
create function public.registrar_venta(
  p_clave uuid,
  p_tienda_id uuid,
  p_condicion text,
  p_lineas jsonb,
  p_total_esperado numeric,
  p_medio_pago_id uuid default null,
  p_referencia text default null,
  p_observacion text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_tienda public.tiendas;
  v_lineas jsonb;
  v_total numeric;
begin
  perform public.exigir_usuario_activo();
  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;
  select id into v_id from public.ventas where clave_operacion = p_clave;
  if found then
    return v_id;
  end if;

  select * into v_tienda from public.tiendas where id = p_tienda_id for update;
  if not found or not v_tienda.activo then
    raise exception 'La tienda no existe o está inactiva' using errcode = 'check_violation';
  end if;
  if v_tienda.modalidad is distinct from 'consignacion' then
    raise exception 'Esta tienda debe todo lo que se le entrega: su venta se registra al confirmar la distribución'
      using errcode = 'check_violation';
  end if;

  v_lineas := public.lineas_con_precio(p_lineas);
  select sum(round((l ->> 'cantidad')::numeric * (l ->> 'precio_unitario')::numeric, 2)) into v_total
  from jsonb_array_elements(v_lineas) l;
  if p_total_esperado is null or round(p_total_esperado, 2) <> v_total then
    raise exception 'Los precios cambiaron: el total ahora es %. Revisa antes de confirmar.', v_total using errcode = 'SDV01';
  end if;

  begin
    return public.crear_venta_interna(p_clave, p_tienda_id, p_condicion, v_lineas, null, p_medio_pago_id, p_referencia, p_observacion);
  exception when unique_violation then
    -- Dos envíos simultáneos con la misma clave: gana el primero.
    select id into v_id from public.ventas where clave_operacion = p_clave;
    if v_id is null then raise; end if;
    return v_id;
  end;
end;
$$;

-- Anular una venta (3.2): solo el administrador, con motivo. Una venta generada por una
-- distribución se anula solo anulando esa distribución.
create function public.anular_venta(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venta public.ventas;
begin
  perform public.exigir_administrador();
  if length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El motivo de anulación es obligatorio' using errcode = 'check_violation';
  end if;
  select * into v_venta from public.ventas where id = p_id;
  if not found then
    raise exception 'La venta no existe' using errcode = 'no_data_found';
  end if;
  if v_venta.distribucion_id is not null then
    raise exception 'Esta venta nació de una distribución: se anula anulando esa distribución' using errcode = 'check_violation';
  end if;
  perform 1 from public.tiendas where id = v_venta.tienda_id for update;
  perform set_config('app.motivo', btrim(p_motivo), true);
  perform public.anular_venta_interna(p_id, btrim(p_motivo));
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- Registrar una devolución con motivo (RF-21, RF-22). Por ahora solo para tiendas en
-- consignación: en las tiendas en firme depende de D-25.
create function public.registrar_devolucion(
  p_clave uuid,
  p_tienda_id uuid,
  p_lineas jsonb,
  p_observacion text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_tienda public.tiendas;
  v_lineas jsonb;
  v_usuario uuid := (select auth.uid());
  v_ahora timestamptz := now();
begin
  perform public.exigir_usuario_activo();
  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;
  select id into v_id from public.devoluciones where clave_operacion = p_clave;
  if found then
    return v_id;
  end if;

  select * into v_tienda from public.tiendas where id = p_tienda_id for update;
  if not found then
    raise exception 'La tienda no existe' using errcode = 'check_violation';
  end if;
  if v_tienda.modalidad is distinct from 'consignacion' then
    raise exception 'Las devoluciones de tiendas que deben todo lo entregado esperan una decisión pendiente (D-25)'
      using errcode = 'check_violation';
  end if;

  v_lineas := public.lineas_con_precio(p_lineas);
  if exists (
    select 1 from jsonb_array_elements(v_lineas) l
    where l ->> 'motivo_id' is null
       or not exists (select 1 from public.motivos_devolucion m where m.id = (l ->> 'motivo_id')::uuid and m.activo)
  ) then
    raise exception 'Cada producto devuelto necesita un motivo activo' using errcode = 'check_violation';
  end if;
  perform public.exigir_en_poder(p_tienda_id, v_lineas, 'devolver');

  perform set_config('app.accion', 'confirmar', true);
  insert into public.devoluciones (tienda_id, total, observacion, estado, clave_operacion, creado_por, confirmado_por, confirmado_en)
  select p_tienda_id, sum(round((l ->> 'cantidad')::numeric * (l ->> 'precio_unitario')::numeric, 2)),
    nullif(btrim(p_observacion), ''), 'confirmada', p_clave, v_usuario, v_usuario, v_ahora
  from jsonb_array_elements(v_lineas) l
  returning id into v_id;

  insert into public.detalle_devolucion (devolucion_id, producto_id, cantidad, precio_unitario, costo_unitario, motivo_id)
  select v_id, (l ->> 'producto_id')::uuid, (l ->> 'cantidad')::numeric, (l ->> 'precio_unitario')::numeric,
    (l ->> 'costo_unitario')::numeric, (l ->> 'motivo_id')::uuid
  from jsonb_array_elements(v_lineas) l;

  insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
  select v_ahora, d.producto_id, p_tienda_id, 'devolucion', -d.cantidad, 'devolucion', v_id, v_usuario
  from public.detalle_devolucion d where d.devolucion_id = v_id;

  perform set_config('app.accion', '', true);
  return v_id;
exception when unique_violation then
  select id into v_id from public.devoluciones where clave_operacion = p_clave;
  if v_id is null then raise; end if;
  return v_id;
end;
$$;

-- Anular una devolución: restablece la mercadería en poder de la tienda.
create function public.anular_devolucion(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.devoluciones;
  v_ahora timestamptz := now();
begin
  perform public.exigir_administrador();
  if length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El motivo de anulación es obligatorio' using errcode = 'check_violation';
  end if;
  select * into v_dev from public.devoluciones where id = p_id;
  if not found then
    raise exception 'La devolución no existe' using errcode = 'no_data_found';
  end if;
  perform 1 from public.tiendas where id = v_dev.tienda_id for update;
  select * into v_dev from public.devoluciones where id = p_id for update;
  if v_dev.estado <> 'confirmada' then
    raise exception 'Solo se puede anular una devolución confirmada' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', 'anular', true);
  perform set_config('app.motivo', btrim(p_motivo), true);
  insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
  select v_ahora, d.producto_id, v_dev.tienda_id, 'anulacion_devolucion', d.cantidad, 'devolucion', p_id, (select auth.uid())
  from public.detalle_devolucion d where d.devolucion_id = p_id;
  update public.devoluciones set estado = 'anulada', anulado_en = v_ahora, anulado_por = (select auth.uid()), motivo_anulacion = btrim(p_motivo)
  where id = p_id;
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Distribuciones: se exige la modalidad de la tienda y, en tiendas en firme, al
-- confirmar se genera la venta en la misma operación (RF-49, 6.3).
-- ---------------------------------------------------------------------------
drop function public.guardar_distribucion(uuid, uuid, jsonb, text, boolean, numeric, uuid, integer);

create function public.guardar_distribucion(
  p_clave uuid,
  p_tienda_id uuid,
  p_lineas jsonb,
  p_observacion text default null,
  p_confirmar boolean default false,
  p_total_esperado numeric default null,
  p_id uuid default null,
  p_version integer default null,
  p_condicion_pago text default null,
  p_medio_pago_id uuid default null,
  p_referencia text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_dist public.distribuciones;
  v_tienda public.tiendas;
  v_id uuid;
  v_lineas jsonb;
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

  -- La tienda se bloquea para que ventas, devoluciones y anulaciones no se crucen.
  select * into v_tienda from public.tiendas where id = p_tienda_id for update;
  if not found or not v_tienda.activo then
    raise exception 'La tienda no existe o está inactiva' using errcode = 'check_violation';
  end if;
  if v_tienda.modalidad is null then
    raise exception 'Primero define en la tienda si paga solo lo vendido o todo lo entregado' using errcode = 'check_violation';
  end if;
  if p_confirmar and v_tienda.modalidad = 'firme' and p_condicion_pago is null then
    raise exception 'Esta tienda debe todo lo entregado: elige si es al contado o al crédito' using errcode = 'check_violation';
  end if;

  v_lineas := public.lineas_con_precio(p_lineas);

  if p_id is null then
    insert into public.distribuciones (tienda_id, observacion, clave_operacion, creado_por)
    values (p_tienda_id, nullif(btrim(p_observacion), ''), p_clave, v_usuario)
    on conflict (clave_operacion) do nothing
    returning * into v_dist;
    if v_dist.id is null then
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

  insert into public.detalle_distribucion (distribucion_id, producto_id, cantidad, precio_unitario, costo_unitario)
  select v_dist.id, (l ->> 'producto_id')::uuid, (l ->> 'cantidad')::numeric, (l ->> 'precio_unitario')::numeric,
    (l ->> 'costo_unitario')::numeric
  from jsonb_array_elements(v_lineas) l;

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

    -- Venta en firme: la venta nace con la distribución, con los mismos precios.
    if v_tienda.modalidad = 'firme' then
      perform public.crear_venta_interna(gen_random_uuid(), p_tienda_id, p_condicion_pago, v_lineas, v_dist.id,
        p_medio_pago_id, p_referencia, p_observacion);
    end if;
  else
    perform set_config('app.accion', 'editar borrador', true);
    update public.distribuciones set total = v_total where id = v_dist.id;
  end if;

  perform set_config('app.accion', '', true);
  return v_dist.id;
end;
$$;

-- Anular una distribución: si generó una venta, se anula en la misma operación (3.2).
create or replace function public.anular_distribucion(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dist public.distribuciones;
  v_venta_id uuid;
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
  perform 1 from public.tiendas where id = v_dist.tienda_id for update;
  select * into v_dist from public.distribuciones where id = p_id for update;

  if v_dist.estado <> 'confirmada' then
    raise exception 'Solo se puede anular una distribución confirmada' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', 'anular', true);
  perform set_config('app.motivo', btrim(p_motivo), true);

  select id into v_venta_id from public.ventas where distribucion_id = p_id and estado = 'confirmada';
  if v_venta_id is not null then
    perform public.anular_venta_interna(v_venta_id, btrim(p_motivo));
  end if;

  perform public.exigir_en_poder(
    v_dist.tienda_id,
    (select jsonb_agg(jsonb_build_object('producto_id', d.producto_id, 'cantidad', d.cantidad))
     from public.detalle_distribucion d where d.distribucion_id = p_id),
    'anular: se necesitan');

  perform set_config('app.accion', 'anular', true);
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
  public.registrar_venta(uuid, uuid, text, jsonb, numeric, uuid, text, text),
  public.anular_venta(uuid, text),
  public.registrar_devolucion(uuid, uuid, jsonb, text),
  public.anular_devolucion(uuid, text),
  public.guardar_distribucion(uuid, uuid, jsonb, text, boolean, numeric, uuid, integer, text, uuid, text),
  public.anular_distribucion(uuid, text)
from public, anon;

grant execute on function
  public.registrar_venta(uuid, uuid, text, jsonb, numeric, uuid, text, text),
  public.anular_venta(uuid, text),
  public.registrar_devolucion(uuid, uuid, jsonb, text),
  public.anular_devolucion(uuid, text),
  public.guardar_distribucion(uuid, uuid, jsonb, text, boolean, numeric, uuid, integer, text, uuid, text),
  public.anular_distribucion(uuid, text)
to authenticated;
