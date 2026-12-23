-- Pruebas de la Capa 9: historial, registro de accesos, respaldo y revisión de seguridad.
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

create function pg_temp.evento(usuario text, metodo text) returns jsonb language sql as $$
  select jsonb_build_object('user_id', usuario, 'authentication_method', metodo,
    'claims', jsonb_build_object('sub', usuario, 'role', 'authenticated', 'aud', 'authenticated'))
$$;

grant execute on all functions in schema pg_temp to anon, authenticated, supabase_auth_admin;

\set admin '00000000-0000-0000-0000-00000000000a'
\set operador '00000000-0000-0000-0000-00000000000b'

-- ===== Revisión general de seguridad =====
select pg_temp.comprobar(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 'todas las tablas tienen seguridad por filas (RLS)');
select pg_temp.comprobar(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and has_table_privilege('anon', c.oid, 'select, insert, update, delete')
), 'sin sesión (anon) no se puede leer ni escribir ninguna tabla');
select pg_temp.comprobar(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
), 'sin sesión (anon) no se puede ejecutar ninguna función');
select pg_temp.comprobar(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and not coalesce((select o.option_value = 'true' from pg_options_to_table(c.reloptions) o where o.option_name = 'security_invoker'), false)
), 'todas las vistas respetan los permisos de quien consulta');
select pg_temp.comprobar(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=""')
), 'toda función con privilegios fija un search_path vacío');
select pg_temp.comprobar(
  not has_table_privilege('authenticated', 'public.historial_movimientos', 'insert')
  and not has_table_privilege('authenticated', 'public.historial_movimientos', 'update')
  and not has_table_privilege('authenticated', 'public.historial_movimientos', 'delete'),
  'la app no tiene permiso para escribir en el historial');

-- ===== Registro de accesos (gancho de Supabase Auth) =====
select count(*) as accesos_antes from public.historial_movimientos where tabla = 'accesos' \gset
set role supabase_auth_admin;
select pg_temp.comprobar(public.registrar_acceso(pg_temp.evento(:'operador', 'password')) = pg_temp.evento(:'operador', 'password'),
  'el gancho devuelve el token sin cambios');
select public.registrar_acceso(pg_temp.evento(:'operador', 'token_refresh'));
select public.registrar_acceso(pg_temp.evento(:'admin', 'recovery'));
select pg_temp.espera_error($$update public.historial_movimientos set accion = 'x'$$, '42501', 'el gancho no puede editar el historial');
select pg_temp.espera_error($$delete from public.historial_movimientos$$, '42501', 'el gancho no puede borrar el historial');
select pg_temp.espera_error(format($$insert into public.historial_movimientos (usuario_id, tabla, registro_id, accion) values (%L, 'ventas', %L, 'anular')$$,
  :'operador', :'operador'), '42501', 'el gancho solo puede agregar registros de acceso');
reset role;

select pg_temp.comprobar((select count(*) from public.historial_movimientos where tabla = 'accesos') = :accesos_antes + 2,
  'una renovación de sesión no se registra como inicio de sesión');
select pg_temp.comprobar(exists (
  select 1 from public.historial_movimientos
  where tabla = 'accesos' and usuario_id = :'operador' and accion = 'iniciar sesión' and datos_despues = '{"metodo": "password"}'
    and datos_antes is null and motivo is null
), 'un inicio de sesión queda con usuario, fecha, acción y método, sin token ni credenciales');
select pg_temp.comprobar(exists (
  select 1 from public.historial_movimientos
  where tabla = 'accesos' and usuario_id = :'admin' and accion = 'acceso por recuperación de contraseña'
), 'una entrada por recuperación queda como acceso por recuperación, no como inicio con contraseña');

set role authenticated;
select pg_temp.como(:'admin');
select pg_temp.espera_error(format($$select public.registrar_acceso(%L)$$, pg_temp.evento(:'admin', 'password')), '42501',
  'la app no puede ejecutar el gancho');
