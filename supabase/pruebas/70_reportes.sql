-- Pruebas de reportes e Inicio (Capa 8).
-- Usa los usuarios de 10_usuarios.sql: a = administrador, b = operador, c = desactivado.
\set ON_ERROR_STOP on

create function pg_temp.comprobar(condicion boolean, nombre text) returns void language plpgsql as $$
begin
  if condicion is not true then raise exception 'FALLA: %', nombre; end if;
  raise notice 'ok: %', nombre;
end $$;

create function pg_temp.espera_error(sentencia text, estado text, nombre text) returns void language plpgsql as $$
begin
  execute sentencia;
  raise exception 'FALLA: % (no dio error)', nombre;
exception when others then
  if sqlstate = estado then
    raise notice 'ok: %', nombre;
  else
    raise exception 'FALLA: % (error % %)', nombre, sqlstate, sqlerrm;
  end if;
end $$;

create function pg_temp.como(usuario text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', usuario)::text, false);
end $$;

create function pg_temp.lineas(variadic pares text[]) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('producto_id', pares[i], 'cantidad', pares[i + 1]::numeric)), '[]'::jsonb)
  from generate_series(1, array_length(pares, 1), 2) as i
$$;


grant execute on all functions in schema pg_temp to anon, authenticated;

\set admin '00000000-0000-0000-0000-00000000000a'
\set operador '00000000-0000-0000-0000-00000000000b'
\set inactivo '00000000-0000-0000-0000-00000000000c'

-- ===== Datos de prueba (genéricos) =====
-- ===== Datos de prueba (genéricos) =====
set role authenticated;
select pg_temp.como(:'admin');
insert into public.proveedores (nombre) values ('Proveedor de reportes');
select id as prov from public.proveedores where nombre = 'Proveedor de reportes' \gset
select public.configurar_liquidacion_proveedor(:'prov', 'vendido', 'margen');
select public.crear_producto(:'prov', 'RP-1', 'Producto de reportes', 'UNIDAD', 10.00, 7.00) as p1 \gset
select public.crear_producto(:'prov', 'RP-2', 'Producto sin costo', 'UNIDAD', 4.00) as p2 \gset
select id as medio from public.medios_pago where activo limit 1 \gset
select id as motivo from public.motivos_devolucion where activo limit 1 \gset
insert into public.tiendas (nombre, modalidad) values ('Tienda de reportes', 'consignacion') returning id as tienda \gset
insert into public.tiendas (nombre, modalidad) values ('Tienda al día', 'consignacion') returning id as tienda2 \gset
select public.cambiar_credito_tienda(:'tienda', true, 'Prueba');
select public.cambiar_credito_tienda(:'tienda2', true, 'Prueba');
select public.guardar_distribucion(gen_random_uuid(), :'tienda', pg_temp.lineas(:'p1', '20', :'p2', '10'), null, true, 240);
select public.guardar_distribucion(gen_random_uuid(), :'tienda2', pg_temp.lineas(:'p1', '5'), null, true, 50);
-- Contado 30 (3 × 10); crédito 100 (10 × 10) con un pago de 40; crédito 8 (2 × 4) sin pagos.
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado', pg_temp.lineas(:'p1', '3'), 30, :'medio') as v_contado \gset
select public.registrar_venta(gen_random_uuid(), :'tienda', 'credito', pg_temp.lineas(:'p1', '10'), 100) as v_credito \gset
select public.registrar_venta(gen_random_uuid(), :'tienda', 'credito', pg_temp.lineas(:'p2', '2'), 8) as v_vieja \gset
select public.registrar_pago(gen_random_uuid(), :'v_credito', 40, :'medio');
-- La otra tienda compra al crédito y paga todo: queda al día.
select public.registrar_venta(gen_random_uuid(), :'tienda2', 'credito', pg_temp.lineas(:'p1', '1'), 10) as v_aldia \gset
select public.registrar_pago(gen_random_uuid(), :'v_aldia', 10, :'medio');
select public.registrar_devolucion(gen_random_uuid(), :'tienda', jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1, 'motivo_id', :'motivo')));

-- La venta sin pagos se fecha 45 días atrás (solo para la prueba de antigüedad y de períodos).
reset role;
set session_replication_role = replica;
update public.ventas set confirmado_en = now() - interval '45 days' where id = :'v_vieja';
set session_replication_role = origin;
set role authenticated;
select pg_temp.como(:'admin');

\set desde '''2000-01-01T00:00:00Z'''
select (now() + interval '1 minute')::text as hasta \gset
select (now() - interval '1 day')::text as ayer \gset

-- ===== Por tienda =====
select pg_temp.comprobar((select entregado || ' ' || vendido_contado || ' ' || vendido_credito || ' ' || devuelto || ' ' || cobrado || ' ' || deuda
  from public.reporte_por_tienda(:'desde', :'hasta') where tienda_id = :'tienda') = '240.00 30.00 108.00 10.00 70.00 68.00',
  'por tienda: entregado 240, contado 30, crédito 108, devuelto 10, cobrado 30 + 40 = 70, deuda 60 + 8 = 68');
select pg_temp.comprobar((select vendido_credito from public.reporte_por_tienda(:'ayer', :'hasta') where tienda_id = :'tienda') = 100,
  'el período deja fuera la venta de hace 45 días');

-- ===== General = suma por tienda =====
select pg_temp.comprobar((select g.vendido_total = g.vendido_contado + g.vendido_credito
    and g.vendido_contado = (select sum(vendido_contado) from public.reporte_por_tienda(:'desde', :'hasta'))
    and g.cobrado = (select sum(cobrado) from public.reporte_por_tienda(:'desde', :'hasta'))
    and g.pendiente_cobro = (select sum(deuda) from public.reporte_por_tienda(:'desde', :'hasta'))
    from public.reporte_general(:'desde', :'hasta') g),
  'el reporte general cuadra con la suma por tienda; vendido = contado + crédito');
