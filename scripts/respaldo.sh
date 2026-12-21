#!/usr/bin/env bash
# Copia de seguridad cifrada de la base de datos (Capa 1, apartado 2.2).
#
# Uso: RESPALDO_DB_URL=... RESPALDO_CLAVE_PUBLICA=age1... scripts/respaldo.sh <carpeta-de-salida>
#
# - Exporta los datos (esquema public y las cuentas de auth), los comprime y los cifra con la
#   clave PÚBLICA de age antes de escribir nada en disco sin cifrar.
# - La estructura no se copia: sale de las migraciones del repositorio.
# - No muestra datos del negocio: solo imprime el nombre del archivo, el tamaño y la huella.
# - Nunca guardes el resultado en el repositorio del código.
set -euo pipefail

: "${RESPALDO_DB_URL:?Falta RESPALDO_DB_URL (cadena de conexión de la base de datos)}"
: "${RESPALDO_CLAVE_PUBLICA:?Falta RESPALDO_CLAVE_PUBLICA (clave pública de age)}"
SALIDA="${1:?Indica la carpeta de salida}"
mkdir -p "$SALIDA"

ARCHIVO="respaldo-$(date -u +%Y-%m-%dT%H%MZ).sql.gz.age"
DESTINO="$SALIDA/$ARCHIVO"

# --data-only: solo datos. Se incluyen auth.users y auth.identities para que las cuentas
# coincidan con la tabla usuarios al restaurar. Las contraseñas están guardadas por Supabase
# solo como hash y viajan cifradas dentro del archivo.
pg_dump "$RESPALDO_DB_URL" --data-only --no-owner --no-privileges \
  --table='public.*' --table=auth.users --table=auth.identities \
  | gzip -9 \
  | age --encrypt --recipient "$RESPALDO_CLAVE_PUBLICA" --output "$DESTINO"

BYTES=$(stat -c %s "$DESTINO")
HUELLA=$(sha256sum "$DESTINO" | cut -d' ' -f1)
echo "archivo=$ARCHIVO"
echo "bytes=$BYTES"
echo "sha256=$HUELLA"
