#!/bin/bash
# =============================================================================
# werktijd - back-up van Postgres naar OneDrive (via rclone in Docker)
#
# Wat het doet:
#   1. Preflight: bestaat de container, werkt de rclone-verbinding? (nog niets gestopt)
#   2. pg_dump (online, app blijft draaien) -> lokaal + gecontroleerd + naar OneDrive
#   3. Oude dumps opruimen (lokaal en op OneDrive)
#   4. Optioneel: container kort stoppen en ruwe data-map spiegelen naar OneDrive
#      (container wordt ALTIJD weer gestart, ook bij een fout)
#
# Plaats: waar je wilt op de NAS (chmod +x backup.sh); draait als root via Taakplanner
# Draaien als root (Synology Taakplanner -> Aangepast script, gebruiker: root)
# =============================================================================
set -uo pipefail

# ----------------------------- INSTELLINGEN ----------------------------------
BASE=/volume1/docker/werktijd
DATA_DIR="$BASE/postgres"
DUMP_DIR="$BASE/backups"
LOG="$BASE/backup.log"
RCLONE_CONF=/volume1/docker/rclone/config

REMOTE="onedrive"                                  # naam van de remote in rclone.conf
REMOTE_RAW="$REMOTE:Synology_Backups/werktijd_postgres"
REMOTE_DUMPS="$REMOTE:Synology_Backups/werktijd_dumps"

KEEP_LOCAL_DAYS=14        # lokale dumps bewaren
KEEP_REMOTE_DAYS=60       # dumps op OneDrive bewaren
RAW_COPY="${RAW_COPY:-0}"  # 0 = alleen dumps (geen downtime, aanbevolen), 1 = ook ruwe data-map spiegelen (database ~1 min uit)
APP_CONTAINER="${APP_CONTAINER:-werktijd}"   # wordt herstart na een database-stop (RAW_COPY=1)

# Naam uit docker-compose.yml (container_name). Leeg laten = automatisch zoeken.
# (zie: docker ps -a --format '{{.Names}}')
CONTAINER="${CONTAINER:-werktijd-db}"
# -----------------------------------------------------------------------------

mkdir -p "$DUMP_DIR"

# Log roteren boven 1 MB, en alles naar scherm + logbestand
[ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 1048576 ] && mv -f "$LOG" "$LOG.old"
exec > >(tee -a "$LOG") 2>&1

ts() { date '+%Y-%m-%d %H:%M:%S'; }
log() { echo "[$(ts)] $*"; }

# Nooit twee back-ups tegelijk
exec 9>"$BASE/.backup.lock"
if ! flock -n 9; then log "FOUT: er draait al een back-up, stop."; exit 1; fi

FAIL=0
STOPPED=0

rc() {   # rclone in Docker; config schrijfbaar (token-refresh), dumps read-only
  docker run --rm \
    -v "$RCLONE_CONF":/config/rclone \
    -v "$DUMP_DIR":/dumps:ro \
    -v "$DATA_DIR":/source:ro \
    rclone/rclone:latest "$@"
}

cleanup() {
  if [ "$STOPPED" = "1" ]; then
    log "Container $CONTAINER weer starten..."
    docker start "$CONTAINER" >/dev/null
    for i in $(seq 1 30); do
      if docker exec "$CONTAINER" sh -c 'pg_isready -U "$POSTGRES_USER"' >/dev/null 2>&1; then
        log "Postgres is weer bereikbaar."; STOPPED=0
        if docker inspect "$APP_CONTAINER" >/dev/null 2>&1; then
          log "App-container $APP_CONTAINER herstarten (verbinding met de database vernieuwen)..."
          docker restart "$APP_CONTAINER" >/dev/null || { log "WAARSCHUWING: herstart van $APP_CONTAINER mislukt."; FAIL=1; }
        fi
        return
      fi
      sleep 2
    done
    log "WAARSCHUWING: Postgres meldt zich niet binnen 60 s. Controleer: docker logs $CONTAINER"
    FAIL=1
  fi
}
trap cleanup EXIT