select pg_temp.comprobar((select cobrado_contado + cobrado_cuotas = cobrado from public.reporte_general(:'desde', :'hasta')),
  'cobrado = cobro de contado + pagos de crédito');

-- ===== Por producto =====
select pg_temp.comprobar((select cantidad_entregada || ' ' || cantidad_vendida || ' ' || monto_vendido || ' ' || cantidad_devuelta
  from public.reporte_por_producto(:'desde', :'hasta') where producto_id = :'p1') = '25.000 14.000 140.00 1.000',
  'por producto: entregado 25, vendido 14 por 140, devuelto 1');

-- ===== Deudas por antigüedad y estado de clientes =====
select pg_temp.comprobar((select deuda || ' ' || hasta_30 || ' ' || de_31_a_60 || ' ' || ventas_pendientes || ' ' || ventas_pago_parcial || ' ' || dias_venta_mas_antigua
  from public.reporte_deudas_antiguedad() where tienda_id = :'tienda') = '68.00 60.00 8.00 2 1 45',
  'antigüedad: 60 de este mes, 8 de hace 45 días; 2 ventas con saldo, 1 con pago parcial');
select pg_temp.comprobar((select estado from public.reporte_estado_clientes() where tienda_id = :'tienda') = 'pago_parcial',
  'una tienda con una venta pagada en parte figura con pago parcial');
select pg_temp.comprobar((select estado || ' ' || deuda from public.reporte_estado_clientes() where tienda_id = :'tienda2') = 'al_dia 0.00',
  'una tienda que pagó todo figura al día');

-- ===== Pagos y devoluciones =====
select pg_temp.comprobar((select count(*) || ' ' || sum(monto) from public.reporte_pagos(:'desde', :'hasta') where tienda_id = :'tienda') = '2 70.00',
  'pagos de la tienda: cobro de contado 30 y pago de crédito 40');
select pg_temp.comprobar((select numero_pago from public.reporte_pagos(:'desde', :'hasta') where venta_id = :'v_credito') = 1,
  'cada pago lleva su número dentro de la venta');
select pg_temp.comprobar((select motivo is not null and monto = 10 from public.reporte_devoluciones(:'desde', :'hasta') where tienda = 'Tienda de reportes'),
  'devoluciones con su motivo y monto');

-- ===== Ganancias (administrador) =====
select pg_temp.comprobar((select base_pendiente || ' ' || ganancia_estimada || ' ' || base_sin_dato from public.reporte_ganancias(:'desde', :'hasta') where proveedor_id = :'prov')
  = '148.00 42.00 8.00', 'ganancia estimada: (14 × 10) − (14 × 7) = 42; 8 vendidos sin costo quedan sin dato');
select public.generar_liquidacion(gen_random_uuid(), :'prov', :'desde', :'hasta', jsonb_build_object(:'p2', 1));
select pg_temp.comprobar((select base_liquidada || ' ' || ganancia_liquidada || ' ' || base_pendiente from public.reporte_ganancias(:'desde', :'hasta') where proveedor_id = :'prov')
  = '148.00 48.00 0', 'al liquidar, la ganancia pasa de estimada a liquidada (42 + 8 − 2 = 48)');
select pg_temp.comprobar((select count(*) from public.alertas_inicio() where tipo = 'liquidaciones_abiertas') = 1, 'Inicio avisa de una liquidación abierta');
select pg_temp.comprobar((select count(*) from public.ultimos_movimientos(10)) = 10 and (select count(*) from public.ultimos_movimientos(500)) <= 50,
  'últimos movimientos: 10 por defecto y nunca más de 50');

-- ===== Operador sin permisos de pagos =====
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, false, 'Sin permisos de pagos');
select pg_temp.como(:'operador');
select pg_temp.comprobar((select cobrado is null and pendiente_cobro is null and vendido_total > 0 from public.reporte_general(:'desde', :'hasta')),
  'un operador sin permiso ve lo vendido pero no lo cobrado ni las deudas');
select pg_temp.comprobar((select cobrado is null and deuda is null from public.reporte_por_tienda(:'desde', :'hasta') where tienda_id = :'tienda'),
  'por tienda, sin permiso no ve cobrado ni deuda');
select pg_temp.comprobar((select count(*) from public.reporte_deudas_antiguedad()) = 0 and (select count(*) from public.reporte_pagos(:'desde', :'hasta')) = 0
  and (select count(*) from public.reporte_estado_clientes()) = 0, 'sin permiso no ve deudas, pagos ni estado de clientes');
select pg_temp.espera_error(format($$select * from public.reporte_ganancias(%L, %L)$$, :'desde', :'hasta'), '42501', 'un operador no ve ganancias');
select pg_temp.comprobar((select count(*) from public.alertas_inicio() where tipo in ('liquidaciones_abiertas', 'deuda_antigua')) = 0,
  'las alertas de Inicio respetan los permisos');
select pg_temp.como(:'admin');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, true, 'Puede ver deudas');
select pg_temp.como(:'operador');
select pg_temp.comprobar((select deuda from public.reporte_deudas_antiguedad() where tienda_id = :'tienda') = 68, 'con permiso de ver deudas, sí las ve');

-- ===== Usuario desactivado =====
select pg_temp.como(:'inactivo');
select pg_temp.comprobar((select count(*) from public.reporte_por_tienda(:'desde', :'hasta')) = 0, 'un usuario desactivado no ve datos');
reset role;
