-- Capa 7. Liquidaciones con cada proveedor y pagos a la empresa.
-- Referencia: Capa 1, apartados 3.2, 3.3 (liquidaciones, detalle_liquidacion, pagos_empresa),
-- 3.5, 3.6, RF-28 a RF-31, RF-40 y RF-45.
--
-- Decisiones aplicadas (tarjetas D-06 y D-07, opción recomendada mientras lady responde):
--   * Cada proveedor tiene su base de liquidación y su forma de calcular la ganancia, que define
--     el administrador. No hay valores por defecto: sin definirlas no se puede liquidar.
--   * Bases programadas: 'vendido' (líneas de venta) y 'entregado' (líneas de distribución).
--     'cobrado' necesita D-22 (reparto de un pago parcial entre productos) y 'recibido' no aplica
--     porque no hay recepciones (D-03): ambas se rechazan con un mensaje claro.
--   * Ganancia 'margen': importe para la empresa = cantidad × costo congelado; ganancia = base − importe.
--     Ganancia 'comision': ganancia = base × porcentaje que escribe el administrador; importe = base − ganancia.
-- Reglas del diseño (no comerciales):
--   * La base, el tipo de ganancia y el porcentaje se copian en cada liquidación al crearla (RF-45).
--   * Un mismo origen (tipo + id) solo puede estar en una liquidación vigente (RF-31).
--   * Una liquidación solo incluye productos de su proveedor y documentos confirmados del período.
--   * Mientras un documento está en una liquidación vigente no se puede anular (3.2).
--   * Solo el administrador ve y opera liquidaciones y pagos a la empresa (7.1).
-- Pendientes: D-08 (devoluciones aceptadas por el proveedor), D-11 (período habitual: se elige
-- cada vez), D-20 (gastos), D-24 (deudas incobrables).

-- ---------------------------------------------------------------------------
-- Configuración de liquidación de cada proveedor. El operador no la ve.
-- ---------------------------------------------------------------------------
alter table public.proveedores
  add column tipo_ganancia text check (tipo_ganancia in ('margen', 'comision')),
  add column porcentaje_comision numeric(5, 2) check (porcentaje_comision > 0 and porcentaje_comision < 100),
  add constraint proveedores_porcentaje_segun_tipo check (
    case when tipo_ganancia = 'comision' then porcentaje_comision is not null else porcentaje_comision is null end
  );

revoke select on table public.proveedores from authenticated;
grant select (id, nombre, identificacion_fiscal, contacto, telefono, activo, creado_por, creado_en, actualizado_en, version)
  on table public.proveedores to authenticated;

