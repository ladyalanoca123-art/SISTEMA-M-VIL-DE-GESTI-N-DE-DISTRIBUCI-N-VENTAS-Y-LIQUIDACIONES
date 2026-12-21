-- Pruebas de ventas al contado y al crédito, venta en firme y devoluciones (Capa 5).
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

create function pg_temp.poder(tienda uuid, producto uuid) returns numeric language sql as $$
  select coalesce((select en_poder from public.mercaderia_en_poder where tienda_id = tienda and producto_id = producto), 0)
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

\set admin '00000000-0000-0000-0000-00000000000a'
\set operador '00000000-0000-0000-0000-00000000000b'
\set inactivo '00000000-0000-0000-0000-00000000000c'

-- ===== Datos de prueba (genéricos) =====
set role authenticated;
select pg_temp.como(:'admin');
-- Las devoluciones empiezan desactivadas (D-08); estas pruebas las usan.
select public.activar_devoluciones(true);
select id as proveedor from public.proveedores limit 1 \gset
select public.crear_producto(:'proveedor', 'V-001', 'Producto X', 'UNIDAD', 10.00, 6.00) as px \gset
select public.crear_producto(:'proveedor', 'V-002', 'Producto Y', 'CAJA', 25.50, 20.00) as py \gset
insert into public.medios_pago (nombre) values ('Transferencia de prueba') returning id as medio \gset
insert into public.motivos_devolucion (nombre) values ('Motivo de prueba') returning id as motivo \gset

insert into public.tiendas (nombre) values ('Sin modalidad') returning id as t_sin \gset
insert into public.tiendas (nombre, modalidad) values ('Consigna sin crédito', 'consignacion') returning id as t_cons \gset
insert into public.tiendas (nombre, modalidad) values ('Consigna con crédito', 'consignacion') returning id as t_cons_cred \gset
insert into public.tiendas (nombre, modalidad) values ('Firme sin crédito', 'firme') returning id as t_firme \gset
insert into public.tiendas (nombre, modalidad) values ('Firme con crédito', 'firme') returning id as t_firme_cred \gset
select public.cambiar_credito_tienda(:'t_cons_cred', true, 'Prueba');
select public.cambiar_credito_tienda(:'t_firme_cred', true, 'Prueba');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, false, false, true, 'Sin crédito para la prueba');

-- ===== Modalidad obligatoria =====
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L, null, true)$$, :'t_sin',
  pg_temp.lineas(:'px', '1')), '23514', 'una tienda sin forma de pago definida no recibe distribuciones');
select pg_temp.comprobar((select modalidad is null from public.tiendas where id = :'t_sin'), 'la forma de pago de una tienda no tiene valor por defecto');

-- ===== Consignación: entregar y luego vender =====
select pg_temp.como(:'operador');
select public.guardar_distribucion(gen_random_uuid(), :'t_cons', pg_temp.lineas(:'px', '10', :'py', '4'), null, true, 202.00) as d_cons \gset
select pg_temp.comprobar((select count(*) from public.ventas where distribucion_id = :'d_cons') = 0,
  'en consignación, entregar no genera venta');

select gen_random_uuid() as clave_contado \gset
select public.registrar_venta(:'clave_contado', :'t_cons', 'contado', pg_temp.lineas(:'px', '3', :'py', '1'), 55.50, :'medio', 'Op 123') as v_contado \gset
select pg_temp.comprobar((select saldo = 0 and pagado = 55.50 and estado_pago = 'pagado' from public.ventas_estado_pago where venta_id = :'v_contado'),
  'una venta al contado queda con saldo 0 y estado Pagado');
select pg_temp.comprobar((select count(*) = 1 and sum(monto) = 55.50 from public.cobros where venta_contado_id = :'v_contado' and estado = 'confirmado'),
  'la venta al contado nace con un cobro igual al total');
select pg_temp.comprobar(public.registrar_venta(:'clave_contado', :'t_cons', 'contado', pg_temp.lineas(:'px', '3', :'py', '1'), 55.50, :'medio') = :'v_contado'
  and (select count(*) from public.ventas where tienda_id = :'t_cons') = 1, 'reenviar la misma venta no la duplica');
select pg_temp.comprobar(pg_temp.poder(:'t_cons', :'px') = 7 and pg_temp.poder(:'t_cons', :'py') = 3,
  'vender baja la mercadería en poder de la tienda');

select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 80, %L)$$, :'t_cons',
  pg_temp.lineas(:'px', '8'), :'medio'), '23514', 'no se vende más de lo que la tienda tiene en su poder');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 10)$$, :'t_cons',
  pg_temp.lineas(:'px', '1')), '23514', 'una venta al contado exige medio de pago');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 99, %L)$$, :'t_cons',
  pg_temp.lineas(:'px', '1'), :'medio'), 'SDV01', 'si el total que vio el usuario no coincide, no se registra');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'credito', %L, 10)$$, :'t_cons',
  pg_temp.lineas(:'px', '1')), '23514', 'una venta al crédito a un cliente no autorizado se rechaza');

