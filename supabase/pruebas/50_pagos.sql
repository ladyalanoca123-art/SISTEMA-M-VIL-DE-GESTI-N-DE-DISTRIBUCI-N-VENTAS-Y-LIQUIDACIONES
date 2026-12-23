-- Pruebas de pagos en cuotas, saldos y deudas (Capa 6).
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

create function pg_temp.estado(venta uuid) returns text language sql as $$
  select saldo::text || ' ' || estado_pago from public.ventas_estado_pago where venta_id = venta
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

\set admin '00000000-0000-0000-0000-00000000000a'
\set operador '00000000-0000-0000-0000-00000000000b'
\set inactivo '00000000-0000-0000-0000-00000000000c'

-- ===== Datos de prueba (genéricos) =====
set role authenticated;
select pg_temp.como(:'admin');
select id as proveedor from public.proveedores limit 1 \gset
select public.crear_producto(:'proveedor', 'C-001', 'Producto de cuotas', 'UNIDAD', 100.00) as prod \gset
select id as medio from public.medios_pago where activo limit 1 \gset
insert into public.tiendas (nombre, modalidad) values ('Cliente de cuotas', 'consignacion') returning id as tienda \gset
select public.cambiar_credito_tienda(:'tienda', true, 'Prueba');
select public.guardar_distribucion(gen_random_uuid(), :'tienda', jsonb_build_array(jsonb_build_object('producto_id', :'prod', 'cantidad', 20)), null, true, 2000);
select public.registrar_venta(gen_random_uuid(), :'tienda', 'credito', jsonb_build_array(jsonb_build_object('producto_id', :'prod', 'cantidad', 10)), 1000) as venta \gset
select public.registrar_venta(gen_random_uuid(), :'tienda', 'credito', jsonb_build_array(jsonb_build_object('producto_id', :'prod', 'cantidad', 1)), 100) as venta2 \gset
select pg_temp.comprobar(pg_temp.estado(:'venta') = '1000.00 pendiente', 'una venta al crédito de 1.000 empieza Pendiente');
select pg_temp.comprobar(public.max_pagos_por_venta() = 3, 'el máximo de pagos empieza en 3');
-- El ejemplo de la Capa 1 tiene 4 cuotas: se sube el máximo para esa prueba.
select public.guardar_max_pagos(4);

-- ===== Permisos =====
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, false, 'Sin permisos de pagos');
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 100, %L)$$, :'venta', :'medio'), '42501',
  'un operador sin permiso no registra pagos');
select pg_temp.comprobar((select count(*) from public.ventas_estado_pago) = 0 and (select count(*) from public.cobros) = 0
  and (select count(*) from public.deudas_tiendas) = 0, 'un operador sin permiso no ve deudas ni pagos');
select pg_temp.como(:'admin');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, true, false, 'Puede registrar pagos');
select pg_temp.como(:'operador');

-- ===== Cuotas 200, 300, 150 y 350 (prueba de la Capa 1) =====
select public.registrar_pago(gen_random_uuid(), :'venta', 200, :'medio', 'Primera') as pago1 \gset
select pg_temp.comprobar(pg_temp.estado(:'venta') = '800.00 pago_parcial', '1.º pago de 200: saldo 800, Pago parcial');
select gen_random_uuid() as clave2 \gset
select public.registrar_pago(:'clave2', :'venta', 300, :'medio') as pago2 \gset
select pg_temp.comprobar(pg_temp.estado(:'venta') = '500.00 pago_parcial', '2.º pago de 300: saldo 500, Pago parcial');
select pg_temp.comprobar(public.registrar_pago(:'clave2', :'venta', 300, :'medio') = :'pago2' and pg_temp.estado(:'venta') = '500.00 pago_parcial',
  'reenviar el mismo pago no lo registra dos veces');
select public.registrar_pago(gen_random_uuid(), :'venta', 150, :'medio') as pago3 \gset
select pg_temp.comprobar(pg_temp.estado(:'venta') = '350.00 pago_parcial', '3.er pago de 150: saldo 350, Pago parcial');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 350.01, %L)$$, :'venta', :'medio'), '23514',
  'un pago mayor al saldo se rechaza');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 0, %L)$$, :'venta', :'medio'), '23514',
  'un pago de cero se rechaza');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 1.005, %L)$$, :'venta', :'medio'), '23514',
  'un pago con más de 2 decimales se rechaza');
