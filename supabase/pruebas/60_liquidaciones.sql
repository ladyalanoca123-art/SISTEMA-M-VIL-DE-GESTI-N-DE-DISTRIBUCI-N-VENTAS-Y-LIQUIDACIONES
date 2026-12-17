-- Pruebas de liquidaciones y pagos a la empresa (Capa 7).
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

-- Totales de una liquidación: "base empresa ganancia lineas".
create function pg_temp.totales(liq uuid) returns text language sql as $$
  select total_base || ' ' || total_empresa || ' ' || total_ganancia || ' ' || lineas from public.liquidaciones_estado where liquidacion_id = liq
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

\set admin '00000000-0000-0000-0000-00000000000a'
\set operador '00000000-0000-0000-0000-00000000000b'
\set inactivo '00000000-0000-0000-0000-00000000000c'

-- ===== Datos de prueba (genéricos) =====
set role authenticated;
select pg_temp.como(:'admin');
insert into public.proveedores (nombre) values ('Proveedor A de liquidación'), ('Proveedor B de liquidación');
select id as prov_a from public.proveedores where nombre = 'Proveedor A de liquidación' \gset
select id as prov_b from public.proveedores where nombre = 'Proveedor B de liquidación' \gset
select public.crear_producto(:'prov_a', 'LQ-1', 'Producto con costo', 'UNIDAD', 10.00, 6.00) as p1 \gset
select public.crear_producto(:'prov_a', 'LQ-2', 'Producto sin costo', 'UNIDAD', 5.00) as p2 \gset
select public.crear_producto(:'prov_b', 'LQ-3', 'Producto de otro proveedor', 'UNIDAD', 8.00, 4.00) as p3 \gset
select id as medio from public.medios_pago where activo limit 1 \gset
insert into public.tiendas (nombre, modalidad) values ('Tienda de liquidación', 'consignacion') returning id as tienda \gset
select public.guardar_distribucion(gen_random_uuid(), :'tienda', pg_temp.lineas(:'p1', '20', :'p2', '10', :'p3', '5'), null, true, 290) as dist \gset
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado', pg_temp.lineas(:'p1', '5', :'p2', '2', :'p3', '1'), 68, :'medio') as venta \gset
\set desde '''2000-01-01T00:00:00Z'''
select (now() + interval '1 minute')::text as hasta \gset

-- ===== Configuración del proveedor (sin valores inventados) =====
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, %L, %L)$$, :'prov_a', :'desde', :'hasta'),
  '23514', 'sin base de liquidación definida no se liquida');
select pg_temp.espera_error(format($$select public.configurar_liquidacion_proveedor(%L, 'vendido', 'comision')$$, :'prov_a'),
  '23514', 'la comisión exige escribir el porcentaje');
select pg_temp.espera_error(format($$select public.configurar_liquidacion_proveedor(%L, 'vendido', 'comision', 100)$$, :'prov_a'),
  '23514', 'el porcentaje debe ser menor a 100');
select public.configurar_liquidacion_proveedor(:'prov_a', 'cobrado', 'margen');
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, %L, %L)$$, :'prov_a', :'desde', :'hasta'),
  '23514', 'la base por lo cobrado espera la decisión D-22');
select public.configurar_liquidacion_proveedor(:'prov_a', 'vendido', null);
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, %L, %L)$$, :'prov_a', :'desde', :'hasta'),
  '23514', 'sin forma de calcular la ganancia no se liquida');

-- ===== Operador =====
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.configurar_liquidacion_proveedor(%L, 'vendido', 'margen')$$, :'prov_a'),
  '42501', 'un operador no configura la liquidación');
select pg_temp.espera_error($$select tipo_ganancia from public.proveedores$$, '42501', 'un operador no ve la forma de ganancia del proveedor');
select pg_temp.espera_error($$select * from public.proveedores_liquidacion()$$, '42501', 'un operador no lee la configuración de liquidación');
select pg_temp.comprobar((select count(*) from public.proveedores where id = :'prov_a') = 1, 'un operador sigue viendo el nombre del proveedor');

-- ===== Por lo vendido, ganancia por margen =====
select pg_temp.como(:'admin');
select public.configurar_liquidacion_proveedor(:'prov_a', 'vendido', 'margen');
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, %L, %L)$$, :'prov_a', :'desde', :'hasta'),
  'SDV02', 'si un producto no tiene costo, pide escribirlo');
select gen_random_uuid() as clave1 \gset
select public.generar_liquidacion(:'clave1', :'prov_a', :'desde', :'hasta', jsonb_build_object(:'p2', 3)) as liq1 \gset
select pg_temp.comprobar(pg_temp.totales(:'liq1') = '60.00 36.00 24.00 2',
  'vendido 5×10 + 2×5 = 60; para la empresa 5×6 + 2×3 = 36; ganancia 24; solo productos del proveedor');
select pg_temp.comprobar((select estado from public.liquidaciones where id = :'liq1') = 'abierta', 'la liquidación nace abierta para revisarla');
select pg_temp.comprobar(public.generar_liquidacion(:'clave1', :'prov_a', :'desde', :'hasta', jsonb_build_object(:'p2', 3)) = :'liq1',
  'reenviar la misma operación no crea otra liquidación');
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, %L, %L, %L)$$, :'prov_a', :'desde', :'hasta',
  jsonb_build_object(:'p2', 3)), '23514', 'una línea de venta no se liquida dos veces');