-- Crédito: cliente autorizado, pero el operador no tiene permiso.
select public.guardar_distribucion(gen_random_uuid(), :'t_cons_cred', pg_temp.lineas(:'px', '5'), null, true, 50.00) as d_cons_cred \gset
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'credito', %L, 20)$$, :'t_cons_cred',
  pg_temp.lineas(:'px', '2')), '42501', 'un operador sin permiso no puede vender al crédito');

select pg_temp.como(:'admin');
select public.actualizar_usuario(:'operador', 'Operador', 'operador', true, true, false, true, 'Prueba de permiso');
select pg_temp.como(:'operador');
select public.registrar_venta(gen_random_uuid(), :'t_cons_cred', 'credito', pg_temp.lineas(:'px', '2'), 20.00) as v_credito \gset
select pg_temp.comprobar((select saldo = 20 and pagado = 0 and estado_pago = 'pendiente' from public.ventas_estado_pago where venta_id = :'v_credito'),
  'una venta al crédito queda con saldo igual al total y estado Pendiente');
select pg_temp.comprobar((select count(*) from public.cobros where tienda_id = :'t_cons_cred') = 0,
  'una venta al crédito no se cuenta como dinero cobrado');

-- ===== Devoluciones (consignación) =====
select pg_temp.espera_error(format($$select public.registrar_devolucion(gen_random_uuid(), %L, %L)$$, :'t_cons',
  pg_temp.lineas(:'px', '1')), '23514', 'una devolución exige motivo');
select public.registrar_devolucion(gen_random_uuid(), :'t_cons', jsonb_build_array(
  jsonb_build_object('producto_id', :'px', 'cantidad', 2, 'motivo_id', :'motivo'))) as dev1 \gset
select pg_temp.comprobar(pg_temp.poder(:'t_cons', :'px') = 5, 'devolver baja la mercadería en poder de la tienda');
select pg_temp.espera_error(format($$select public.registrar_devolucion(gen_random_uuid(), %L, %L)$$, :'t_cons',
  jsonb_build_array(jsonb_build_object('producto_id', :'px', 'cantidad', 6, 'motivo_id', :'motivo'))), '23514',
  'no se devuelve más de lo que la tienda tiene');
select pg_temp.comprobar((select entregado = vendido + devuelto + en_poder and entregado = 10 and vendido = 3 and devuelto = 2 and en_poder = 5
  from public.mercaderia_en_poder where tienda_id = :'t_cons' and producto_id = :'px'),
  'entregado = vendido + devuelto + en poder');

-- ===== Venta en firme: la venta nace al confirmar la distribución =====
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L, null, true, 10)$$, :'t_firme',
  pg_temp.lineas(:'px', '1')), '23514', 'en firme hay que elegir contado o crédito al distribuir');
select count(*) as distribuciones_antes from public.distribuciones where tienda_id = :'t_firme' \gset
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L, null, true, 10, null, null, 'credito')$$,
  :'t_firme', pg_temp.lineas(:'px', '1')), '23514', 'en firme, una distribución al crédito a un cliente no autorizado se rechaza');
select pg_temp.comprobar((select count(*) from public.distribuciones where tienda_id = :'t_firme') = :distribuciones_antes
  and pg_temp.poder(:'t_firme', :'px') = 0, 'el rechazo es completo: no queda distribución ni mercadería');

select public.guardar_distribucion(gen_random_uuid(), :'t_firme', pg_temp.lineas(:'px', '4'), null, true, 40.00, null, null,
  'contado', :'medio') as d_firme \gset
select id as v_firme from public.ventas where distribucion_id = :'d_firme' \gset
select pg_temp.comprobar((select total = 40 and condicion_pago = 'contado' from public.ventas where id = :'v_firme')
  and (select estado_pago = 'pagado' from public.ventas_estado_pago where venta_id = :'v_firme'),
  'en firme, confirmar la distribución genera su venta y su cobro');
select pg_temp.comprobar(pg_temp.poder(:'t_firme', :'px') = 0
  and (select entregado = 4 and vendido = 4 from public.mercaderia_en_poder where tienda_id = :'t_firme' and producto_id = :'px'),
  'en firme, lo entregado queda vendido');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 10, %L)$$, :'t_firme',
  pg_temp.lineas(:'px', '1'), :'medio'), '23514', 'en firme no se registran ventas aparte');
select pg_temp.espera_error(format($$select public.registrar_devolucion(gen_random_uuid(), %L, %L)$$, :'t_firme',
  jsonb_build_array(jsonb_build_object('producto_id', :'px', 'cantidad', 1, 'motivo_id', :'motivo'))), '23514',
  'en firme, las devoluciones esperan la decisión D-25');

select public.guardar_distribucion(gen_random_uuid(), :'t_firme_cred', pg_temp.lineas(:'py', '2'), null, true, 51.00, null, null,
  'credito') as d_firme_cred \gset