select public.registrar_pago(gen_random_uuid(), :'venta', 350, :'medio') as pago4 \gset
select pg_temp.comprobar(pg_temp.estado(:'venta') = '0.00 pagado', '4.º pago de 350: saldo 0, Pagado');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 1, %L)$$, :'venta', :'medio'), '23514',
  'no se registran pagos a una venta ya pagada');
select pg_temp.comprobar((select array_agg(numero_pago order by fecha) from public.pagos_venta where venta_id = :'venta') = '{1,2,3,4}',
  'los pagos se numeran 1.º a 4.º');

-- ===== Máximo de pagos =====
select pg_temp.como(:'admin');
select public.guardar_max_pagos(1);
select pg_temp.como(:'operador');
select public.registrar_pago(gen_random_uuid(), :'venta2', 10, :'medio');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 10, %L)$$, :'venta2', :'medio'), '23514',
  'no se supera el máximo de pagos configurado');
select pg_temp.espera_error($$select public.guardar_max_pagos(10)$$, '42501', 'el operador no cambia el máximo de pagos');
select pg_temp.como(:'admin');
select pg_temp.espera_error($$select public.guardar_max_pagos(0)$$, '23514', 'el máximo de pagos debe ser al menos 1');
select public.guardar_max_pagos(3);

-- ===== Deuda por tienda y dinero cobrado =====
select pg_temp.comprobar((select deuda from public.deudas_tiendas where tienda_id = :'tienda') = 90,
  'la deuda de la tienda es la suma de los saldos de sus ventas');
select pg_temp.comprobar((select sum(monto) from public.cobros where tienda_id = :'tienda' and estado = 'confirmado') = 1010,
  'el dinero cobrado es la suma de los pagos confirmados');

-- ===== Anular un pago =====
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.anular_pago(%L, 'error')$$, :'pago2'), '42501', 'el operador no anula pagos');
select pg_temp.como(:'admin');
select pg_temp.espera_error(format($$select public.anular_pago(%L, ' ')$$, :'pago2'), '23514', 'anular un pago exige motivo');
select public.anular_pago(:'pago2', 'Monto mal anotado');
select pg_temp.comprobar(pg_temp.estado(:'venta') = '300.00 pago_parcial', 'anular el 2.º pago devuelve el saldo y el estado');
select pg_temp.comprobar((select array_agg(numero_pago order by fecha) filter (where numero_pago is not null) from public.pagos_venta where venta_id = :'venta') = '{1,2,3}',
  'al anular un pago la numeración sigue en orden');
select pg_temp.comprobar(not exists (select 1 from public.aplicacion_cobro where cobro_id = :'pago2' and anulado_en is null),
  'anular un pago anula sus aplicaciones');
select pg_temp.espera_error(format($$select public.anular_pago(%L, 'otra vez')$$, :'pago2'), '23514', 'un pago no se anula dos veces');
select pg_temp.espera_error(format($$select public.anular_venta(%L, 'x')$$, :'venta'), '23514', 'una venta con pagos vigentes no se anula');

-- El cobro de una venta al contado no se anula por separado.
select public.registrar_venta(gen_random_uuid(), :'tienda', 'contado', jsonb_build_array(jsonb_build_object('producto_id', :'prod', 'cantidad', 1)), 100, :'medio') as contado \gset
select id as cobro_contado from public.cobros where venta_contado_id = :'contado' \gset
select pg_temp.espera_error(format($$select public.anular_pago(%L, 'x')$$, :'cobro_contado'), '23514',
  'el cobro de una venta al contado no se anula por separado');

-- ===== Escrituras directas =====
select pg_temp.espera_error(format($$update public.aplicacion_cobro set monto_aplicado = 1 where cobro_id = %L$$, :'pago1'), '42501',
  'la app no edita pagos');
reset role;
select pg_temp.espera_error(format($$update public.aplicacion_cobro set monto_aplicado = 1 where cobro_id = %L$$, :'pago1'), '23514',
  'un pago no se edita ni desde el dueño de la base');
set role authenticated;

-- ===== Usuario desactivado =====
select pg_temp.como(:'inactivo');
select pg_temp.espera_error(format($$select public.registrar_pago(gen_random_uuid(), %L, 1, %L)$$, :'venta', :'medio'), '42501',
  'un usuario desactivado no registra pagos');
reset role;
