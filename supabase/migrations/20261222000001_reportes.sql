-- Capa 8. Inicio, reportes y exportación.
-- Referencia: Capa 1, apartados 3.6, 5 (Inicio y Reportes), 7.1 y RF-32 a RF-39, RF-54.
--
-- Todo se calcula desde los documentos confirmados; nada se guarda a mano.
-- Las funciones de reportes se ejecutan con los permisos de quien las llama (security invoker):
-- las políticas de cada tabla deciden qué filas ve. Además:
--   * Cobros, deudas y pagos solo para el administrador y quien puede ver deudas o registrar pagos.
--   * Ganancias, costos y por pagar a la empresa solo para el administrador.
-- Ventas y dinero cobrado siempre en columnas separadas.
-- Las fechas del período van de p_desde (incluido) a p_hasta (excluido).
-- Antigüedad de deudas: tramos de 30 días contados desde la confirmación de la venta. Son tramos
-- de lectura, no vencimientos (D-28 sigue sin vencimientos).

-- ---------------------------------------------------------------------------
-- Índices para filtrar por fecha de confirmación.
-- ---------------------------------------------------------------------------
create index if not exists ventas_confirmado_idx on public.ventas (confirmado_en) where estado = 'confirmada';
create index if not exists distribuciones_confirmado_idx on public.distribuciones (confirmado_en) where estado = 'confirmada';
create index if not exists devoluciones_confirmado_idx on public.devoluciones (confirmado_en) where estado = 'confirmada';
create index if not exists cobros_fecha_idx on public.cobros (fecha) where estado = 'confirmado';

-- ---------------------------------------------------------------------------
-- Reporte general del período.
-- ---------------------------------------------------------------------------
create function public.reporte_general(p_desde timestamptz, p_hasta timestamptz)
returns table (
  entregado numeric,
  vendido_contado numeric,
  vendido_credito numeric,
  vendido_total numeric,
  ventas integer,
  devuelto numeric,
  cobrado numeric,
  cobrado_contado numeric,
  cobrado_cuotas numeric,
  pendiente_cobro numeric,
  tiendas_con_deuda integer
)
language sql
stable
set search_path = ''
as $$
  with permiso as (select public.puede_ver_pagos() as ve)
  select
    (select coalesce(sum(total), 0) from public.distribuciones where estado = 'confirmada' and confirmado_en >= p_desde and confirmado_en < p_hasta),
    (select coalesce(sum(total), 0) from public.ventas where estado = 'confirmada' and condicion_pago = 'contado' and confirmado_en >= p_desde and confirmado_en < p_hasta),
    (select coalesce(sum(total), 0) from public.ventas where estado = 'confirmada' and condicion_pago = 'credito' and confirmado_en >= p_desde and confirmado_en < p_hasta),
    (select coalesce(sum(total), 0) from public.ventas where estado = 'confirmada' and confirmado_en >= p_desde and confirmado_en < p_hasta),
    (select count(*)::integer from public.ventas where estado = 'confirmada' and confirmado_en >= p_desde and confirmado_en < p_hasta),
    (select coalesce(sum(total), 0) from public.devoluciones where estado = 'confirmada' and confirmado_en >= p_desde and confirmado_en < p_hasta),
    case when p.ve then (select coalesce(sum(monto), 0) from public.cobros where estado = 'confirmado' and fecha >= p_desde and fecha < p_hasta) end,
    case when p.ve then (select coalesce(sum(monto), 0) from public.cobros where estado = 'confirmado' and venta_contado_id is not null and fecha >= p_desde and fecha < p_hasta) end,
    case when p.ve then (select coalesce(sum(monto), 0) from public.cobros where estado = 'confirmado' and venta_contado_id is null and fecha >= p_desde and fecha < p_hasta) end,
    case when p.ve then (select coalesce(sum(deuda), 0) from public.deudas_tiendas) end,
    case when p.ve then (select count(*)::integer from public.deudas_tiendas where deuda > 0) end
  from permiso p
$$;

