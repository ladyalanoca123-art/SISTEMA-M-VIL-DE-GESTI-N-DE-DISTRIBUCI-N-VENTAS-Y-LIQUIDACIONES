#!/usr/bin/env bash
# Restaura un respaldo cifrado en una base que ya tiene las migraciones aplicadas
# (por ejemplo, el proyecto de pruebas de Supabase después de `supabase db push`).
# BORRA todos los datos de la base de destino antes de cargar la copia.
#
# Uso: CONFIRMO_BORRAR_DESTINO=si scripts/restaurar-respaldo.sh <archivo.sql.gz.age> <archivo-clave-privada> <cadena-de-conexión-destino>
#
# La clave privada la tiene solo el administrador. Nunca restaures sobre producción sin revisar antes.
set -euo pipefail

ARCHIVO="${1:?Indica el archivo de respaldo}"
CLAVE="${2:?Indica el archivo con la clave privada de age}"
DESTINO="${3:?Indica la cadena de conexión de la base de destino}"
[ "${CONFIRMO_BORRAR_DESTINO:-}" = "si" ] || { echo "Se borrarán los datos de la base de destino. Define CONFIRMO_BORRAR_DESTINO=si para continuar."; exit 1; }

# session_replication_role = replica: se cargan los datos tal cual, sin volver a ejecutar
# los disparadores (auditoría, bloqueos de anulación). Los datos ya pasaron esas reglas al registrarse.
{
  echo "set session_replication_role = replica;"
  # Vaciar el destino (datos iniciales de las migraciones o de pruebas anteriores).
  cat <<'SQL'
do $$
declare v_tablas text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ') into v_tablas
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p') and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'identities')));
  execute 'truncate ' || v_tablas || ' restart identity cascade';
end $$;
SQL
  age --decrypt --identity "$CLAVE" "$ARCHIVO" | gunzip
} | psql "$DESTINO" -v ON_ERROR_STOP=1 -q --single-transaction >/dev/null
echo "Respaldo restaurado."
