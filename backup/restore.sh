#!/usr/bin/env bash
# Zet een versleutelde back-up terug in de Werktijd-database.
# Gebruik: restore.sh <werktijd-JJJJ-MM-DD.sql.gz.enc> [pad/naar/backup.env]
# Zet eerst de containers (db + werktijd) opnieuw op, met dezelfde APP_SECRET als vroeger.
set -euo pipefail
umask 077

FILE="${1:?Gebruik: restore.sh <back-upbestand> [backup.env]}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${2:-$DIR/backup.env}"
[ -f "$FILE" ] || { echo "Bestand niet gevonden: $FILE" >&2; exit 1; }
# shellcheck disable=SC1090
. "$ENV_FILE"
DB_CONTAINER="${DB_CONTAINER:-werktijd-db}"
DB_USER="${DB_USER:-werktijd}"
DB_NAME="${DB_NAME:-werktijd}"
: "${PASSPHRASE_FILE:?Zet PASSPHRASE_FILE in backup.env}"

echo "Dit overschrijft de data in '$DB_NAME' (container $DB_CONTAINER) met $FILE."
read -r -p "Typ JA om door te gaan: " ok
[ "$ok" = "JA" ] || { echo "Afgebroken."; exit 1; }

openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in "$FILE" -pass "file:$PASSPHRASE_FILE" \
  | gunzip \
  | docker exec -i "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -q
echo "Terugzetten klaar. Herstart de werktijd-container en test een login."