-- ---------------------------------------------------------------------------
-- Por tienda: entregado, vendido (contado y crédito), devuelto, cobrado y deuda actual.
-- ---------------------------------------------------------------------------
create function public.reporte_por_tienda(p_desde timestamptz, p_hasta timestamptz)
returns table (
  tienda_id uuid,
  tienda text,
  entregado numeric,
  vendido_contado numeric,
  vendido_credito numeric,
  devuelto numeric,
  cobrado numeric,
  deuda numeric
)
language sql
stable
set search_path = ''
as $$
  with permiso as (select public.puede_ver_pagos() as ve),
  e as (select tienda_id, sum(total) as v from public.distribuciones
        where estado = 'confirmada' and confirmado_en >= p_desde and confirmado_en < p_hasta group by tienda_id),
  vc as (select tienda_id, sum(total) as v from public.ventas
         where estado = 'confirmada' and condicion_pago = 'contado' and confirmado_en >= p_desde and confirmado_en < p_hasta group by tienda_id),
  vr as (select tienda_id, sum(total) as v from public.ventas
         where estado = 'confirmada' and condicion_pago = 'credito' and confirmado_en >= p_desde and confirmado_en < p_hasta group by tienda_id),
  d as (select tienda_id, sum(total) as v from public.devoluciones
        where estado = 'confirmada' and confirmado_en >= p_desde and confirmado_en < p_hasta group by tienda_id),
  c as (select tienda_id, sum(monto) as v from public.cobros
        where estado = 'confirmado' and fecha >= p_desde and fecha < p_hasta group by tienda_id),
  r as (
    select t.id, t.nombre,
      coalesce(e.v, 0) as entregado, coalesce(vc.v, 0) as vendido_contado, coalesce(vr.v, 0) as vendido_credito,
      coalesce(d.v, 0) as devuelto, coalesce(c.v, 0) as cobrado, coalesce(dt.deuda, 0) as deuda
    from public.tiendas t
    left join e on e.tienda_id = t.id
    left join vc on vc.tienda_id = t.id
    left join vr on vr.tienda_id = t.id
    left join d on d.tienda_id = t.id
    left join c on c.tienda_id = t.id
    left join public.deudas_tiendas dt on dt.tienda_id = t.id
  )
  select r.id, r.nombre, r.entregado, r.vendido_contado, r.vendido_credito, r.devuelto,
    case when p.ve then r.cobrado end, case when p.ve then r.deuda end
  from r cross join permiso p
  where r.entregado + r.vendido_contado + r.vendido_credito + r.devuelto + r.cobrado + r.deuda > 0
  order by r.vendido_contado + r.vendido_credito desc, r.nombre
$$;

-- ---------------------------------------------------------------------------
-- Por producto: cantidades y montos entregados, vendidos y devueltos.
-- ---------------------------------------------------------------------------
create function public.reporte_por_producto(p_desde timestamptz, p_hasta timestamptz)
returns table (
  producto_id uuid,
  codigo text,
  nombre text,
  unidad text,
  cantidad_entregada numeric,
  monto_entregado numeric,
  cantidad_vendida numeric,
  monto_vendido numeric,
  cantidad_devuelta numeric,
  monto_devuelto numeric
)
language sql
stable
set search_path = ''
as $$
  with e as (
    select d.producto_id, sum(d.cantidad) as c, sum(d.subtotal) as m
    from public.detalle_distribucion d join public.distribuciones x on x.id = d.distribucion_id
    where x.estado = 'confirmada' and x.confirmado_en >= p_desde and x.confirmado_en < p_hasta group by d.producto_id
  ), v as (
    select d.producto_id, sum(d.cantidad) as c, sum(d.subtotal) as m
    from public.detalle_venta d join public.ventas x on x.id = d.venta_id
    where x.estado = 'confirmada' and x.confirmado_en >= p_desde and x.confirmado_en < p_hasta group by d.producto_id
  ), r as (
    select d.producto_id, sum(d.cantidad) as c, sum(d.subtotal) as m
    from public.detalle_devolucion d join public.devoluciones x on x.id = d.devolucion_id
    where x.estado = 'confirmada' and x.confirmado_en >= p_desde and x.confirmado_en < p_hasta group by d.producto_id
  )
  select p.id, p.codigo, p.nombre, p.unidad,
    coalesce(e.c, 0), coalesce(e.m, 0), coalesce(v.c, 0), coalesce(v.m, 0), coalesce(r.c, 0), coalesce(r.m, 0)
  from public.productos p
  left join e on e.producto_id = p.id
  left join v on v.producto_id = p.id
  left join r on r.producto_id = p.id
  where e.producto_id is not null or v.producto_id is not null or r.producto_id is not null
  order by coalesce(v.m, 0) desc, p.codigo
$$;

