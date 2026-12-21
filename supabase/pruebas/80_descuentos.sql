-- Pruebas de descuentos por cliente (precio negociado).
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

-- Descuento total de una línea de venta: (lista − final) × cantidad.
create function pg_temp.precio(venta uuid) returns text language sql security definer as $$
  select precio_lista || ' ' || precio_unitario || ' ' || subtotal from public.detalle_venta where venta_id = venta limit 1
$$;
grant execute on function pg_temp.precio(uuid) to authenticated;

-- ===== Datos de prueba (genéricos) =====
set role authenticated;
select pg_temp.como(:'admin');
insert into public.proveedores (nombre) values ('Proveedor de descuentos');
select id as prov from public.proveedores where nombre = 'Proveedor de descuentos' \gset
select public.crear_producto(:'prov', 'DS-1', 'Producto con descuento', 'UNIDAD', 10.00, 6.00) as p1 \gset
select public.crear_producto(:'prov', 'DS-2', 'Producto sin costo', 'UNIDAD', 5.00) as p2 \gset
select id as medio from public.medios_pago where activo limit 1 \gset
insert into public.tiendas (nombre, modalidad) values ('Tienda con descuento', 'consignacion') returning id as tienda \gset
insert into public.tiendas (nombre, modalidad) values ('Tienda en firme con descuento', 'firme') returning id as firme \gset
select public.guardar_distribucion(gen_random_uuid(), :'tienda', pg_temp.lineas(:'p1', '50', :'p2', '50'), null, true, 750);
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, false, 'Sin descuentos', false);

-- ===== Sin descuento, todo como antes =====
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado', pg_temp.lineas(:'p1', '2'), 20, :'medio') as v0 \gset
select pg_temp.comprobar(pg_temp.precio(:'v0') = '10.00 10.00 20.00', 'sin descuento: precio de lista = precio final');

-- ===== Descuento en la línea =====
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 3, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 1.5))), 25.50, :'medio') as v1 \gset
select pg_temp.comprobar(pg_temp.precio(:'v1') = '10.00 8.50 25.50', 'descuento de 1,50 por unidad: 3 × 8,50 = 25,50');
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1, 'descuento', jsonb_build_object('tipo', 'porcentaje', 'valor', 15))), 8.50, :'medio') as v2 \gset
select pg_temp.comprobar(pg_temp.precio(:'v2') = '10.00 8.50 8.50', 'descuento del 15 %: 10 → 8,50');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 5.5, %L)$$, :'tienda',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 4.5))), :'medio'),
  '23514', 'el precio final no puede quedar por debajo del costo de la empresa');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 0, %L)$$, :'tienda',
  jsonb_build_array(jsonb_build_object('producto_id', :'p2', 'cantidad', 1, 'descuento', jsonb_build_object('tipo', 'porcentaje', 'valor', 100))), :'medio'),
  '23514', 'un descuento del 100 % no se acepta');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 10, %L)$$, :'tienda',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 1))), :'medio'),
  'SDV01', 'el total que vio el usuario debe coincidir con el precio con descuento');

-- ===== Permiso =====
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 9, %L)$$, :'tienda',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 1))), :'medio'),
  '42501', 'un operador sin permiso no da descuentos');
select pg_temp.espera_error(format($$select public.guardar_descuento_tienda(%L, %L, 'monto', 1)$$, :'tienda', :'p1'),
  '42501', 'un operador sin permiso no guarda descuentos de tienda');
select pg_temp.como(:'admin');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, false, 'Puede dar descuentos', true);
select pg_temp.comprobar((select puede_dar_descuentos from public.usuarios where id = :'operador'), 'el administrador da el permiso de descuentos');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, false, 'Sin cambiar descuentos');
select pg_temp.comprobar((select puede_dar_descuentos from public.usuarios where id = :'operador'), 'sin indicar el permiso de descuentos, se conserva');
select pg_temp.como(:'operador');
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 1))), 9, :'medio') as v3 \gset
select pg_temp.comprobar(pg_temp.precio(:'v3') = '10.00 9.00 9.00', 'con permiso, el operador da un descuento');

-- ===== Descuento guardado para la tienda =====
select public.guardar_descuento_tienda(:'tienda', :'p2', 'porcentaje', 10, 'Cliente frecuente');
select pg_temp.comprobar((select precio_final from public.precios_para_tienda(:'tienda') where producto_id = :'p2') = 4.50,
  'la tienda ve su precio con descuento: 5 − 10 % = 4,50');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, false, 'Quitar descuentos', false) from (select pg_temp.como(:'admin')) x;
select pg_temp.como(:'operador');
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado', pg_temp.lineas(:'p2', '2'), 9, :'medio') as v4 \gset
select pg_temp.comprobar(pg_temp.precio(:'v4') = '5.00 4.50 9.00', 'el descuento guardado se aplica solo, aun sin permiso de descuentos');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 10, %L)$$, :'tienda',
  jsonb_build_array(jsonb_build_object('producto_id', :'p2', 'cantidad', 2, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 0.5))), :'medio'),
  '42501', 'cambiar el descuento guardado exige permiso');
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado',
  jsonb_build_array(jsonb_build_object('producto_id', :'p2', 'cantidad', 2, 'descuento', jsonb_build_object('tipo', 'monto', 'valor', 0))), 10, :'medio') as v5 \gset
select pg_temp.comprobar(pg_temp.precio(:'v5') = '5.00 5.00 10.00', 'quitar el descuento en una venta (volver al precio de lista) no exige permiso');
select pg_temp.como(:'admin');
select public.guardar_descuento_tienda(:'tienda', :'p2', null, null, 'Ya no');
select pg_temp.comprobar((select count(*) from public.descuentos_tienda where tienda_id = :'tienda' and activo) = 0
  and (select count(*) from public.descuentos_tienda where tienda_id = :'tienda') = 1, 'quitar el descuento guardado lo desactiva, no lo borra');

-- ===== Tienda en firme: el descuento de la distribución pasa a su venta =====
select public.cambiar_credito_tienda(:'firme', true, 'Prueba');
select public.guardar_distribucion(gen_random_uuid(), :'firme',
  jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 4, 'descuento', jsonb_build_object('tipo', 'porcentaje', 'valor', 20))),
  null, true, 32, null, null, 'credito') as dfirme \gset
select pg_temp.comprobar((select precio_lista || ' ' || precio_unitario from public.detalle_distribucion where distribucion_id = :'dfirme') = '10.00 8.00'
  and (select total from public.ventas where distribucion_id = :'dfirme') = 32, 'en firme: la distribución y su venta llevan el precio con descuento');

-- ===== Reporte =====
\set desde '''2000-01-01T00:00:00Z'''
select (now() + interval '1 minute')::text as hasta \gset
select pg_temp.comprobar((select descuento from public.reporte_descuentos(:'desde', :'hasta') where tienda_id = :'tienda' and codigo = 'DS-1') = 7,
  'reporte de descuentos: 3 × 1,50 + 1 × 1,50 + 1 × 1 = 7');
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select * from public.reporte_descuentos(%L, %L)$$, :'desde', :'hasta'), '42501', 'un operador no ve el reporte de descuentos');
reset role;
