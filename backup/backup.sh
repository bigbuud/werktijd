#!/usr/bin/env bash
# Dagelijkse back-up van de volledige Werktijd-database: dump -> gzip -> versleuteld -> OneDrive.
# Bevat uren, accounts en 2FA van iedereen, dus enkel versleuteld wegschrijven.
# Gebruik: backup.sh [pad/naar/backup.env]   (standaard: backup.env naast dit script)
set -euo pipefail
umask 077

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${1:-$DIR/backup.env}"
[ -f "$ENV_FILE" ] || { echo "Config ontbreekt: $ENV_FILE (kopieer backup.env.example)" >&2; exit 1; }
# shellcheck disable=SC1090
. "$ENV_FILE"

DB_CONTAINER="${DB_CONTAINER:-werktijd-db}"
DB_USER="${DB_USER:-werktijd}"
DB_NAME="${DB_NAME:-werktijd}"
LOCAL_DIR="${LOCAL_DIR:-$DIR/dumps}"
KEEP_LOCAL_DAYS="${KEEP_LOCAL_DAYS:-14}"
KEEP_REMOTE_DAYS="${KEEP_REMOTE_DAYS:-30}"
RCLONE="${RCLONE:-rclone}"
# Pad van LOCAL_DIR zoals rclone het ziet (bij een rclone-container: de map waaraan LOCAL_DIR gekoppeld is).
RCLONE_LOCAL_DIR="${RCLONE_LOCAL_DIR:-$LOCAL_DIR}"
: "${PASSPHRASE_FILE:?Zet PASSPHRASE_FILE in backup.env}"
REMOTE="${REMOTE:-}"   # leeg = niet uploaden (je laat de rclone-GUI de map synchroniseren)
[ -s "$PASSPHRASE_FILE" ] || { echo "Wachtwoordbestand leeg of niet gevonden: $PASSPHRASE_FILE" >&2; exit 1; }

mkdir -p "$LOCAL_DIR"
STAMP="$(date +%F)"
OUT="$LOCAL_DIR/werktijd-$STAMP.sql.gz.enc"
TMP="$OUT.partial"
trap 'rm -f "$TMP"' EXIT

enc() { openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt "$@" -pass "file:$PASSPHRASE_FILE"; }

echo "[$(date +%T)] Dump van $DB_NAME uit $DB_CONTAINER..."
docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" --clean --if-exists --no-owner \
  | gzip -9 | enc -e -out "$TMP"

# Controleer dat het bestand echt terug te lezen is, voor we het uploaden.
SIZE=$(wc -c < "$TMP")
[ "$SIZE" -gt 200 ] || { echo "Back-up verdacht klein ($SIZE bytes)" >&2; exit 1; }
enc -d -in "$TMP" | gunzip -t
enc -d -in "$TMP" | gunzip | grep -q "PostgreSQL database dump" || { echo "Dump lijkt geen pg_dump" >&2; exit 1; }
mv "$TMP" "$OUT"
echo "[$(date +%T)] Back-up gecontroleerd: $OUT ($SIZE bytes)"

if [ -n "$REMOTE" ]; then
  $RCLONE copyto "$RCLONE_LOCAL_DIR/$(basename "$OUT")" "$REMOTE/$(basename "$OUT")"
  echo "[$(date +%T)] Geupload naar $REMOTE"
  $RCLONE delete "$REMOTE" --min-age "${KEEP_REMOTE_DAYS}d" --include 'werktijd-*.sql.gz.enc'
else
  echo "[$(date +%T)] REMOTE leeg: niet geupload, enkel lokaal bewaard in $LOCAL_DIR"
fi

# Oude lokale kopieen opruimen.
find "$LOCAL_DIR" -name 'werktijd-*.sql.gz.enc' -mtime +"$KEEP_LOCAL_DAYS" -delete
echo "[$(date +%T)] Klaar."
