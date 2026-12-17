#!/usr/bin/env bash
# Ejecuta las migraciones y las pruebas SQL en un PostgreSQL temporal local.
# Requiere PostgreSQL 15 o superior instalado (initdb, pg_ctl y psql).
set -euo pipefail

BIN_DIR="${PG_BIN_DIR:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN_DIR/initdb" ] || { echo "No se encontró PostgreSQL (define PG_BIN_DIR)"; exit 1; }

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
DATOS="$(mktemp -d)"
PUERTO="${PG_PUERTO:-54329}"
trap '"$BIN_DIR/pg_ctl" -D "$DATOS" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DATOS"' EXIT

if [ "$(id -u)" = "0" ]; then
  chown -R postgres "$DATOS"
  COMO=(runuser -u postgres --)
else
  COMO=()
fi

"${COMO[@]}" "$BIN_DIR/initdb" -D "$DATOS" -U postgres --auth=trust >/dev/null
"${COMO[@]}" "$BIN_DIR/pg_ctl" -D "$DATOS" -o "-p $PUERTO -k /tmp -c listen_addresses=''" -w start >/dev/null

PSQL=("$BIN_DIR/psql" -h /tmp -p "$PUERTO" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$RAIZ/supabase/pruebas/00_simular_supabase.sql"
for f in "$RAIZ"/supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
for f in "$RAIZ"/supabase/pruebas/[1-9]*.sql; do
  echo "== $(basename "$f")"
  "${PSQL[@]}" -f "$f" 2>&1 | sed -n -e 's/.*NOTICE:  //p' -e 's/.*ERROR:  /ERROR: /p'
  [ "${PIPESTATUS[0]}" = "0" ] || exit 1
done
echo "Pruebas SQL: todas correctas"