-- ---------------------------------------------------------------------------
-- Deudas por cliente y por antigüedad (a hoy). Sin permiso de ver deudas no devuelve filas.
-- ---------------------------------------------------------------------------
create function public.reporte_deudas_antiguedad()
returns table (
  tienda_id uuid,
  tienda text,
  deuda numeric,
  hasta_30 numeric,
  de_31_a_60 numeric,
  de_61_a_90 numeric,
  mas_de_90 numeric,
  ventas_pendientes integer,
  ventas_pago_parcial integer,
  dias_venta_mas_antigua integer
)
language sql
stable
set search_path = ''
as $$
  with s as (
    select v.tienda_id, e.saldo, e.pagado, (current_date - (v.confirmado_en)::date) as dias
    from public.ventas v join public.ventas_estado_pago e on e.venta_id = v.id
    where v.estado = 'confirmada' and e.saldo > 0
  )
  select t.id, t.nombre, sum(s.saldo),
    coalesce(sum(s.saldo) filter (where s.dias <= 30), 0),
    coalesce(sum(s.saldo) filter (where s.dias between 31 and 60), 0),
    coalesce(sum(s.saldo) filter (where s.dias between 61 and 90), 0),
    coalesce(sum(s.saldo) filter (where s.dias > 90), 0),
    count(*)::integer,
    (count(*) filter (where s.pagado > 0))::integer,
    max(s.dias)::integer
  from s join public.tiendas t on t.id = s.tienda_id
  group by t.id, t.nombre
  order by max(s.dias) desc, sum(s.saldo) desc
$$;

-- ---------------------------------------------------------------------------
-- Clientes con pago parcial, pendientes y al día (RF-54), a hoy.
-- Al día: tiene ventas al crédito y ninguna con saldo.
-- ---------------------------------------------------------------------------
create function public.reporte_estado_clientes()
returns table (
  tienda_id uuid,
  tienda text,
  estado text,
  deuda numeric,
  ventas_credito integer,
  ventas_pago_parcial integer,
  ventas_pendientes integer,
  ultimo_pago timestamptz
)
language sql
stable
set search_path = ''
as $$
  with x as (
    select v.tienda_id,
      count(*) as ventas_credito,
      count(*) filter (where e.estado_pago = 'pago_parcial') as parciales,
      count(*) filter (where e.estado_pago = 'pendiente') as pendientes,
      sum(e.saldo) as deuda
    from public.ventas v join public.ventas_estado_pago e on e.venta_id = v.id
    where v.estado = 'confirmada' and v.condicion_pago = 'credito'
    group by v.tienda_id
  )
  select t.id, t.nombre,
    case when x.parciales > 0 then 'pago_parcial' when x.pendientes > 0 then 'pendiente' else 'al_dia' end,
    x.deuda, x.ventas_credito::integer, x.parciales::integer, x.pendientes::integer,
    (select max(c.fecha) from public.cobros c where c.tienda_id = t.id and c.estado = 'confirmado' and c.venta_contado_id is null)
  from x join public.tiendas t on t.id = x.tienda_id
  order by case when x.parciales > 0 then 0 when x.pendientes > 0 then 1 else 2 end, x.deuda desc, t.nombre
$$;

-- ---------------------------------------------------------------------------
-- Pagos por cliente y por venta en el período (incluye el cobro de las ventas al contado).
-- ---------------------------------------------------------------------------
create function public.reporte_pagos(p_desde timestamptz, p_hasta timestamptz)
returns table (
  cobro_id uuid,
  numero bigint,
  fecha timestamptz,
  tienda_id uuid,
  tienda text,
  venta_id uuid,
  numero_venta bigint,
  numero_pago bigint,
  es_contado boolean,
  medio text,
  referencia text,
  monto numeric
)
language sql
stable
set search_path = ''
as $$
  select c.id, c.numero, c.fecha, c.tienda_id, t.nombre, pv.venta_id, v.numero, pv.numero_pago, pv.es_contado, m.nombre, c.referencia, pv.monto
  from public.pagos_venta pv
  join public.cobros c on c.id = pv.cobro_id
  join public.ventas v on v.id = pv.venta_id
  join public.tiendas t on t.id = c.tienda_id
  join public.medios_pago m on m.id = c.medio_pago_id
  where c.estado = 'confirmado' and pv.anulado_en is null and c.fecha >= p_desde and c.fecha < p_hasta
  order by t.nombre, v.numero, c.fecha
$$;

