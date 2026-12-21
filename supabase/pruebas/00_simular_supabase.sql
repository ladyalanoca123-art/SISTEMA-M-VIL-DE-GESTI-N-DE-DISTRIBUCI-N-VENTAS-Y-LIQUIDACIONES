-- Solo para pruebas locales: simula lo mínimo de Supabase (roles y esquema auth).
-- No se ejecuta en Supabase.
create role anon nologin;
create role authenticated nologin;
create role supabase_auth_admin nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- Supabase concede por defecto todos los permisos de las tablas nuevas a anon y authenticated;
-- se simula para comprobar que la migración los quita.
alter default privileges in schema public grant all on tables to anon, authenticated;
