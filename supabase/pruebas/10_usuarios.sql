-- Pruebas de la tabla usuarios y sus políticas (Capa 2).
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@prueba.test'),
  ('00000000-0000-0000-0000-00000000000b', 'operador@prueba.test'),
  ('00000000-0000-0000-0000-00000000000c', 'inactivo@prueba.test'),
  ('00000000-0000-0000-0000-00000000000d', 'admin.inactivo@prueba.test');
insert into public.usuarios (id, nombre, rol, activo) values
  ('00000000-0000-0000-0000-00000000000a', 'Admin', 'administrador', true),
  ('00000000-0000-0000-0000-00000000000b', 'Operador', 'operador', true),
  ('00000000-0000-0000-0000-00000000000c', 'Inactivo', 'operador', false),
  ('00000000-0000-0000-0000-00000000000d', 'Admin inactivo', 'administrador', false);

create function pg_temp.comprobar(condicion boolean, nombre text) returns void language plpgsql as $$
begin
  if not condicion then raise exception 'FALLA: %', nombre; end if;
  raise notice 'ok: %', nombre;
end $$;
grant execute on function pg_temp.comprobar(boolean, text) to anon, authenticated;

-- Permisos de operador: empiezan desactivados.
select pg_temp.comprobar(not (puede_vender_credito or puede_registrar_pagos or puede_ver_deudas),
  'los permisos individuales empiezan desactivados')
from public.usuarios where id = '00000000-0000-0000-0000-00000000000b';

-- Anónimo: no ve nada.
set role anon;
do $$ begin
  perform 1 from public.usuarios;
  raise exception 'FALLA: anon pudo leer usuarios';
exception when insufficient_privilege then raise notice 'ok: anon no puede leer usuarios';
end $$;
reset role;

-- Operador: solo su fila.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select pg_temp.comprobar((select count(*) from public.usuarios) = 1, 'el operador solo ve su propia fila');
select pg_temp.comprobar(not public.es_administrador(), 'el operador no es administrador');
do $$ begin
  update public.usuarios set rol = 'administrador' where id = '00000000-0000-0000-0000-00000000000b';
  raise exception 'FALLA: el operador pudo cambiar su rol';
exception when insufficient_privilege then raise notice 'ok: el operador no puede cambiar su rol';
end $$;
do $$ begin
  insert into public.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000000e', 'X');
  raise exception 'FALLA: el operador pudo crear usuarios';
exception when insufficient_privilege then raise notice 'ok: el operador no puede crear usuarios';
end $$;
do $$ begin
  delete from public.usuarios;
  raise exception 'FALLA: el operador pudo borrar usuarios';
exception when insufficient_privilege then raise notice 'ok: el operador no puede borrar usuarios';
end $$;

-- Administrador activo: ve a todos, pero tampoco escribe directamente.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
select pg_temp.comprobar((select count(*) from public.usuarios) = 4, 'el administrador ve a todos los usuarios');
select pg_temp.comprobar(public.es_administrador(), 'es_administrador reconoce al administrador');
do $$ begin
  update public.usuarios set activo = false where id = '00000000-0000-0000-0000-00000000000b';
  raise exception 'FALLA: se pudo escribir directamente en usuarios';
exception when insufficient_privilege then raise notice 'ok: nadie escribe directamente desde la app';
end $$;

-- Usuario desactivado: ve su fila (para que la app sepa que está inactivo) y nada más.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', false);
select pg_temp.comprobar((select count(*) from public.usuarios) = 1, 'el usuario desactivado solo ve su fila');
select pg_temp.comprobar(not public.usuario_activo(), 'usuario_activo es falso para un desactivado');

-- Administrador desactivado: pierde los privilegios de administrador.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', false);
select pg_temp.comprobar(not public.es_administrador(), 'un administrador desactivado deja de serlo');
select pg_temp.comprobar((select count(*) from public.usuarios) = 1, 'un administrador desactivado solo ve su fila');
reset role;

-- Control de versión al actualizar (como propietario, que es quien lo hará en la Capa 3).
update public.usuarios set nombre = 'Operador 2' where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.comprobar(version = 2, 'cada cambio aumenta la versión')
from public.usuarios where id = '00000000-0000-0000-0000-00000000000b';

-- Valores no permitidos.
do $$ begin
  insert into public.usuarios (id, nombre, rol) values ('00000000-0000-0000-0000-00000000000e', 'X', 'jefe');
  raise exception 'FALLA: se aceptó un rol inválido';
exception when check_violation then raise notice 'ok: rol inválido rechazado';
end $$;
do $$ begin
  insert into public.usuarios (id, nombre) values ('00000000-0000-0000-0000-0000000000ff', 'Sin cuenta');
  raise exception 'FALLA: se aceptó un usuario sin cuenta de acceso';
exception when foreign_key_violation then raise notice 'ok: todo usuario necesita una cuenta en Supabase Auth';
end $$;