-- ---------------------------------------------------------------------------
-- Devoluciones del período, por línea, con su motivo.
-- ---------------------------------------------------------------------------
create function public.reporte_devoluciones(p_desde timestamptz, p_hasta timestamptz)
returns table (
  devolucion_id uuid,
  numero bigint,
  fecha timestamptz,
  tienda text,
  codigo text,
  producto text,
  unidad text,
  cantidad numeric,
  monto numeric,
  motivo text
)
language sql
stable
set search_path = ''
as $$
  select x.id, x.numero, x.confirmado_en, t.nombre, p.codigo, p.nombre, p.unidad, d.cantidad, d.subtotal, mo.nombre
  from public.detalle_devolucion d
  join public.devoluciones x on x.id = d.devolucion_id
  join public.tiendas t on t.id = x.tienda_id
  join public.productos p on p.id = d.producto_id
  join public.motivos_devolucion mo on mo.id = d.motivo_id
  where x.estado = 'confirmada' and x.confirmado_en >= p_desde and x.confirmado_en < p_hasta
  order by x.confirmado_en, x.numero, p.codigo
$$;

-- ---------------------------------------------------------------------------
-- Ganancias por proveedor (solo administrador). Necesita los costos: security definer.
--   * Liquidada: líneas de liquidaciones vigentes con fecha del documento en el período.
--   * Estimada: documentos del período que todavía no están en una liquidación, calculados
--     con la base y la ganancia que hoy tiene el proveedor (3.5: "ganancia estimada con la misma base").
--   * Sin dato: monto base que no se puede estimar (proveedor sin forma de liquidar definida,
--     base por lo cobrado hasta D-22, o margen sin costo registrado).
-- ---------------------------------------------------------------------------
create function public.reporte_ganancias(p_desde timestamptz, p_hasta timestamptz)
returns table (
  proveedor_id uuid,
  proveedor text,
  base_liquidacion text,
  tipo_ganancia text,
  porcentaje_comision numeric,
  base_liquidada numeric,
  ganancia_liquidada numeric,
  base_pendiente numeric,
  ganancia_estimada numeric,
  base_sin_dato numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
  with liq as (
    select p.proveedor_id, sum(dl.monto_base) as base, sum(dl.ganancia) as ganancia
    from public.detalle_liquidacion dl
    join public.productos p on p.id = dl.producto_id
    where dl.vigente and dl.fecha >= p_desde and dl.fecha < p_hasta
    group by p.proveedor_id
  ),
  origenes as (
    select p.proveedor_id, d.cantidad, d.subtotal, d.costo_unitario, 'vendido'::text as base
    from public.detalle_venta d
    join public.ventas v on v.id = d.venta_id
    join public.productos p on p.id = d.producto_id
    where v.estado = 'confirmada' and v.confirmado_en >= p_desde and v.confirmado_en < p_hasta
      and not exists (select 1 from public.detalle_liquidacion dl where dl.vigente and dl.origen_tipo = 'detalle_venta' and dl.origen_id = d.id)
    union all
    select p.proveedor_id, d.cantidad, d.subtotal, d.costo_unitario, 'entregado'
    from public.detalle_distribucion d
    join public.distribuciones x on x.id = d.distribucion_id
    join public.productos p on p.id = d.producto_id
    where x.estado = 'confirmada' and x.confirmado_en >= p_desde and x.confirmado_en < p_hasta
      and not exists (select 1 from public.detalle_liquidacion dl where dl.vigente and dl.origen_tipo = 'detalle_distribucion' and dl.origen_id = d.id)
  ),
  pend as (
    select o.proveedor_id,
      sum(o.subtotal) as base,
      sum(case
        when pr.tipo_ganancia = 'margen' and o.costo_unitario is not null then o.subtotal - round(o.cantidad * o.costo_unitario, 2)
        when pr.tipo_ganancia = 'comision' then round(o.subtotal * pr.porcentaje_comision / 100, 2)
      end) as ganancia,
      sum(o.subtotal) filter (where pr.tipo_ganancia is null or (pr.tipo_ganancia = 'margen' and o.costo_unitario is null)) as sin_dato
    from origenes o
    join public.proveedores pr on pr.id = o.proveedor_id
    -- Solo los documentos que corresponden a la base del proveedor.
    where o.base = coalesce(pr.base_liquidacion, 'vendido')
    group by o.proveedor_id
  ),
  sin_base as (
    -- Proveedores por lo cobrado (D-22) o sin base: lo vendido del período no se puede estimar.
    select p.proveedor_id, sum(d.subtotal) as base
    from public.detalle_venta d
    join public.ventas v on v.id = d.venta_id
    join public.productos p on p.id = d.producto_id
    join public.proveedores pr on pr.id = p.proveedor_id
    where v.estado = 'confirmada' and v.confirmado_en >= p_desde and v.confirmado_en < p_hasta
      and (pr.base_liquidacion is null or pr.base_liquidacion in ('cobrado', 'recibido'))
    group by p.proveedor_id
  )
  select pr.id, pr.nombre, pr.base_liquidacion, pr.tipo_ganancia, pr.porcentaje_comision,
    coalesce(liq.base, 0), coalesce(liq.ganancia, 0),
    case when pr.base_liquidacion in ('vendido', 'entregado') then coalesce(pend.base, 0) else 0 end,
    case when pr.base_liquidacion in ('vendido', 'entregado') then coalesce(pend.ganancia, 0) else 0 end,
    case when pr.base_liquidacion in ('vendido', 'entregado') then coalesce(pend.sin_dato, 0) else coalesce(sin_base.base, 0) end
  from public.proveedores pr
  left join liq on liq.proveedor_id = pr.id
  left join pend on pend.proveedor_id = pr.id
  left join sin_base on sin_base.proveedor_id = pr.id
  where liq.proveedor_id is not null or pend.proveedor_id is not null or sin_base.proveedor_id is not null
  order by pr.nombre;
end;
$$;

-- ---------------------------------------------------------------------------
-- Inicio: alertas y últimos movimientos.
-- ---------------------------------------------------------------------------
create function public.alertas_inicio()
returns table (tipo text, cantidad integer, detalle text)
language sql
stable
set search_path = ''
as $$
  select 'borradores', count(*)::integer, null::text
  from public.distribuciones where estado = 'borrador'
  having count(*) > 0
  union all
  select 'liquidaciones_abiertas', count(*)::integer, null
  from public.liquidaciones where estado = 'abierta'
  having count(*) > 0
  union all
  select * from (
    select 'deuda_antigua', d.dias_venta_mas_antigua, d.tienda
    from public.reporte_deudas_antiguedad() d
    limit 3
  ) a
$$;

create function public.ultimos_movimientos(p_limite integer default 10)
returns table (tipo text, documento_id uuid, numero bigint, fecha timestamptz, tienda text, monto numeric, detalle text)
language sql
stable
set search_path = ''
as $$
  select * from (
    select 'distribucion'::text, x.id, x.numero, x.confirmado_en, t.nombre, x.total, null::text
    from public.distribuciones x join public.tiendas t on t.id = x.tienda_id
    where x.estado = 'confirmada'
    union all
    select 'venta', x.id, x.numero, x.confirmado_en, t.nombre, x.total, x.condicion_pago
    from public.ventas x join public.tiendas t on t.id = x.tienda_id
    where x.estado = 'confirmada'
    union all
    select 'devolucion', x.id, x.numero, x.confirmado_en, t.nombre, x.total, null
    from public.devoluciones x join public.tiendas t on t.id = x.tienda_id
    where x.estado = 'confirmada'
    union all
    select 'pago', a.venta_id, x.numero, x.fecha, t.nombre, x.monto, null
    from public.cobros x join public.tiendas t on t.id = x.tienda_id
    join public.aplicacion_cobro a on a.cobro_id = x.id and a.anulado_en is null
    where x.estado = 'confirmado' and x.venta_contado_id is null
  ) m (tipo, documento_id, numero, fecha, tienda, monto, detalle)
  order by m.fecha desc
  limit least(greatest(coalesce(p_limite, 10), 1), 50)
$$;

revoke execute on function
  public.reporte_general(timestamptz, timestamptz),
  public.reporte_por_tienda(timestamptz, timestamptz),
  public.reporte_por_producto(timestamptz, timestamptz),
  public.reporte_deudas_antiguedad(),
  public.reporte_estado_clientes(),
  public.reporte_pagos(timestamptz, timestamptz),
  public.reporte_devoluciones(timestamptz, timestamptz),
  public.reporte_ganancias(timestamptz, timestamptz),
  public.alertas_inicio(),
  public.ultimos_movimientos(integer)
from public, anon;
grant execute on function
  public.reporte_general(timestamptz, timestamptz),
  public.reporte_por_tienda(timestamptz, timestamptz),
  public.reporte_por_producto(timestamptz, timestamptz),
  public.reporte_deudas_antiguedad(),
  public.reporte_estado_clientes(),
  public.reporte_pagos(timestamptz, timestamptz),
  public.reporte_devoluciones(timestamptz, timestamptz),
  public.reporte_ganancias(timestamptz, timestamptz),
  public.alertas_inicio(),
  public.ultimos_movimientos(integer)
to authenticated;
