#!/usr/bin/env bash
# Prueba de punta a punta del respaldo (Capa 9): llena una base con las pruebas SQL, hace el
# respaldo cifrado, lo restaura en otra base y comprueba que los saldos son idénticos.
# Requiere PostgreSQL 15 o superior y age (https://github.com/FiloSottile/age).
set -euo pipefail

BIN_DIR="${PG_BIN_DIR:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN_DIR/initdb" ] || { echo "No se encontró PostgreSQL (define PG_BIN_DIR)"; exit 1; }
command -v age >/dev/null || { echo "No se encontró age"; exit 1; }
export PATH="$BIN_DIR:$PATH"

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
DATOS="$(mktemp -d)"
TRABAJO="$(mktemp -d)"
PUERTO="${PG_PUERTO:-54339}"
trap 'pg_ctl -D "$DATOS" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DATOS" "$TRABAJO"' EXIT

if [ "$(id -u)" = "0" ]; then
  chown -R postgres "$DATOS" "$TRABAJO"
  COMO=(runuser -u postgres --)
else
  COMO=()
fi
"${COMO[@]}" initdb -D "$DATOS" -U postgres --auth=trust >/dev/null
"${COMO[@]}" pg_ctl -D "$DATOS" -o "-p $PUERTO -k /tmp -c listen_addresses=''" -w start >/dev/null

url() { echo "postgresql://postgres@/$1?host=/tmp&port=$PUERTO"; }
PSQL=(psql -v ON_ERROR_STOP=1 -q)
psql "$(url postgres)" -q -c 'create database origen' -c 'create database copia'
for base in origen copia; do
  psql -q "$(url $base)" -f "$RAIZ/supabase/pruebas/00_simular_supabase.sql" >/dev/null 2>&1
  for f in "$RAIZ"/supabase/migrations/*.sql; do "${PSQL[@]}" "$(url $base)" -f "$f"; done
done
# Los roles son del clúster: la segunda base ya los tiene, por eso se ignora ese error arriba.

# Datos de prueba: los mismos de las pruebas SQL.
for f in "$RAIZ"/supabase/pruebas/[1-9]*.sql; do "${PSQL[@]}" "$(url origen)" -f "$f" >/dev/null 2>&1; done

age-keygen -o "$TRABAJO/clave.txt" 2>/dev/null
PUBLICA=$(age-keygen -y "$TRABAJO/clave.txt")
RESPALDO_DB_URL="$(url origen)" RESPALDO_CLAVE_PUBLICA="$PUBLICA" "$RAIZ/scripts/respaldo.sh" "$TRABAJO/salida" >"$TRABAJO/info.txt"
ARCHIVO="$TRABAJO/salida/$(sed -n 's/^archivo=//p' "$TRABAJO/info.txt")"

if gunzip -c "$ARCHIVO" >/dev/null 2>&1 || grep -aq 'COPY public' "$ARCHIVO"; then
  echo "FALLA: el respaldo no está cifrado"; exit 1
fi
echo "ok: el respaldo está cifrado"

CONFIRMO_BORRAR_DESTINO=si "$RAIZ/scripts/restaurar-respaldo.sh" "$ARCHIVO" "$TRABAJO/clave.txt" "$(url copia)"
A=$(psql "$(url origen)" -At -f "$RAIZ/scripts/huella-saldos.sql")
B=$(psql "$(url copia)" -At -f "$RAIZ/scripts/huella-saldos.sql")
[ -n "$A" ] && [ "$A" = "$B" ] || { echo "FALLA: los saldos restaurados no coinciden ($A / $B)"; exit 1; }
echo "ok: el respaldo restaurado reproduce los saldos exactos"
# La huella debe notar cualquier cambio de saldo: se altera un pago en la copia.
psql "$(url copia)" -q -c "set session_replication_role = replica; update public.aplicacion_cobro set monto_aplicado = monto_aplicado + 1 where id = (select id from public.aplicacion_cobro where anulado_en is null order by creado_en limit 1)"
C=$(psql "$(url copia)" -At -f "$RAIZ/scripts/huella-saldos.sql")
[ "$C" != "$A" ] || { echo "FALLA: la huella no detecta un saldo distinto"; exit 1; }
echo "ok: la comprobación detecta un saldo distinto"
VENTAS=$(psql "$(url copia)" -At -c 'select count(*) from public.ventas')
[ "$VENTAS" -gt 0 ] || { echo "FALLA: la copia no tiene ventas"; exit 1; }
echo "ok: la copia restaurada tiene $VENTAS ventas"
echo "Prueba de respaldo: correcta"