log "===== Back-up werktijd gestart ====="

# ---------------------- 1. PREFLIGHT -----------------------------------------
if [ -z "$CONTAINER" ]; then
  mapfile -t FOUND < <(docker ps --format '{{.Names}}' | grep -iE 'werktijd.*(db|postgres)|(db|postgres).*werktijd')
  if [ "${#FOUND[@]}" -ne 1 ]; then
    log "FOUT: kon de Postgres-container niet eenduidig vinden. Gevonden: ${FOUND[*]:-niets}"
    log "Draaiende containers:"; docker ps --format '  {{.Names}}  ({{.Image}})'
    log "Vul CONTAINER bovenaan dit script in."
    exit 1
  fi
  CONTAINER="${FOUND[0]}"
fi
log "Container: $CONTAINER"

if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" != "true" ]; then
  log "FOUT: container $CONTAINER draait niet."; exit 1
fi
if ! docker exec "$CONTAINER" sh -c 'test -n "$POSTGRES_USER" && test -n "$POSTGRES_DB"'; then
  log "FOUT: POSTGRES_USER/POSTGRES_DB niet gezet in de container (pg_dump heeft ze nodig)."; exit 1
fi

log "Test OneDrive-verbinding..."
if ! rc lsd "$REMOTE:" --max-depth 0 >/dev/null; then
  log "FOUT: rclone kan '$REMOTE:' niet bereiken; zie de rclone-melding hierboven."
  log "Veel voorkomend: 'ObjectHandle is Invalid' = verkeerde drive_id in de config; 'invalid_grant' = token verlopen. Zie README."
  exit 1
fi

# ---------------------- 2. PG_DUMP (online) ----------------------------------
STAMP=$(date +%Y-%m-%d_%H%M)
DUMP="$DUMP_DIR/werktijd_$STAMP.dump"
TMP="$DUMP.part"

log "pg_dump -> $DUMP"
if docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$TMP" \
   && [ -s "$TMP" ] \
   && docker exec -i "$CONTAINER" pg_restore --list < "$TMP" >/dev/null; then
  mv "$TMP" "$DUMP"
  log "Dump OK ($(du -h "$DUMP" | cut -f1))."
else
  log "FOUT: pg_dump mislukt of dump is ongeldig."
  rm -f "$TMP"; FAIL=1
fi

# ---------------------- 3. DUMPS NAAR ONEDRIVE + OPRUIMEN --------------------
if [ -s "$DUMP" ]; then
  log "Dumps uploaden naar $REMOTE_DUMPS"
  rc copy /dumps "$REMOTE_DUMPS" --include "*.dump" --log-level INFO || { log "FOUT: upload dumps mislukt."; FAIL=1; }
  rc delete "$REMOTE_DUMPS" --min-age "${KEEP_REMOTE_DAYS}d" --include "*.dump" --log-level INFO \
    || log "WAARSCHUWING: opruimen op OneDrive mislukt."
fi
find "$DUMP_DIR" -name 'werktijd_*.dump' -mtime +"$KEEP_LOCAL_DAYS" -print -delete

# ---------------------- 4. RUWE DATA-MAP SPIEGELEN (met downtime) ------------
if [ "$RAW_COPY" = "1" ]; then
  log "Container stoppen voor consistente kopie van de data-map..."
  docker stop -t 30 "$CONTAINER" >/dev/null && STOPPED=1 || { log "FOUT: stoppen mislukt."; exit 1; }

  log "rclone sync -> $REMOTE_RAW"
  if ! rc sync /source "$REMOTE_RAW" \
        --exclude "@eaDir/**" --exclude "#recycle/**" \
        --transfers 4 --log-level INFO; then
    log "FOUT: rclone sync mislukt."; FAIL=1
  fi
  cleanup   # container meteen weer starten
fi

# ---------------------- AFSLUITING -------------------------------------------
if [ "$FAIL" = "0" ]; then
  log "===== Back-up geslaagd ====="
  exit 0
else
  log "===== Back-up klaar MET FOUTEN (zie boven) ====="
  exit 1
fi