select pg_temp.espera_error(format($$select public.anular_venta(%L, 'Prueba')$$, :'venta'), '23514',
  'una venta incluida en una liquidación no se anula');
select pg_temp.espera_error(format($$select public.registrar_pago_empresa(gen_random_uuid(), %L, 10, %L)$$, :'liq1', :'medio'), '23514',
  'una liquidación abierta todavía no recibe pagos');

-- ===== Cerrar y pagar a la empresa =====
select public.cerrar_liquidacion(:'liq1');
select public.registrar_pago_empresa(gen_random_uuid(), :'liq1', 20, :'medio', 'Transferencia 1') as pe1 \gset
select pg_temp.comprobar((select saldo || ' ' || estado_pago from public.liquidaciones_estado where liquidacion_id = :'liq1') = '16.00 pagada_parcialmente',
  'pago de 20 sobre 36: saldo 16, pagada parcialmente');
select pg_temp.comprobar((select por_pagar from public.por_pagar_empresa where proveedor_id = :'prov_a') = 16, 'por pagar a la empresa: 16');
select pg_temp.espera_error(format($$select public.registrar_pago_empresa(gen_random_uuid(), %L, 16.01, %L)$$, :'liq1', :'medio'), '23514',
  'un pago mayor al saldo de la liquidación se rechaza');
select pg_temp.espera_error(format($$select public.anular_liquidacion(%L, 'Prueba')$$, :'liq1'), '23514',
  'una liquidación con pagos vigentes no se anula');
select public.registrar_pago_empresa(gen_random_uuid(), :'liq1', 16, :'medio') as pe2 \gset
select pg_temp.comprobar((select saldo || ' ' || estado_pago from public.liquidaciones_estado where liquidacion_id = :'liq1') = '0.00 pagada',
  'segundo pago de 16: saldo 0, pagada');

-- ===== Anular y volver a liquidar con otra regla =====
select pg_temp.espera_error(format($$select public.anular_pago_empresa(%L, '')$$, :'pe1'), '23514', 'anular un pago exige motivo');
select public.anular_pago_empresa(:'pe1', 'Pago duplicado');
select public.anular_pago_empresa(:'pe2', 'Pago duplicado');
select public.anular_liquidacion(:'liq1', 'Se calculó con la regla equivocada');
select pg_temp.comprobar((select count(*) from public.detalle_liquidacion where liquidacion_id = :'liq1' and vigente) = 0,
  'anular la liquidación libera sus líneas');
select public.configurar_liquidacion_proveedor(:'prov_a', 'vendido', 'comision', 12.5);
select public.generar_liquidacion(gen_random_uuid(), :'prov_a', :'desde', :'hasta') as liq2 \gset
select pg_temp.comprobar(pg_temp.totales(:'liq2') = '60.00 52.50 7.50 2',
  'comisión de 12,5 % sobre 60: ganancia 7,50 y para la empresa 52,50');
select public.configurar_liquidacion_proveedor(:'prov_a', 'vendido', 'margen');
select pg_temp.comprobar((select tipo_ganancia || ' ' || porcentaje_comision from public.liquidaciones where id = :'liq2') = 'comision 12.50',
  'cambiar la regla después no altera una liquidación ya creada');

-- ===== Por lo entregado (otro proveedor) =====
select public.configurar_liquidacion_proveedor(:'prov_b', 'entregado', 'margen');
select public.generar_liquidacion(gen_random_uuid(), :'prov_b', :'desde', :'hasta') as liq3 \gset
select pg_temp.comprobar(pg_temp.totales(:'liq3') = '40.00 20.00 20.00 1',
  'por lo entregado: 5×8 = 40, para la empresa 5×4 = 20, aunque solo se vendió 1');
select pg_temp.espera_error(format($$select public.anular_distribucion(%L, 'Prueba')$$, :'dist'), '23514',
  'una distribución incluida en una liquidación no se anula');
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, now() - interval '1 day', now() + interval '3 days')$$, :'prov_b'),
  '23514', 'el período no puede terminar en el futuro');

-- ===== Lectura y escrituras directas =====
select pg_temp.como(:'operador');
select pg_temp.comprobar((select count(*) from public.liquidaciones) = 0 and (select count(*) from public.detalle_liquidacion) = 0
  and (select count(*) from public.pagos_empresa) = 0, 'un operador no ve liquidaciones ni pagos a la empresa');
select pg_temp.como(:'admin');
select pg_temp.espera_error(format($$update public.liquidaciones set estado = 'cerrada' where id = %L$$, :'liq2'), '42501',
  'la app no edita liquidaciones directamente');
reset role;
select pg_temp.espera_error(format($$update public.detalle_liquidacion set importe_empresa = 0, ganancia = monto_base where liquidacion_id = %L$$, :'liq2'),
  '23514', 'una línea de liquidación no se edita ni desde el dueño de la base');
select pg_temp.espera_error(format($$update public.liquidaciones set proveedor_id = %L where id = %L$$, :'prov_b', :'liq2'), '23514',
  'una liquidación no cambia de proveedor');
select pg_temp.espera_error(format($$delete from public.pagos_empresa where id = %L$$, :'pe1'), '23514', 'un pago a la empresa no se borra');
set role authenticated;

-- ===== Usuario desactivado =====
select pg_temp.como(:'inactivo');
select pg_temp.espera_error(format($$select public.generar_liquidacion(gen_random_uuid(), %L, %L, %L)$$, :'prov_a', :'desde', :'hasta'),
  '42501', 'un usuario desactivado no liquida');
reset role;
