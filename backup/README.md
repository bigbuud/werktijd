# werktijd – back-up & herstel

## Wat er nu draait

Elke dag maakt een geplande taak op de NAS een dump van de database. De app blijft daarbij gewoon draaien.

| Wat | Waar | Bewaartijd |
|---|---|---|
| Dump van de database, `werktijd_JJJJ-MM-DD.dump` (formaat `pg_dump -Fc`) | `/volume1/docker/werktijd/backups/` op de NAS | 14 dagen lokaal |
| Kopie van die map | OneDrive, dagelijks geüpload (aparte taak) | zolang je ze laat staan |

Het script staat in [`synology-taakplanner.sh`](synology-taakplanner.sh). Het is bewust kort:

```bash
set -e
D=/volume1/docker/werktijd/backups
mkdir -p $D
docker exec werktijd-db pg_dump -U werktijd -Fc werktijd > $D/tmp.dump
mv $D/tmp.dump $D/werktijd_$(date +%F).dump
find $D -name "*.dump" -mtime +14 -delete
```

Een dump wordt eerst als `tmp.dump` geschreven en pas daarna hernoemd. Een mislukte of afgebroken dump krijgt dus nooit een echte datumnaam. Draait de taak twee keer op één dag, dan overschrijft de tweede de eerste.

### Instellen in de Taakplanner

DSM → Configuratiescherm → Taakplanner → Aanmaken → Geplande taak → Door de gebruiker gedefinieerd script.

- Algemeen: naam bv. `werktijd back-up`, gebruiker `root`
- Schema: dagelijks, bv. om 03:00. Plan de upload naar OneDrive daarna in, bv. om 03:30
- Taakinstellingen: plak de regels van het script, zet "Uitvoerdetails opslaan" aan en "Stuur uitvoerdetails per e-mail bij abnormale beëindiging" aan (door `set -e` stopt het script bij elke fout en geeft het een foutcode)
- Gebruik je een andere containernaam of gebruiker, dan staat die in `docker-compose.yml` (`container_name: werktijd-db`, `POSTGRES_USER` en `POSTGRES_DB`)

## Bewaar ook dit, buiten de NAS

Een dump bevat alle gegevens, maar niet alles wat je nodig hebt om te herstellen:

- **`.env`** (naast `docker-compose.yml`). Daarin staat `APP_SECRET`, de sleutel waarmee de 2FA-sleutels in de database versleuteld zijn. Met een andere `APP_SECRET` blijven de gegevens intact, maar moet iedereen met 2FA die opnieuw instellen. Bewaar `.env` in je wachtwoordmanager of op een tweede plek.
- `docker-compose.yml` staat al in deze repo.

Het databasewachtwoord (`POSTGRES_PASSWORD`) zit niet in de dump. Bij een nieuwe installatie mag dat dus een nieuw wachtwoord zijn, zolang het in `.env` klopt.

## Herstellen

Je hebt een dump nodig: de nieuwste staat lokaal in `backups/`, anders download je er een uit OneDrive en zet je hem in die map.

### A. Terugzetten in je bestaande installatie

Bijvoorbeeld na een fout of verkeerde wijziging in de gegevens.

```bash
cd /volume1/docker/werktijd   # of waar je docker-compose.yml staat

# 1. Eerst een noodkopie van de huidige toestand, voor als je je bedenkt
docker exec werktijd-db pg_dump -U werktijd -Fc werktijd > backups/voor_herstel_$(date +%F_%H%M).dump

# 2. App stoppen (de database blijft draaien)
docker stop werktijd

# 3. Dump terugzetten; --clean verwijdert eerst wat er nu staat
docker exec -i werktijd-db pg_restore -U werktijd -d werktijd \
  --clean --if-exists --no-owner \
  < backups/werktijd_JJJJ-MM-DD.dump

# 4. App weer starten
docker start werktijd
```

Meldingen als "does not exist, skipping" tijdens stap 3 zijn normaal. Controleer daarna of je kan inloggen en of de laatste dagen op Dagen kloppen.

### B. Op een nieuwe of lege NAS (alles opnieuw opzetten)

1. Haal de repo of `docker-compose.yml` op en zet je bewaarde `.env` ernaast. Gebruik **dezelfde `APP_SECRET`** (zie hierboven).
2. Maak de databasemap aan en start alleen de database:
   ```bash
   mkdir -p /volume1/docker/werktijd/postgres /volume1/docker/werktijd/backups
   docker compose up -d db
   docker compose ps          # wacht tot db "healthy" is
   ```
3. Zet de dump uit OneDrive in `/volume1/docker/werktijd/backups/` en herstel:
   ```bash
   docker exec -i werktijd-db pg_restore -U werktijd -d werktijd --no-owner \
     < /volume1/docker/werktijd/backups/werktijd_JJJJ-MM-DD.dump
   ```