select pg_temp.comprobar((select saldo = 51 and estado_pago = 'pendiente' from public.ventas_estado_pago v
  join public.ventas x on x.id = v.venta_id where x.distribucion_id = :'d_firme_cred'), 'en firme al crédito, la deuda nace con la distribución');

-- ===== La app no escribe directamente y no ve costos =====
select pg_temp.espera_error(format($$insert into public.ventas (tienda_id, condicion_pago, total, clave_operacion) values (%L, 'contado', 1, gen_random_uuid())$$, :'t_cons'),
  '42501', 'la app no inserta ventas sin pasar por la función');
select pg_temp.espera_error(format($$insert into public.cobros (tienda_id, monto, medio_pago_id) values (%L, 1, %L)$$, :'t_cons', :'medio'),
  '42501', 'la app no inserta cobros');
select pg_temp.espera_error($$select costo_unitario from public.detalle_venta$$, '42501', 'el operador no ve el costo de las ventas');
select pg_temp.espera_error($$select 1 from public.reparto_cobro$$, '42501', 'el reparto por producto no se expone a la app');

-- ===== Anulaciones =====
select pg_temp.espera_error(format($$select public.anular_venta(%L, 'error')$$, :'v_contado'), '42501', 'el operador no anula ventas');
select pg_temp.como(:'admin');
select pg_temp.espera_error(format($$select public.anular_venta(%L, 'error')$$, :'v_firme'), '23514',
  'una venta nacida de una distribución solo se anula anulando la distribución');

select public.anular_venta(:'v_contado', 'Cantidad mal anotada');
select pg_temp.comprobar((select estado = 'anulada' from public.ventas where id = :'v_contado')
  and (select estado = 'anulado' and motivo_anulacion = 'Cantidad mal anotada' from public.cobros where venta_contado_id = :'v_contado')
  and not exists (select 1 from public.aplicacion_cobro where venta_id = :'v_contado' and anulado_en is null),
  'anular una venta al contado anula también su cobro y su aplicación');
reset role;
select pg_temp.comprobar(not exists (select 1 from public.reparto_cobro r join public.aplicacion_cobro a on a.id = r.aplicacion_cobro_id
  where a.venta_id = :'v_contado' and r.anulado_en is null), 'y también su reparto por producto');
select pg_temp.comprobar(not exists (select 1 from public.cobros c join public.ventas v on v.id = c.venta_contado_id
  where c.estado = 'confirmado' and v.estado = 'anulada'), 'no queda ningún cobro vigente de una venta anulada');
select pg_temp.comprobar(not exists (
  select 1 from public.aplicacion_cobro a where a.anulado_en is null
    and a.monto_aplicado <> (select sum(r.monto) from public.reparto_cobro r where r.aplicacion_cobro_id = a.id and r.anulado_en is null)),
  'la suma del reparto de cada pago es igual al monto aplicado');
set role authenticated;
select pg_temp.comprobar(pg_temp.poder(:'t_cons', :'px') = 8 and pg_temp.poder(:'t_cons', :'py') = 4,
  'la anulación restablece la mercadería en la tienda');

select public.anular_devolucion(:'dev1', 'No se devolvió');
select pg_temp.comprobar(pg_temp.poder(:'t_cons', :'px') = 10, 'anular una devolución restablece la mercadería');

select public.anular_distribucion(:'d_firme', 'Entrega duplicada');
select pg_temp.comprobar((select estado = 'anulada' from public.ventas where id = :'v_firme')
  and (select estado = 'anulado' from public.cobros where venta_contado_id = :'v_firme')
  and pg_temp.poder(:'t_firme', :'px') = 0
  and (select entregado = 0 and vendido = 0 from public.mercaderia_en_poder where tienda_id = :'t_firme' and producto_id = :'px'),
  'anular una distribución en firme anula su venta y su cobro en la misma operación');

select pg_temp.espera_error(format($$select public.anular_distribucion(%L, 'x')$$, :'d_cons_cred'), '23514',
  'no se anula una distribución cuya mercadería ya se vendió');

select pg_temp.espera_error(format($$update public.ventas set total = 1 where id = %L$$, :'v_credito'), '42501',
  'nadie edita una venta desde la app');
reset role;
select pg_temp.espera_error(format($$update public.ventas set total = 1 where id = %L$$, :'v_credito'), '23514',
  'una venta confirmada no se edita ni desde el dueño de la base');
select pg_temp.espera_error(format($$delete from public.detalle_venta where venta_id = %L$$, :'v_credito'), '23514',
  'las líneas de una venta no se borran ni desde el dueño de la base');
set role authenticated;

-- ===== Usuario desactivado =====
select pg_temp.como(:'inactivo');
select pg_temp.comprobar((select count(*) from public.ventas) = 0 and (select count(*) from public.cobros) = 0,
  'un usuario desactivado no ve ventas ni cobros');
select pg_temp.espera_error(format($$select public.registrar_venta(gen_random_uuid(), %L, 'contado', %L, 10, %L)$$, :'t_cons',
  pg_temp.lineas(:'px', '1'), :'medio'), '42501', 'un usuario desactivado no registra ventas');
reset role;
