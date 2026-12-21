# werktijd – back-up & herstel

## Wat er nu draait

Elke dag maakt een geplande taak op de NAS een dump van de database. De app blijft daarbij gewoon draaien.

| Wat | Waar | Bewaartijd |
|---|---|---|
| Dump van de database, `werktijd_JJJJ-MM-DD.dump` (formaat `pg_dump -Fc`) | `/volume1/docker/werktijd/backups/` op de NAS | 14 dagen lokaal |
| Kopie van die map | OneDrive, dagelijks geüpload door een Synology-app (niet door het script) | zolang je ze laat staan |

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

Het script verwijdert dumps ouder dan 14 dagen uit `backups/`. Staat de uploadapp op *synchroniseren* (en niet op alleen uploaden), dan verdwijnen die oude dumps ook van OneDrive. Kies in de instellingen van die app voor alleen uploaden, of voor "bestanden niet verwijderen op OneDrive als ze lokaal verdwijnen", als je langer dan 14 dagen terug wilt kunnen.

### Instellen in de Taakplanner

DSM → Configuratiescherm → Taakplanner → Aanmaken → Geplande taak → Door de gebruiker gedefinieerd script.

- Algemeen: naam bv. `werktijd back-up`, gebruiker `root`
- Schema: dagelijks, bv. om 03:00
- Taakinstellingen: plak de regels van het script, zet "Uitvoerdetails opslaan" aan en "Stuur uitvoerdetails per e-mail bij abnormale beëindiging" aan (door `set -e` stopt het script bij elke fout en geeft het een foutcode)
- Het script doet zelf niets met OneDrive. Een Synology-app die de map `backups/` naar OneDrive uploadt, doet dat. Zorg dat die de nieuwe dump oppikt na het script (de dump verschijnt zodra het script klaar is)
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
