-- Pruebas de distribuciones, kardex y mercadería en poder de la tienda (Capa 4).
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
set role authenticated;
select pg_temp.como(:'admin');
select id as proveedor from public.proveedores limit 1 \gset
select public.crear_producto(:'proveedor', 'D-001', 'Artículo A', 'UNIDAD', 7.29, 5.00) as prod_a \gset
select public.crear_producto(:'proveedor', 'D-002', 'Artículo B', 'KG', 3.33, 2.00) as prod_b \gset
select public.crear_producto(:'proveedor', 'D-003', 'Artículo inactivo', 'UNIDAD', 1) as prod_inactivo \gset
update public.productos set activo = false where id = :'prod_inactivo';
insert into public.tiendas (nombre, modalidad) values ('Cliente de prueba', 'consignacion') returning id as tienda \gset
insert into public.tiendas (nombre, activo, modalidad) values ('Cliente inactivo', false, 'consignacion') returning id as tienda_inactiva \gset

-- ===== Operador: borrador, cálculo y confirmación =====
select pg_temp.como(:'operador');
select gen_random_uuid() as clave1 \gset
select public.guardar_distribucion(:'clave1', :'tienda', pg_temp.lineas(:'prod_a', '3', :'prod_b', '2.5'), 'Primera visita') as dist1 \gset

select pg_temp.comprobar((select estado = 'borrador' and total = 30.20 from public.distribuciones where id = :'dist1'),
  'el borrador calcula Cantidad × Precio y el total con decimales exactos (3 × 7.29 + 2.5 × 3.33 = 30.20)');
select pg_temp.comprobar((select subtotal from public.detalle_distribucion where distribucion_id = :'dist1' and producto_id = :'prod_b') = 8.33,
  'el subtotal se redondea a 2 decimales');
select pg_temp.comprobar((select count(*) from public.movimientos_inventario where documento_id = :'dist1') = 0,
  'un borrador no mueve el kardex');

select pg_temp.comprobar(public.guardar_distribucion(:'clave1', :'tienda', pg_temp.lineas(:'prod_a', '99')) = :'dist1',
  'reenviar con la misma clave devuelve el mismo documento');
select pg_temp.comprobar((select count(*) from public.distribuciones where clave_operacion = :'clave1') = 1
  and (select total from public.distribuciones where id = :'dist1') = 30.20,
  'un reenvío no duplica ni cambia el borrador');

select pg_temp.espera_error(format($$select public.guardar_distribucion(%L, %L, %L, null, false, null, %L, 99)$$,
  :'clave1', :'tienda', pg_temp.lineas(:'prod_a', '1'), :'dist1'), '40001', 'se rechaza un cambio sobre una copia vieja del borrador');

select pg_temp.espera_error(format($$select public.guardar_distribucion(%L, %L, %L, null, true, 25.00, %L)$$,
  :'clave1', :'tienda', pg_temp.lineas(:'prod_a', '3', :'prod_b', '2.5'), :'dist1'), 'SDV01',
  'si el total que vio el usuario no coincide, no se confirma');
select pg_temp.comprobar((select estado from public.distribuciones where id = :'dist1') = 'borrador',
  'tras el rechazo la distribución sigue como borrador');

select public.guardar_distribucion(:'clave1', :'tienda', pg_temp.lineas(:'prod_a', '3', :'prod_b', '2.5'), 'Primera visita', true, 30.20, :'dist1');
select pg_temp.comprobar((select estado = 'confirmada' and confirmado_por = :'operador' and confirmado_en is not null
  from public.distribuciones where id = :'dist1'), 'el operador confirma y queda quién y cuándo');
select pg_temp.comprobar((select en_poder from public.mercaderia_en_poder where tienda_id = :'tienda' and producto_id = :'prod_b') = 2.5,
  'al confirmar, la mercadería pasa a estar en poder de la tienda');
select pg_temp.comprobar(public.guardar_distribucion(:'clave1', :'tienda', pg_temp.lineas(:'prod_a', '3'), null, true) = :'dist1'
  and (select count(*) from public.movimientos_inventario where documento_id = :'dist1') = 2,
  'confirmar dos veces no duplica el kardex');

-- Confirmación directa (sin pasar por borrador).
select public.guardar_distribucion(gen_random_uuid(), :'tienda', pg_temp.lineas(:'prod_a', '1'), null, true, 7.29) as dist2 \gset
select pg_temp.comprobar((select en_poder from public.mercaderia_en_poder where tienda_id = :'tienda' and producto_id = :'prod_a') = 4,
  'las entregas se suman en la mercadería en poder de la tienda');

-- ===== Validaciones =====
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, '[]')$$, :'tienda'), '23514',
  'no se guarda una distribución sin productos');
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L)$$, :'tienda',
  pg_temp.lineas(:'prod_a', '0')), '23514', 'la cantidad debe ser mayor a cero');
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L)$$, :'tienda',
  pg_temp.lineas(:'prod_a', '-2')), '23514', 'no se aceptan cantidades negativas');
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L)$$, :'tienda',
  pg_temp.lineas(:'prod_a', '1', :'prod_a', '2')), '23505', 'un producto no se repite en la misma distribución');
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L)$$, :'tienda',
  pg_temp.lineas(:'prod_inactivo', '1')), '23514', 'no se entrega un producto inactivo');
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L)$$, :'tienda_inactiva',
  pg_temp.lineas(:'prod_a', '1')), '23514', 'no se entrega a una tienda inactiva');

