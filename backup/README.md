# werktijd – back-up & herstel

## Wat wordt er bewaard

| Wat | Waar lokaal | Waar op OneDrive | Bewaartijd |
|---|---|---|---|
| `pg_dump` (aanbevolen herstelbron, versie-onafhankelijk) | `/volume1/docker/werktijd/backups/` | `Synology_Backups/werktijd_dumps/` | 14 dagen lokaal, 60 dagen OneDrive |
| Ruwe Postgres data-map (spiegel) — **standaard uit**, zet `RAW_COPY=1` aan (database ~1 min uit) | `/volume1/docker/werktijd/postgres/` | `Synology_Backups/werktijd_postgres/` | alleen laatste stand |

Dagelijks maakt het script een online dump (de app blijft draaien, geen downtime), controleert die met `pg_restore --list`, uploadt hem en ruimt oude dumps op. Alleen met `RAW_COPY=1` spiegelt het daarna ook de ruwe map: dan staat de database kort uit, wordt hij altijd weer gestart (ook als rclone faalt) en wordt de app-container herstart zodat die zijn databaseverbinding vernieuwt.

## Installatie (eenmalig)

1. Zet `backup.sh` op de NAS (bv. via `git pull` van deze repo in `/volume1/docker/werktijd/repo/`, of kopieer hem) en maak uitvoerbaar:
   ```bash
   chmod +x /volume1/docker/werktijd/backup/backup.sh
   ```
2. Controleer de remote-naam in je rclone-config (het script verwacht `onedrive`):
   ```bash
   docker run --rm -v /volume1/docker/rclone/config:/config/rclone rclone/rclone:latest listremotes
   ```
   Heet hij anders? Pas `REMOTE=` bovenaan het script aan.
3. Controleer dat de Postgres-container `POSTGRES_USER` en `POSTGRES_DB` heeft (staat normaal in je compose-file als environment):
   ```bash
   docker ps --format '{{.Names}}'
   docker exec NAAM sh -c 'echo $POSTGRES_USER $POSTGRES_DB'
   ```
   Het script gebruikt standaard `werktijd-db` (container_name uit docker-compose.yml).
4. Handmatige testrun:
   ```bash
   sudo /volume1/docker/werktijd/backup/backup.sh
   ```
   Controleer daarna in OneDrive en met `tail /volume1/docker/werktijd/backup.log`.
5. Inplannen: DSM → Configuratiescherm → Taakplanner → Aanmaken → Geplande taak → Door de gebruiker gedefinieerd script
   - Gebruiker: `root`, schema: dagelijks om bijv. 03:00
   - Opdracht: `/volume1/docker/werktijd/backup/backup.sh`
   - Tabblad Taakinstellingen: "Uitvoerdetails opslaan" aan en "Stuur uitvoerdetails per e-mail bij abnormale beëindiging" aan (het script geeft exit code 1 bij elke fout).

## Herstellen

### A. Uit een dump (aanbevolen)

Lokaal staat de laatste dump in `backups/`; anders downloaden uit `Synology_Backups/werktijd_dumps/`.

```bash
# app stoppen (alleen de app-container, de DB-container blijft draaien)
docker stop werktijd

# terugzetten in de bestaande, lege of verse database
docker exec -i werktijd-db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < /volume1/docker/werktijd/backups/werktijd_JJJJ-MM-DD_UUMM.dump

docker start werktijd
```

### B. Uit de ruwe data-map (als de hele NAS/map weg is)

```bash
docker stop werktijd-db
mkdir -p /volume1/docker/werktijd/postgres

docker run --rm \
  -v /volume1/docker/rclone/config:/config/rclone \
  -v /volume1/docker/werktijd/postgres:/dest \
  rclone/rclone:latest \
  sync onedrive:Synology_Backups/werktijd_postgres /dest --transfers 4 --log-level INFO

# OneDrive bewaart geen eigenaar/rechten: herstel ze. werktijd gebruikt postgres:16-alpine
# (uid 70; de Debian-image gebruikt 999). Check met: docker run --rm postgres:16-alpine id postgres
chown -R 70:70 /volume1/docker/werktijd/postgres
chmod 700 /volume1/docker/werktijd/postgres

docker start werktijd-db
```

Let op: de ruwe map werkt alleen met dezelfde Postgres-hoofdversie als waarmee hij gemaakt is (pin de versie in je compose, bv. `postgres:16`). Een dump heeft die beperking niet.

### Testen
Doe minstens één keer per kwartaal een herstel-test op een tweede, lege Postgres-container. Een back-up die nooit hersteld is, is niet bewezen.

## Probleemoplossing

| Symptoom | Oorzaak / oplossing |
|---|---|
| `ObjectHandle is Invalid` | Verkeerde `drive_id` in de rclone-config. Verwijder de regels `drive_id` en `drive_type` en voer `config reconnect onedrive:` uit (rclone kiest dan zelf het juiste station). |
| `kan '$REMOTE:' niet bereiken` met `invalid_grant` | OneDrive-token verlopen. Opnieuw verbinden: `docker run --rm -it -v /volume1/docker/rclone/config:/config/rclone rclone/rclone:latest config reconnect onedrive:` (bij een headless NAS: autorisatie via `rclone authorize "onedrive"` op je pc en token plakken) |
| Preflight vindt geen/meerdere containers | `CONTAINER=` bovenaan het script invullen |
| `POSTGRES_USER niet gezet` | Variabelen in compose toevoegen, of in het script `pg_dump -U <user> -d <db>` hardcoden |
| Container start niet na back-up | `docker logs NAAM`; meestal rechten op de data-map |
| Back-up duurt lang | Zet `RAW_COPY=0` (de standaard) als je de ruwe-mapkopie niet nodig hebt |