-- Lectura de la configuración (solo administrador).
create function public.proveedores_liquidacion()
returns table (id uuid, base_liquidacion text, tipo_ganancia text, porcentaje_comision numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query select p.id, p.base_liquidacion, p.tipo_ganancia, p.porcentaje_comision from public.proveedores p;
end;
$$;

-- Guardar la configuración (solo administrador). Queda en el historial de cambios.
create function public.configurar_liquidacion_proveedor(
  p_proveedor_id uuid,
  p_base text,
  p_tipo_ganancia text,
  p_porcentaje numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  if p_base is not null and p_base not in ('vendido', 'cobrado', 'entregado') then
    raise exception 'Base de liquidación no válida' using errcode = 'check_violation';
  end if;
  if p_tipo_ganancia = 'comision' and (p_porcentaje is null or p_porcentaje <= 0 or p_porcentaje >= 100) then
    raise exception 'Escribe un porcentaje de comisión mayor a 0 y menor a 100' using errcode = 'check_violation';
  end if;
  if p_porcentaje is not null and p_porcentaje <> round(p_porcentaje, 2) then
    raise exception 'El porcentaje admite como máximo 2 decimales' using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'configurar liquidación', true);
  update public.proveedores
  set base_liquidacion = p_base,
      tipo_ganancia = p_tipo_ganancia,
      porcentaje_comision = case when p_tipo_ganancia = 'comision' then p_porcentaje end
  where id = p_proveedor_id;
  if not found then
    raise exception 'El proveedor no existe' using errcode = 'no_data_found';
  end if;
  perform set_config('app.accion', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Liquidaciones.
-- ---------------------------------------------------------------------------
create sequence public.liquidaciones_numero_seq;
create table public.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.liquidaciones_numero_seq'),
  proveedor_id uuid not null references public.proveedores (id),
  desde timestamptz not null,
  hasta timestamptz not null,
  base_calculo text not null check (base_calculo in ('vendido', 'cobrado', 'recibido', 'entregado')),
  tipo_ganancia text not null check (tipo_ganancia in ('margen', 'comision')),
  porcentaje_comision numeric(5, 2),
  observacion text,
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada', 'anulada')),
  clave_operacion uuid not null unique,
  creado_por uuid references public.usuarios (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  cerrado_por uuid references public.usuarios (id),
  cerrado_en timestamptz,
  anulado_por uuid references public.usuarios (id),
  anulado_en timestamptz,
  motivo_anulacion text,
  actualizado_en timestamptz not null default now(),
  version integer not null default 1,
  check (hasta > desde),
  check (estado <> 'cerrada' or (cerrado_por is not null and cerrado_en is not null)),
  check (estado <> 'anulada' or (anulado_en is not null and length(btrim(coalesce(motivo_anulacion, ''))) > 0))
);
alter sequence public.liquidaciones_numero_seq owned by public.liquidaciones.numero;
create index liquidaciones_proveedor_idx on public.liquidaciones (proveedor_id, creado_en desc);

create table public.detalle_liquidacion (
  id uuid primary key default gen_random_uuid(),
  liquidacion_id uuid not null references public.liquidaciones (id),
  origen_tipo text not null check (origen_tipo in ('detalle_venta', 'reparto_cobro', 'detalle_recepcion', 'detalle_distribucion')),
  origen_id uuid not null,
  documento_numero bigint not null,
  fecha timestamptz not null,
  producto_id uuid not null references public.productos (id),
  cantidad numeric(12, 3) not null,
  monto_base numeric(14, 2) not null,
  costo_unitario numeric(12, 2) check (costo_unitario >= 0),
  importe_empresa numeric(14, 2) not null,
  ganancia numeric(14, 2) not null,
  vigente boolean not null default true,
  check (importe_empresa + ganancia = monto_base)
);
-- Un origen solo puede estar en una liquidación vigente (RF-31, 3.5).
create unique index detalle_liquidacion_origen_unico on public.detalle_liquidacion (origen_tipo, origen_id) where vigente;
create index detalle_liquidacion_liquidacion_idx on public.detalle_liquidacion (liquidacion_id);

-- ---------------------------------------------------------------------------
-- Pagos a la empresa (RF-29).
-- ---------------------------------------------------------------------------
create sequence public.pagos_empresa_numero_seq;
create table public.pagos_empresa (
  id uuid primary key default gen_random_uuid(),
  numero bigint not null unique default nextval('public.pagos_empresa_numero_seq'),
  liquidacion_id uuid not null references public.liquidaciones (id),
  fecha timestamptz not null default now(),
  monto numeric(14, 2) not null check (monto > 0),
  medio_pago_id uuid not null references public.medios_pago (id),
  referencia text,
  estado text not null default 'confirmado' check (estado in ('confirmado', 'anulado')),
  clave_operacion uuid not null unique,
  creado_por uuid references public.usuarios (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  anulado_por uuid references public.usuarios (id),
  anulado_en timestamptz,
  motivo_anulacion text,
  actualizado_en timestamptz not null default now(),
  version integer not null default 1,
  check (estado <> 'anulado' or (anulado_en is not null and length(btrim(coalesce(motivo_anulacion, ''))) > 0))
);
alter sequence public.pagos_empresa_numero_seq owned by public.pagos_empresa.numero;
create index pagos_empresa_liquidacion_idx on public.pagos_empresa (liquidacion_id);

-- ---------------------------------------------------------------------------
-- Integridad: estados válidos y registros que no se editan.
-- ---------------------------------------------------------------------------
create function public.liquidacion_controlar_estado()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_control text[] := array['estado', 'cerrado_por', 'cerrado_en', 'anulado_por', 'anulado_en', 'motivo_anulacion', 'actualizado_en', 'version'];
begin
  if (to_jsonb(old) - v_control) <> (to_jsonb(new) - v_control) then
    raise exception 'Una liquidación no se edita: se cierra o se anula' using errcode = 'check_violation';
  end if;
  if not ((old.estado = 'abierta' and new.estado in ('cerrada', 'anulada')) or (old.estado = 'cerrada' and new.estado = 'anulada')) then
    raise exception 'Cambio de estado no permitido: de % a %', old.estado, new.estado using errcode = 'check_violation';
  end if;
  new.actualizado_en := now();
  new.version := old.version + 1;
  return new;
end;
$$;
revoke execute on function public.liquidacion_controlar_estado() from public, anon, authenticated;
create trigger liquidaciones_controlar_estado before update on public.liquidaciones
for each row execute function public.liquidacion_controlar_estado();
create trigger liquidaciones_no_borrar before delete on public.liquidaciones
for each row execute function public.lineas_inmutables();

-- Las líneas solo cambian de vigente a no vigente (al anular su liquidación).
create function public.detalle_liquidacion_controlar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.vigente and not new.vigente
     and (to_jsonb(old) - 'vigente') = (to_jsonb(new) - 'vigente') then
    return new;
  end if;
  raise exception 'Las líneas de una liquidación no se modifican: se anula la liquidación' using errcode = 'check_violation';
end;
$$;
revoke execute on function public.detalle_liquidacion_controlar() from public, anon, authenticated;
create trigger detalle_liquidacion_controlar before update or delete on public.detalle_liquidacion
for each row execute function public.detalle_liquidacion_controlar();

create trigger pagos_empresa_controlar_estado before update on public.pagos_empresa
for each row execute function public.documento_controlar_estado();
create trigger pagos_empresa_no_borrar before delete on public.pagos_empresa
for each row execute function public.lineas_inmutables();

create trigger liquidaciones_auditar after insert or update or delete on public.liquidaciones
for each row execute function public.auditar_cambio();
create trigger detalle_liquidacion_auditar after insert or update or delete on public.detalle_liquidacion
for each row execute function public.auditar_cambio();
create trigger pagos_empresa_auditar after insert or update or delete on public.pagos_empresa
for each row execute function public.auditar_cambio();

-- Un documento incluido en una liquidación vigente no se anula (3.2): primero se anula la liquidación.
create function public.bloquear_anulacion_liquidada()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_numero bigint;
begin
  if new.estado = 'anulada' and old.estado <> 'anulada' then
    if tg_table_name = 'ventas' then
      select l.numero into v_numero
      from public.detalle_liquidacion dl
      join public.liquidaciones l on l.id = dl.liquidacion_id
      join public.detalle_venta d on d.id = dl.origen_id
      where dl.vigente and dl.origen_tipo = 'detalle_venta' and d.venta_id = new.id
      limit 1;
    else
      select l.numero into v_numero
      from public.detalle_liquidacion dl
      join public.liquidaciones l on l.id = dl.liquidacion_id
      join public.detalle_distribucion d on d.id = dl.origen_id
      where dl.vigente and dl.origen_tipo = 'detalle_distribucion' and d.distribucion_id = new.id
      limit 1;
    end if;
    if v_numero is not null then
      raise exception 'Está incluida en la liquidación LIQ-%: para anularla, primero anula esa liquidación', lpad(v_numero::text, 6, '0')
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.bloquear_anulacion_liquidada() from public, anon, authenticated;
create trigger ventas_bloquear_liquidada before update on public.ventas
for each row execute function public.bloquear_anulacion_liquidada();
create trigger distribuciones_bloquear_liquidada before update on public.distribuciones
for each row execute function public.bloquear_anulacion_liquidada();

-- ---------------------------------------------------------------------------
-- Cálculos derivados (3.6).
-- ---------------------------------------------------------------------------
create view public.liquidaciones_estado
with (security_invoker = true)
as
select
  l.id as liquidacion_id,
  coalesce(t.total_base, 0) as total_base,
  coalesce(t.total_empresa, 0) as total_empresa,
  coalesce(t.total_ganancia, 0) as total_ganancia,
  coalesce(t.lineas, 0) as lineas,
  coalesce(p.pagado, 0) as pagado,
  coalesce(t.total_empresa, 0) - coalesce(p.pagado, 0) as saldo,
  case
    when l.estado <> 'cerrada' then null
    when coalesce(p.pagado, 0) = 0 then 'sin_pagos'
    when coalesce(t.total_empresa, 0) - coalesce(p.pagado, 0) > 0 then 'pagada_parcialmente'
    else 'pagada'
  end as estado_pago
from public.liquidaciones l
left join (
  select liquidacion_id, sum(monto_base) as total_base, sum(importe_empresa) as total_empresa,
    sum(ganancia) as total_ganancia, count(*) as lineas
  from public.detalle_liquidacion group by liquidacion_id
) t on t.liquidacion_id = l.id
left join (
  select liquidacion_id, sum(monto) as pagado from public.pagos_empresa where estado = 'confirmado' group by liquidacion_id
) p on p.liquidacion_id = l.id;

-- Por pagar a cada empresa: liquidaciones cerradas menos pagos confirmados (3.6).
create view public.por_pagar_empresa
with (security_invoker = true)
as
select l.proveedor_id, sum(e.saldo) as por_pagar, count(*) filter (where e.saldo > 0) as liquidaciones_pendientes
from public.liquidaciones l
join public.liquidaciones_estado e on e.liquidacion_id = l.id
where l.estado = 'cerrada'
group by l.proveedor_id;

-- ---------------------------------------------------------------------------
-- Permisos: solo el administrador lee; todo cambio pasa por funciones.
-- ---------------------------------------------------------------------------
alter table public.liquidaciones enable row level security;
alter table public.detalle_liquidacion enable row level security;
alter table public.pagos_empresa enable row level security;

revoke all on table public.liquidaciones, public.detalle_liquidacion, public.pagos_empresa,
  public.liquidaciones_estado, public.por_pagar_empresa from anon, authenticated;
revoke all on sequence public.liquidaciones_numero_seq, public.pagos_empresa_numero_seq from anon, authenticated;
grant select on table public.liquidaciones, public.detalle_liquidacion, public.pagos_empresa,
  public.liquidaciones_estado, public.por_pagar_empresa to authenticated;

do $$
declare t text;
begin
  foreach t in array array['liquidaciones', 'detalle_liquidacion', 'pagos_empresa'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.es_administrador()))', t || '_leer_admin', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Generar una liquidación (RF-28). Queda abierta para revisarla; luego se cierra o se anula.
-- p_costos: costos que el administrador escribe para los productos que se vendieron o
-- entregaron sin costo registrado (solo para ganancia por margen): {"producto_id": costo}.
-- Si falta alguno, se rechaza con el código SDV02 y la lista de productos en el detalle.
-- ---------------------------------------------------------------------------
create function public.generar_liquidacion(
  p_clave uuid,
  p_proveedor_id uuid,
  p_desde timestamptz,
  p_hasta timestamptz,
  p_costos jsonb default '{}'::jsonb,
  p_observacion text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_prov public.proveedores;
  v_id uuid;
  v_faltan jsonb;
  v_lineas integer;
begin
  perform public.exigir_administrador();
  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;
  select id into v_id from public.liquidaciones where clave_operacion = p_clave;
  if found then
    return v_id;
  end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde then
    raise exception 'Elige un período válido' using errcode = 'check_violation';
  end if;
  if p_hasta > now() + interval '1 day' then
    raise exception 'El período no puede terminar en el futuro' using errcode = 'check_violation';
  end if;

  -- Bloquea el proveedor: dos liquidaciones suyas no se generan a la vez.
  select * into v_prov from public.proveedores where id = p_proveedor_id for update;
  if not found then
    raise exception 'El proveedor no existe' using errcode = 'no_data_found';
  end if;
  if v_prov.base_liquidacion is null then
    raise exception 'Primero define cómo se liquida con este proveedor (Configuración, Proveedores)' using errcode = 'check_violation';
  end if;
  if v_prov.base_liquidacion = 'cobrado' then
    raise exception 'La liquidación por lo cobrado todavía no está disponible: falta decidir cómo se reparte un pago parcial entre productos (D-22)'
      using errcode = 'check_violation';
  end if;
  if v_prov.base_liquidacion = 'recibido' then
    raise exception 'La liquidación por lo recibido no aplica: la mercadería va directo a las tiendas (D-03)' using errcode = 'check_violation';
  end if;
  if v_prov.tipo_ganancia is null then
    raise exception 'Primero define cómo se calcula la ganancia con este proveedor (Configuración, Proveedores)' using errcode = 'check_violation';
  end if;

  -- Orígenes pendientes del período, solo productos del proveedor y documentos confirmados.
  create temporary table if not exists pg_temp.origenes_liquidacion (
    origen_tipo text, origen_id uuid, documento_numero bigint, fecha timestamptz,
    producto_id uuid, cantidad numeric, monto_base numeric, costo_unitario numeric
  ) on commit drop;
  delete from pg_temp.origenes_liquidacion;

  if v_prov.base_liquidacion = 'vendido' then
    insert into pg_temp.origenes_liquidacion
    select 'detalle_venta', d.id, v.numero, v.confirmado_en, d.producto_id, d.cantidad, d.subtotal, d.costo_unitario
    from public.detalle_venta d
    join public.ventas v on v.id = d.venta_id
    join public.productos p on p.id = d.producto_id
    where p.proveedor_id = p_proveedor_id and v.estado = 'confirmada'
      and v.confirmado_en >= p_desde and v.confirmado_en < p_hasta
      and not exists (
        select 1 from public.detalle_liquidacion dl where dl.vigente and dl.origen_tipo = 'detalle_venta' and dl.origen_id = d.id
      );
  else
    insert into pg_temp.origenes_liquidacion
    select 'detalle_distribucion', d.id, x.numero, x.confirmado_en, d.producto_id, d.cantidad, d.subtotal, d.costo_unitario
    from public.detalle_distribucion d
    join public.distribuciones x on x.id = d.distribucion_id
    join public.productos p on p.id = d.producto_id
    where p.proveedor_id = p_proveedor_id and x.estado = 'confirmada'
      and x.confirmado_en >= p_desde and x.confirmado_en < p_hasta
      and not exists (
        select 1 from public.detalle_liquidacion dl where dl.vigente and dl.origen_tipo = 'detalle_distribucion' and dl.origen_id = d.id
      );
  end if;

  select count(*) into v_lineas from pg_temp.origenes_liquidacion;
  if v_lineas = 0 then
    raise exception 'No hay nada pendiente de liquidar con este proveedor en ese período' using errcode = 'check_violation';
  end if;

  if v_prov.tipo_ganancia = 'margen' then
    -- Costo que escribió el administrador para las líneas sin costo congelado.
    update pg_temp.origenes_liquidacion o
    set costo_unitario = (p_costos ->> o.producto_id::text)::numeric
    where o.costo_unitario is null and p_costos ? o.producto_id::text;

    select jsonb_agg(distinct jsonb_build_object('producto_id', p.id, 'codigo', p.codigo, 'nombre', p.nombre)) into v_faltan
    from pg_temp.origenes_liquidacion o join public.productos p on p.id = o.producto_id
    where o.costo_unitario is null;
    if v_faltan is not null then
      raise exception 'Falta el costo de la empresa de algunos productos: escríbelo para poder liquidar'
        using errcode = 'SDV02', detail = v_faltan::text;
    end if;
    if exists (select 1 from pg_temp.origenes_liquidacion where costo_unitario < 0 or costo_unitario <> round(costo_unitario, 2)) then
      raise exception 'El costo debe ser cero o mayor, con 2 decimales como máximo' using errcode = 'check_violation';
    end if;
  end if;

  perform set_config('app.accion', 'generar liquidación', true);
  insert into public.liquidaciones (proveedor_id, desde, hasta, base_calculo, tipo_ganancia, porcentaje_comision, observacion, clave_operacion, creado_por)
  values (p_proveedor_id, p_desde, p_hasta, v_prov.base_liquidacion, v_prov.tipo_ganancia, v_prov.porcentaje_comision,
    nullif(btrim(p_observacion), ''), p_clave, v_usuario)
  returning id into v_id;

  insert into public.detalle_liquidacion (liquidacion_id, origen_tipo, origen_id, documento_numero, fecha, producto_id, cantidad,
    monto_base, costo_unitario, importe_empresa, ganancia)
  select v_id, o.origen_tipo, o.origen_id, o.documento_numero, o.fecha, o.producto_id, o.cantidad, o.monto_base,
    case when v_prov.tipo_ganancia = 'margen' then o.costo_unitario end,
    c.importe, o.monto_base - c.importe
  from pg_temp.origenes_liquidacion o
  cross join lateral (
    select case
      when v_prov.tipo_ganancia = 'margen' then round(o.cantidad * o.costo_unitario, 2)
      else o.monto_base - round(o.monto_base * v_prov.porcentaje_comision / 100, 2)
    end as importe
  ) c;
  perform set_config('app.accion', '', true);
  return v_id;
exception when unique_violation then
  select id into v_id from public.liquidaciones where clave_operacion = p_clave;
  if v_id is null then
    raise exception 'Algún documento ya entró en otra liquidación: vuelve a intentarlo' using errcode = 'check_violation';
  end if;
  return v_id;
end;
$$;

-- Cerrar (RF-30): sus documentos quedan bloqueados y ya se pueden registrar pagos a la empresa.
create function public.cerrar_liquidacion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_liq public.liquidaciones;
begin
  perform public.exigir_administrador();
  select * into v_liq from public.liquidaciones where id = p_id for update;
  if not found then
    raise exception 'La liquidación no existe' using errcode = 'no_data_found';
  end if;
  if v_liq.estado <> 'abierta' then
    raise exception 'Solo se cierra una liquidación abierta' using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'cerrar liquidación', true);
  update public.liquidaciones set estado = 'cerrada', cerrado_por = (select auth.uid()), cerrado_en = now() where id = p_id;
  perform set_config('app.accion', '', true);
end;
$$;

-- Anular (3.2): libera sus documentos. Si tiene pagos vigentes, primero se anulan los pagos.
create function public.anular_liquidacion(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_liq public.liquidaciones;
begin
  perform public.exigir_administrador();
  if length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El motivo de anulación es obligatorio' using errcode = 'check_violation';
  end if;
  select * into v_liq from public.liquidaciones where id = p_id for update;
  if not found then
    raise exception 'La liquidación no existe' using errcode = 'no_data_found';
  end if;
  if v_liq.estado = 'anulada' then
    raise exception 'La liquidación ya está anulada' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.pagos_empresa where liquidacion_id = p_id and estado = 'confirmado') then
    raise exception 'Tiene pagos a la empresa vigentes: anúlalos primero' using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'anular', true);
  perform set_config('app.motivo', btrim(p_motivo), true);
  update public.detalle_liquidacion set vigente = false where liquidacion_id = p_id and vigente;
  update public.liquidaciones
  set estado = 'anulada', anulado_por = (select auth.uid()), anulado_en = now(), motivo_anulacion = btrim(p_motivo)
  where id = p_id;
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- Registrar un pago a la empresa (RF-29): solo de liquidaciones cerradas y nunca más que su saldo.
create function public.registrar_pago_empresa(
  p_clave uuid,
  p_liquidacion_id uuid,
  p_monto numeric,
  p_medio_pago_id uuid,
  p_referencia text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_liq public.liquidaciones;
  v_id uuid;
  v_saldo numeric;
begin
  perform public.exigir_administrador();
  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;
  select id into v_id from public.pagos_empresa where clave_operacion = p_clave;
  if found then
    return v_id;
  end if;
  select * into v_liq from public.liquidaciones where id = p_liquidacion_id for update;
  if not found then
    raise exception 'La liquidación no existe' using errcode = 'no_data_found';
  end if;
  if v_liq.estado <> 'cerrada' then
    raise exception 'Solo se registran pagos de una liquidación cerrada' using errcode = 'check_violation';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor a cero' using errcode = 'check_violation';
  end if;
  if p_monto <> round(p_monto, 2) then
    raise exception 'El monto admite como máximo 2 decimales' using errcode = 'check_violation';
  end if;
  perform 1 from public.medios_pago where id = p_medio_pago_id and activo;
  if not found then
    raise exception 'Elige un medio de pago activo' using errcode = 'check_violation';
  end if;
  select saldo into v_saldo from public.liquidaciones_estado where liquidacion_id = p_liquidacion_id;
  if v_saldo <= 0 then
    raise exception 'Esta liquidación ya está pagada' using errcode = 'check_violation';
  end if;
  if p_monto > v_saldo then
    raise exception 'El pago (%) supera el saldo de la liquidación (%)', p_monto, v_saldo using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'pago a la empresa', true);
  insert into public.pagos_empresa (liquidacion_id, monto, medio_pago_id, referencia, clave_operacion, creado_por)
  values (p_liquidacion_id, p_monto, p_medio_pago_id, nullif(btrim(p_referencia), ''), p_clave, (select auth.uid()))
  returning id into v_id;
  perform set_config('app.accion', '', true);
  return v_id;
exception when unique_violation then
  select id into v_id from public.pagos_empresa where clave_operacion = p_clave;
  if v_id is null then raise; end if;
  return v_id;
end;
$$;

create function public.anular_pago_empresa(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago public.pagos_empresa;
begin
  perform public.exigir_administrador();
  if length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El motivo de anulación es obligatorio' using errcode = 'check_violation';
  end if;
  select * into v_pago from public.pagos_empresa where id = p_id;
  if not found then
    raise exception 'El pago no existe' using errcode = 'no_data_found';
  end if;
  perform 1 from public.liquidaciones where id = v_pago.liquidacion_id for update;
  select * into v_pago from public.pagos_empresa where id = p_id for update;
  if v_pago.estado <> 'confirmado' then
    raise exception 'Solo se puede anular un pago confirmado' using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'anular', true);
  perform set_config('app.motivo', btrim(p_motivo), true);
  update public.pagos_empresa
  set estado = 'anulado', anulado_por = (select auth.uid()), anulado_en = now(), motivo_anulacion = btrim(p_motivo)
  where id = p_id;
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

revoke execute on function
  public.proveedores_liquidacion(),
  public.configurar_liquidacion_proveedor(uuid, text, text, numeric),
  public.generar_liquidacion(uuid, uuid, timestamptz, timestamptz, jsonb, text),
  public.cerrar_liquidacion(uuid),
  public.anular_liquidacion(uuid, text),
  public.registrar_pago_empresa(uuid, uuid, numeric, uuid, text),
  public.anular_pago_empresa(uuid, text)
from public, anon;
grant execute on function
  public.proveedores_liquidacion(),
  public.configurar_liquidacion_proveedor(uuid, text, text, numeric),
  public.generar_liquidacion(uuid, uuid, timestamptz, timestamptz, jsonb, text),
  public.cerrar_liquidacion(uuid),
  public.anular_liquidacion(uuid, text),
  public.registrar_pago_empresa(uuid, uuid, numeric, uuid, text),
  public.anular_pago_empresa(uuid, text)
to authenticated;