-- ===== La app no escribe directamente =====
select pg_temp.espera_error(format($$insert into public.distribuciones (tienda_id, clave_operacion) values (%L, gen_random_uuid())$$, :'tienda'),
  '42501', 'la app no inserta distribuciones sin pasar por la función');
select pg_temp.espera_error(format($$update public.distribuciones set total = 1 where id = %L$$, :'dist1'), '42501',
  'la app no edita el total de una distribución');
select pg_temp.espera_error($$select costo_unitario from public.detalle_distribucion$$, '42501', 'el operador no ve el costo congelado');
select pg_temp.espera_error(format($$insert into public.movimientos_inventario (producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id)
  values (%L, %L, 'entrega', 5, 'distribucion', gen_random_uuid())$$, :'prod_a', :'tienda'), '42501', 'la app no escribe en el kardex');

-- ===== Precio congelado =====
select pg_temp.como(:'admin');
select public.cambiar_precio(:'prod_a', 9.99, 6.00, now(), 'Nuevo precio');
select pg_temp.comprobar((select precio_unitario from public.detalle_distribucion where distribucion_id = :'dist1' and producto_id = :'prod_a') = 7.29
  and (select total from public.distribuciones where id = :'dist1') = 30.20,
  'un cambio de precio no altera una distribución confirmada');
-- El costo congelado solo se lee desde funciones internas (liquidaciones, Capa 7).
reset role;
select pg_temp.comprobar((select costo_unitario from public.detalle_distribucion where distribucion_id = :'dist1' and producto_id = :'prod_a') = 5.00,
  'la línea guarda también el costo vigente al confirmar');
set role authenticated;

-- Un borrador viejo toma el precio nuevo al confirmar, y si el usuario vio otro total se avisa.
select pg_temp.como(:'operador');
select gen_random_uuid() as clave3 \gset
select public.guardar_distribucion(:'clave3', :'tienda', pg_temp.lineas(:'prod_a', '2')) as dist3 \gset
select pg_temp.comprobar((select total from public.distribuciones where id = :'dist3') = 19.98, 'el borrador usa el precio vigente');

-- ===== Descartar borrador =====
select public.descartar_borrador_distribucion(:'dist3');
select pg_temp.comprobar((select estado = 'anulada' and motivo_anulacion is not null from public.distribuciones where id = :'dist3'),
  'un borrador descartado no se borra: queda anulado');
select pg_temp.espera_error(format($$select public.descartar_borrador_distribucion(%L)$$, :'dist1'), '23514',
  'una distribución confirmada no se descarta como borrador');

-- ===== Anulación =====
select pg_temp.espera_error(format($$select public.anular_distribucion(%L, 'error')$$, :'dist1'), '42501', 'el operador no puede anular');
select pg_temp.como(:'admin');
select pg_temp.espera_error(format($$select public.anular_distribucion(%L, '  ')$$, :'dist1'), '23514', 'anular exige motivo');
select public.anular_distribucion(:'dist1', 'Se registró en la tienda equivocada');
select pg_temp.comprobar((select estado = 'anulada' and anulado_por = :'admin' and motivo_anulacion = 'Se registró en la tienda equivocada'
  from public.distribuciones where id = :'dist1'), 'la anulación guarda quién, cuándo y por qué');
select pg_temp.comprobar((select en_poder from public.mercaderia_en_poder where tienda_id = :'tienda' and producto_id = :'prod_a') = 1
  and (select en_poder from public.mercaderia_en_poder where tienda_id = :'tienda' and producto_id = :'prod_b') = 0,
  'la anulación revierte el kardex');
select pg_temp.comprobar((select count(*) from public.movimientos_inventario where documento_id = :'dist1') = 4,
  'la anulación agrega movimientos inversos y no borra los originales');
select pg_temp.espera_error(format($$select public.anular_distribucion(%L, 'otra vez')$$, :'dist1'), '23514', 'no se anula dos veces');
select pg_temp.espera_error(format($$update public.distribuciones set observacion = 'x' where id = %L$$, :'dist2'), '42501',
  'el administrador tampoco edita directamente una distribución');

-- ===== Historial =====
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos where tabla = 'distribuciones' and registro_id = :'dist1' and accion = 'confirmar'
  and usuario_id = :'operador'), 'la confirmación queda en el historial');
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos where tabla = 'distribuciones' and registro_id = :'dist1' and accion = 'anular'
  and motivo = 'Se registró en la tienda equivocada'), 'la anulación queda en el historial con su motivo');

-- ===== Usuario desactivado y anónimo =====
select pg_temp.como(:'inactivo');
select pg_temp.comprobar((select count(*) from public.distribuciones) = 0 and (select count(*) from public.mercaderia_en_poder) = 0,
  'un usuario desactivado no ve distribuciones ni mercadería');
select pg_temp.espera_error(format($$select public.guardar_distribucion(gen_random_uuid(), %L, %L)$$, :'tienda',
  pg_temp.lineas(:'prod_a', '1')), '42501', 'un usuario desactivado no registra distribuciones');
reset role;
set role anon;
select pg_temp.espera_error($$select 1 from public.distribuciones$$, '42501', 'sin sesión no se ven distribuciones');
reset role;

-- El kardex no se modifica ni desde el dueño de la base.
select pg_temp.espera_error($$update public.movimientos_inventario set cantidad = 100$$, '42501', 'el kardex es inmutable incluso para el dueño');
select pg_temp.espera_error(format($$update public.detalle_distribucion set cantidad = 100 where distribucion_id = %L$$, :'dist2'), '23514',
  'las líneas confirmadas no cambian ni desde el dueño de la base');