4. Start de rest:
   ```bash
   docker compose up -d
   ```
   De app ziet in de tabel `schema_migrations` dat het schema al klaar is en past niets dubbel toe.
5. Controleer: inloggen (met 2FA-code als je die gebruikt), de pagina Dagen en het jaaroverzicht.

Gebruik dezelfde hoofdversie van Postgres als waarmee de dump gemaakt is of nieuwer (`postgres:16-alpine` in de compose-file). Een oudere versie kan een dump van een nieuwere niet inlezen.

### Een dump controleren zonder iets te herstellen

```bash
docker exec -i werktijd-db pg_restore --list < backups/werktijd_JJJJ-MM-DD.dump | head
```

Krijg je een lijst met tabellen (`users`, `sessions`, `entries`, `password_resets`, `schema_migrations`), dan is het bestand een geldige dump.

### Herstel-test (aanrader, bv. elk kwartaal)

Zet een dump in een tweede, tijdelijke database, zodat je productie niet aanraakt:

```bash
docker run -d --name werktijd-test -e POSTGRES_USER=werktijd -e POSTGRES_PASSWORD=test \
  -e POSTGRES_DB=werktijd postgres:16-alpine
sleep 10
docker exec -i werktijd-test pg_restore -U werktijd -d werktijd --no-owner \
  < /volume1/docker/werktijd/backups/werktijd_JJJJ-MM-DD.dump
docker exec werktijd-test psql -U werktijd -d werktijd \
  -c "select count(*) as gebruikers from users" -c "select max(date) as laatste_dag from entries"
docker rm -f werktijd-test
```

Staat het aantal gebruikers en de laatste ingevulde dag er zoals je verwacht, dan werkt je back-up echt. Een back-up die nooit hersteld is, is niet bewezen.

## Uitgebreid alternatief: `backup.sh`

Naast het korte Taakplanner-script staat in deze map ook [`backup.sh`](backup.sh). Dat doet meer: het controleert elke dump, uploadt hem zelf met rclone naar OneDrive, ruimt ook op OneDrive op en kan optioneel de ruwe data-map spiegelen. Je gebruikt het niet voor de huidige opstelling, maar het kan later als je alles in één script wilt.

### Wat wordt er bewaard

| Wat | Waar lokaal | Waar op OneDrive | Bewaartijd |
|---|---|---|---|
| `pg_dump` (aanbevolen herstelbron, versie-onafhankelijk) | `/volume1/docker/werktijd/backups/` | `Synology_Backups/werktijd_dumps/` | 14 dagen lokaal, 60 dagen OneDrive |
| Ruwe Postgres data-map (spiegel) — **standaard uit**, zet `RAW_COPY=1` aan (database ~1 min uit) | `/volume1/docker/werktijd/postgres/` | `Synology_Backups/werktijd_postgres/` | alleen laatste stand |

Dagelijks maakt het script een online dump (de app blijft draaien, geen downtime), controleert die met `pg_restore --list`, uploadt hem en ruimt oude dumps op. Alleen met `RAW_COPY=1` spiegelt het daarna ook de ruwe map: dan staat de database kort uit, wordt hij altijd weer gestart (ook als rclone faalt) en wordt de app-container herstart zodat die zijn databaseverbinding vernieuwt.

### Installatie (eenmalig)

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

### Herstellen

#### A. Uit een dump (aanbevolen)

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

#### B. Uit de ruwe data-map (als de hele NAS/map weg is)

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

#### Testen
Doe minstens één keer per kwartaal een herstel-test op een tweede, lege Postgres-container. Een back-up die nooit hersteld is, is niet bewezen.

### Probleemoplossing

| Symptoom | Oorzaak / oplossing |
|---|---|
| `ObjectHandle is Invalid` | Verkeerde `drive_id` in de rclone-config. Verwijder de regels `drive_id` en `drive_type` en voer `config reconnect onedrive:` uit (rclone kiest dan zelf het juiste station). |
| `kan '$REMOTE:' niet bereiken` met `invalid_grant` | OneDrive-token verlopen. Opnieuw verbinden: `docker run --rm -it -v /volume1/docker/rclone/config:/config/rclone rclone/rclone:latest config reconnect onedrive:` (bij een headless NAS: autorisatie via `rclone authorize "onedrive"` op je pc en token plakken) |
| Preflight vindt geen/meerdere containers | `CONTAINER=` bovenaan het script invullen |
| `POSTGRES_USER niet gezet` | Variabelen in compose toevoegen, of in het script `pg_dump -U <user> -d <db>` hardcoden |
| Container start niet na back-up | `docker logs NAAM`; meestal rechten op de data-map |
| Back-up duurt lang | Zet `RAW_COPY=0` (de standaard) als je de ruwe-mapkopie niet nodig hebt |
