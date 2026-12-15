-- Capa 2. Usuarios con rol y permisos individuales.
-- Referencia: Capa 1, apartados 3.3 (tabla usuarios), 7.1 (permisos) y 7.5 (usuario desactivado).
-- Los usuarios se crean en Supabase Auth; esta tabla guarda su nombre, rol y permisos.

create table public.usuarios (
  id uuid primary key references auth.users (id) on delete restrict,
  nombre text not null check (length(btrim(nombre)) > 0),
  rol text not null default 'operador' check (rol in ('administrador', 'operador')),
  activo boolean not null default true,
  -- Permisos individuales del operador (RF-56). Empiezan desactivados (propuesta de 7.1, D-14).
  puede_vender_credito boolean not null default false,
  puede_registrar_pagos boolean not null default false,
  puede_ver_deudas boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  version integer not null default 1
);

comment on table public.usuarios is 'Usuarios de la app: rol (administrador u operador), estado y permisos individuales.';

-- Mantiene actualizado_en y version en cada cambio (control de versión de 3.2).
create function public.marcar_actualizacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.version := old.version + 1;
  return new;
end;
$$;

create trigger usuarios_marcar_actualizacion
before update on public.usuarios
for each row execute function public.marcar_actualizacion();

-- Funciones de apoyo para las políticas de seguridad.
-- SECURITY DEFINER es necesario aquí para leer usuarios sin volver a aplicar la misma
-- política (evita recursión). Solo devuelven un sí o no sobre el usuario que llama,
-- tienen search_path vacío y solo las puede ejecutar un usuario autenticado.
create function public.usuario_activo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios u
    where u.id = (select auth.uid()) and u.activo
  );
$$;

create function public.es_administrador()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios u
    where u.id = (select auth.uid()) and u.activo and u.rol = 'administrador'
  );
$$;

revoke execute on function public.usuario_activo() from public, anon;
revoke execute on function public.es_administrador() from public, anon;
grant execute on function public.usuario_activo() to authenticated;
grant execute on function public.es_administrador() to authenticated;
revoke execute on function public.marcar_actualizacion() from public, anon, authenticated;

-- Permisos: la app solo puede leer. Crear usuarios, cambiar roles, permisos o
-- desactivar se hará con funciones del administrador en la Capa 3.
alter table public.usuarios enable row level security;
revoke all on table public.usuarios from anon, authenticated;
grant select on table public.usuarios to authenticated;

-- Cada usuario ve su propia fila (así la app sabe si fue desactivado);
-- el administrador activo ve todas.
create policy usuarios_ver_propio_o_administrador
on public.usuarios
for select
to authenticated
using (id = (select auth.uid()) or (select public.es_administrador()));