select pg_temp.espera_error(format($$insert into public.historial_movimientos (usuario_id, tabla, registro_id, accion) values (%L, 'accesos', %L, 'iniciar sesión')$$,
  :'admin', :'admin'), '42501', 'la app no puede escribir inicios de sesión en el historial');
reset role;

-- Estado del gancho: Supabase Auth anota el último inicio; el historial debe tener uno igual o posterior.
update auth.users set last_sign_in_at = now() - interval '1 minute' where id = :'operador';
set role authenticated;
select pg_temp.como(:'admin');
select pg_temp.comprobar((select ultimo_registrado >= ultimo_inicio_auth from public.estado_registro_accesos()),
  'el administrador ve que el registro de accesos está activo');
select pg_temp.como(:'operador');
select pg_temp.espera_error($$select * from public.estado_registro_accesos()$$, '42501', 'el operador no ve el estado del registro de accesos');

-- ===== Consulta del historial (RF-38) =====
select pg_temp.como(:'admin');
select pg_temp.comprobar((select count(*) from public.consultar_historial(now() - interval '1 day', now() + interval '1 day', p_limite => 10)) = 10,
  'el historial se consulta por páginas');
select pg_temp.comprobar((select bool_and(usuario_id = :'operador') and count(*) > 0
  from public.consultar_historial(now() - interval '1 day', now() + interval '1 day', :'operador', p_limite => 200)),
  'filtro por usuario');
select pg_temp.comprobar((select bool_and(tabla = 'accesos') and count(*) >= 2
  from public.consultar_historial(now() - interval '1 day', now() + interval '1 day', p_tablas => array['accesos'])),
  'filtro por tipo de operación');
select id as tienda from public.tiendas order by nombre limit 1 \gset
select pg_temp.comprobar((select bool_and(coalesce(datos_despues, datos_antes) ->> 'tienda_id' = :'tienda' or registro_id = :'tienda') and count(*) > 0
  from public.consultar_historial(now() - interval '1 day', now() + interval '1 day', p_tienda_id => :'tienda', p_limite => 200)),
  'filtro por tienda');
select max(id) as ultimo from public.historial_movimientos \gset
select pg_temp.comprobar((select max(id) < :ultimo - 4
  from public.consultar_historial(now() - interval '1 day', now() + interval '1 day', p_antes_de => :ultimo - 4)),
  'la página siguiente empieza antes del último registro visto');
select pg_temp.comprobar((select count(*) from public.consultar_historial(now() + interval '1 day', now() + interval '2 days')) = 0,
  'filtro por fecha');
select pg_temp.como(:'operador');
select pg_temp.espera_error($$select * from public.consultar_historial(now() - interval '1 day', now())$$, '42501', 'el operador no consulta el historial');
select pg_temp.comprobar((select count(*) from public.historial_movimientos) = 0, 'el operador no lee el historial directamente');

-- ===== Exportación manual y registro de respaldos =====
select pg_temp.espera_error($$select public.exportar_datos()$$, '42501', 'el operador no puede exportar los datos');
select pg_temp.comprobar((select count(*) from public.registro_respaldos) = 0, 'el operador no ve los respaldos');
select pg_temp.espera_error($$insert into public.registro_respaldos (tipo) values ('nocturno')$$, '42501', 'la app no puede anotar respaldos');
select pg_temp.como(:'admin');
select public.exportar_datos() as copia \gset
select pg_temp.comprobar(
  (:'copia'::jsonb -> 'tablas') ?& array['ventas', 'cobros', 'detalle_venta', 'historial_movimientos', 'usuarios', 'precios_producto']
  and jsonb_array_length(:'copia'::jsonb -> 'tablas' -> 'ventas') = (select count(*) from public.ventas),
  'la exportación incluye todas las tablas completas');
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos where tabla = 'respaldo' and accion = 'exportar datos' and usuario_id = :'admin'),
  'la exportación queda en el historial');
