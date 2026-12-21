-- Pruebas de catálogos, precios, crédito, usuarios y auditoría (Capa 3).
-- Usa los usuarios creados en 10_usuarios.sql: a = administrador, b = operador,
-- c = operador desactivado.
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

grant execute on all functions in schema pg_temp to anon, authenticated;

\set admin '00000000-0000-0000-0000-00000000000a'
\set operador '00000000-0000-0000-0000-00000000000b'
\set inactivo '00000000-0000-0000-0000-00000000000c'

-- ===== Administrador: proveedores y productos =====
set role authenticated;
select pg_temp.como(:'admin');

insert into public.proveedores (nombre) values ('Proveedor de prueba');
select pg_temp.espera_error($$insert into public.proveedores (nombre) values ('  proveedor DE PRUEBA ')$$, '23505',
  'no se repite el nombre de un proveedor');

select public.crear_producto((select id from public.proveedores limit 1), 'P-001', 'Producto uno', 'PIEZA', 7.29, 5.10, 'X100', 'General') as producto_1 \gset
select pg_temp.comprobar(public.precio_vigente(:'producto_1') = 7.29, 'el producto nace con su precio vigente');
select pg_temp.espera_error(format($$select public.crear_producto(%L, ' p-001 ', 'Otro', 'CAJA', 1)$$,
  (select id from public.proveedores limit 1)), '23505', 'el código de producto es único (sin distinguir mayúsculas ni espacios)');
select pg_temp.espera_error(format($$select public.crear_producto(%L, 'P-002', 'Otro', 'CAJA', 1, null, 'x100')$$,
  (select id from public.proveedores limit 1)), '23505', 'el código de barras es único');
select pg_temp.espera_error(format($$select public.crear_producto(%L, 'P-003', 'Otro', 'CAJA', 0)$$,
  (select id from public.proveedores limit 1)), '23514', 'el precio debe ser mayor a cero');

-- ===== Precios con vigencia =====
select public.cambiar_precio(:'producto_1', 8.00, 5.50, now() + interval '10 days', 'Ajuste de lista');
select pg_temp.comprobar(public.precio_vigente(:'producto_1') = 7.29, 'un precio futuro no cambia el precio de hoy');
select pg_temp.comprobar(public.precio_vigente(:'producto_1', now() + interval '11 days') = 8.00, 'el precio nuevo rige desde su fecha');
select pg_temp.comprobar((select count(*) from public.precios_producto where producto_id = :'producto_1' and vigente_hasta is null) = 1,
  'solo hay un precio abierto por producto');
select pg_temp.espera_error(format($$select public.cambiar_precio(%L, 9, null, now() - interval '2 days')$$, :'producto_1'), '23514',
  'no se acepta un precio con vigencia en el pasado');
select pg_temp.espera_error(format($$select public.cambiar_precio(%L, 9, null, now() + interval '5 days')$$, :'producto_1'), '23514',
  'no se acepta un precio que empiece antes del último registrado');
select pg_temp.espera_error(format($$update public.precios_producto set precio_venta = 1 where producto_id = %L$$, :'producto_1'), '42501',
  'un precio registrado no se puede editar');
select pg_temp.comprobar((select count(*) from public.precios_con_costo(:'producto_1')) = 2, 'el administrador ve el historial de precios con costo');

-- ===== Tiendas y crédito =====
insert into public.tiendas (nombre, responsable, zona) values ('Doña Beti', 'Beatriz', 'Centro') returning id as tienda \gset
select pg_temp.comprobar((select not credito_autorizado from public.tiendas where id = :'tienda'), 'ningún cliente tiene crédito por defecto');
select pg_temp.espera_error(format($$update public.tiendas set credito_autorizado = true where id = %L$$, :'tienda'), '42501',
  'el crédito no se cambia con una edición directa');
select pg_temp.espera_error(format($$select public.cambiar_credito_tienda(%L, true, '  ')$$, :'tienda'), '23514',
  'autorizar crédito exige motivo');
select public.cambiar_credito_tienda(:'tienda', true, 'Cliente de confianza');
select pg_temp.comprobar((select credito_autorizado and credito_autorizado_por = :'admin' and credito_autorizado_en is not null
  from public.tiendas where id = :'tienda'), 'el crédito guarda quién y cuándo lo autorizó');
update public.tiendas set telefono = '70000000' where id = :'tienda';
select pg_temp.comprobar((select version from public.tiendas where id = :'tienda') = 3, 'cada cambio de tienda aumenta la versión');
select pg_temp.espera_error(format($$delete from public.tiendas where id = %L$$, :'tienda'), '42501', 'las tiendas no se borran');

-- ===== Usuarios =====
select pg_temp.espera_error(format($$select public.actualizar_usuario(%L, 'Admin', 'administrador', false, false, false, false)$$, :'admin'), '23514',
  'el administrador no puede desactivarse a sí mismo');
