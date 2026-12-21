#!/bin/bash
# =============================================================================
# werktijd - dagelijkse back-up van de database (Synology Taakplanner)
#
# Dit is het script dat nu op de NAS draait: DSM -> Configuratiescherm -> Taakplanner
# -> Aanmaken -> Geplande taak -> Door de gebruiker gedefinieerd script (gebruiker: root,
# dagelijks). Plak de regels hieronder in het veld "Gebruikersgedefinieerd script".
#
# Wat het doet:
#   - online dump van de database (de app blijft gewoon draaien, geen downtime)
#   - bestand: /volume1/docker/werktijd/backups/werktijd_JJJJ-MM-DD.dump (formaat: pg_dump -Fc)
#   - dumps ouder dan 14 dagen worden lokaal verwijderd
#   - de map backups/ wordt apart dagelijks naar OneDrive geupload
#
# Terugzetten: zie backup/README.md
# =============================================================================
set -e
D=/volume1/docker/werktijd/backups
mkdir -p $D
docker exec werktijd-db pg_dump -U werktijd -Fc werktijd > $D/tmp.dump
mv $D/tmp.dump $D/werktijd_$(date +%F).dump
find $D -name "*.dump" -mtime +14 -delete