reset role;
insert into public.registro_respaldos (tipo, archivo, bytes, sha256) values ('nocturno', 'diarias/prueba.sql.gz.age', 123, 'abc');
set role authenticated;
select pg_temp.como(:'admin');
select pg_temp.comprobar((select count(*) from public.registro_respaldos) = 1, 'el administrador ve el último respaldo nocturno');
reset role;

-- ===== Crédito por confianza: quien puede vender al crédito autoriza el crédito de una tienda =====
insert into public.tiendas (nombre, modalidad) values ('Tienda de confianza', 'consignacion') returning id as t_conf \gset
update public.usuarios set puede_vender_credito = false where id = :'operador';
set role authenticated;
select pg_temp.como(:'operador');
select pg_temp.espera_error(format($$select public.cambiar_credito_tienda(%L, true, 'Compra seguido')$$, :'t_conf'), '42501',
  'sin el permiso de vender al crédito no se autoriza crédito');
reset role;
update public.usuarios set puede_vender_credito = true where id = :'operador';
set role authenticated;
select pg_temp.como(:'operador');
select public.cambiar_credito_tienda(:'t_conf', true, 'Compra seguido');
select pg_temp.comprobar((select credito_autorizado and credito_autorizado_por = :'operador' from public.tiendas where id = :'t_conf'),
  'con el permiso de vender al crédito se autoriza el crédito de una tienda');
reset role;
select pg_temp.comprobar(exists (select 1 from public.historial_movimientos where tabla = 'tiendas' and registro_id = :'t_conf'
  and accion = 'autorizar crédito' and usuario_id = :'operador' and motivo = 'Compra seguido'), 'la autorización queda en el historial con su motivo');
update public.usuarios set puede_vender_credito = false where id = :'operador';

-- ===== Forma de pago "paga solo lo que vende" opcional (D-01) =====
set role authenticated;
select pg_temp.como(:'operador');
select pg_temp.espera_error($$insert into public.configuracion (clave, valor) values ('consignacion', '{"activa": true}')$$, '42501',
  'el operador no activa la consignación');
select pg_temp.como(:'admin');
insert into public.configuracion (clave, valor) values ('consignacion', '{"activa": true}')
on conflict (clave) do update set clave = excluded.clave, valor = excluded.valor;
insert into public.configuracion (clave, valor) values ('consignacion', '{"activa": false}')
on conflict (clave) do update set clave = excluded.clave, valor = excluded.valor;
select pg_temp.comprobar((select valor from public.configuracion where clave = 'consignacion') = '{"activa": false}'::jsonb,
  'el administrador activa y desactiva la consignación');
reset role;

-- ===== Devoluciones opcionales (D-08) =====
select id as t_dev from public.tiendas where modalidad = 'consignacion' and exists (
  select 1 from public.mercaderia_en_poder m where m.tienda_id = tiendas.id and m.en_poder >= 1) limit 1 \gset
select producto_id as p_dev from public.mercaderia_en_poder where tienda_id = :'t_dev' and en_poder >= 1 limit 1 \gset
select id as mot from public.motivos_devolucion where activo limit 1 \gset
set role authenticated;
select pg_temp.como(:'operador');
select pg_temp.espera_error($$select public.activar_devoluciones(false)$$, '42501', 'el operador no activa ni desactiva devoluciones');
select pg_temp.como(:'admin');
select public.activar_devoluciones(false);
select pg_temp.comprobar(not public.devoluciones_activas(), 'el administrador desactiva las devoluciones');
select pg_temp.espera_error(format($$select public.registrar_devolucion(gen_random_uuid(), %L, %L)$$, :'t_dev',
  jsonb_build_array(jsonb_build_object('producto_id', :'p_dev', 'cantidad', 1, 'motivo_id', :'mot'))), '23514',
  'con las devoluciones desactivadas no se registra ninguna');
select public.activar_devoluciones(true);
select pg_temp.comprobar(public.devoluciones_activas() and (select valor ? 'devoluciones' from public.configuracion where clave = 'funciones'),
  'se vuelven a activar');
reset role;