select public.actualizar_usuario(:'operador', 'Operador 2', 'operador', true, true, false, true, 'Ayuda con cobranzas');
select pg_temp.comprobar((select puede_vender_credito and not puede_registrar_pagos and puede_ver_deudas
  from public.usuarios where id = :'operador'), 'el administrador cambia los permisos individuales');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'nuevo@prueba.test');
set role authenticated;
select pg_temp.como(:'admin');
select pg_temp.comprobar((select count(*) from public.cuentas_sin_perfil() where correo = 'nuevo@prueba.test') = 1,
  'la cuenta nueva aparece como pendiente de alta');
select public.registrar_usuario('00000000-0000-0000-0000-0000000000e1', 'Nuevo', 'operador');
select pg_temp.comprobar((select count(*) from public.cuentas_sin_perfil()) = 0, 'después del alta ya no está pendiente');
select public.actualizar_usuario('00000000-0000-0000-0000-0000000000e1', 'Nuevo', 'operador', false, false, false, false, 'Ya no trabaja');
select pg_temp.comprobar((select desactivado_en is not null from public.usuarios where id = '00000000-0000-0000-0000-0000000000e1'),
  'desactivar guarda la fecha');

-- ===== Auditoría =====
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos
  where tabla = 'precios_producto' and accion = 'cambiar precio' and usuario_id = :'admin' and motivo = 'Ajuste de lista'),
  'el cambio de precio queda en el historial con usuario y motivo');
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos
  where tabla = 'tiendas' and accion = 'autorizar crédito' and motivo = 'Cliente de confianza'),
  'la autorización de crédito queda en el historial');
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos
  where tabla = 'usuarios' and accion = 'cambiar permisos' and registro_id = :'operador'),
  'el cambio de permisos queda en el historial');
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos
  where tabla = 'usuarios' and accion = 'desactivar usuario'),
  'la desactivación queda en el historial');
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos
  where tabla = 'productos' and accion = 'crear' and (datos_despues ->> 'codigo') = 'P-001'),
  'la creación de un producto queda en el historial');
select pg_temp.espera_error($$insert into public.historial_movimientos (tabla, accion) values ('x', 'falso')$$, '42501',
  'nadie escribe directamente en el historial');
select pg_temp.espera_error($$delete from public.historial_movimientos$$, '42501', 'el administrador no puede borrar el historial');

-- ===== Operador =====
select pg_temp.como(:'operador');
select pg_temp.comprobar((select count(*) from public.productos) = 1, 'el operador ve los productos');
select pg_temp.comprobar((select count(*) from public.tiendas) = 1, 'el operador ve las tiendas');
select pg_temp.comprobar(public.precio_vigente(:'producto_1') = 7.29, 'el operador ve el precio de venta');
select pg_temp.comprobar((select count(*) from public.precios_producto where producto_id = :'producto_1') = 2,
  'el operador ve el historial de precios de venta');
select pg_temp.espera_error($$select costo_empresa from public.precios_producto$$, '42501', 'el operador no ve costos');
select pg_temp.espera_error(format($$select * from public.precios_con_costo(%L)$$, :'producto_1'), '42501',
  'el operador no puede pedir el historial con costo');
select pg_temp.espera_error(format($$select public.cambiar_precio(%L, 10)$$, :'producto_1'), '42501', 'el operador no puede cambiar precios');
select pg_temp.espera_error($$insert into public.tiendas (nombre) values ('X')$$, '42501', 'el operador no crea tiendas');
do $$ begin
  update public.productos set nombre = 'Cambiado';
  if exists (select 1 from public.productos where nombre = 'Cambiado') then
    raise exception 'FALLA: el operador editó un producto';
  end if;
  raise notice 'ok: el operador no edita productos';
end $$;
reset role;
update public.usuarios set puede_vender_credito = false where id = :'operador';
set role authenticated;
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.cambiar_credito_tienda(%L, false, 'x')$$, :'tienda'), '42501',
  'el operador sin permiso de vender al crédito no autoriza ni retira crédito');
reset role;
update public.usuarios set puede_vender_credito = true where id = :'operador';
set role authenticated;
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.actualizar_usuario(%L, 'Yo', 'administrador', true, true, true, true)$$, :'operador'), '42501',
  'el operador no puede darse permisos');
select pg_temp.comprobar((select count(*) from public.historial_movimientos) = 0, 'el operador no ve el historial');

-- ===== Usuario desactivado =====
select pg_temp.como(:'inactivo');
select pg_temp.comprobar((select count(*) from public.productos) = 0 and (select count(*) from public.tiendas) = 0,
  'un usuario desactivado no ve ningún catálogo');

-- ===== Anónimo =====
reset role;
set role anon;
select pg_temp.espera_error($$select 1 from public.productos$$, '42501', 'sin sesión no se ve ningún catálogo');
reset role;

-- El historial no se puede modificar ni siquiera desde el dueño de la base.
select pg_temp.espera_error($$update public.historial_movimientos set accion = 'x'$$, '42501', 'el historial es inmutable incluso para el dueño');
