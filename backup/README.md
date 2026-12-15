# Back-up naar OneDrive

Elke avond om 20:00 een volledige, versleutelde dump van de database (uren, accounts en 2FA van iedereen)
naar OneDrive. Bestandsnaam: `werktijd-JJJJ-MM-DD.sql.gz.enc`. Lokaal blijven 14 dagen staan, op OneDrive 30 dagen.

## Instellen (eenmalig, op de NAS)

1. **rclone-container**: in `docker-compose.yml` staat de service `rclone` (image `rclone/rclone`, container `werktijd-rclone`).
   Maak eerst de mappen `/volume1/docker/werktijd/backup/rclone` en `.../dumps` aan (File Station) en start de stack opnieuw.
   De container blijft draaien en het script roept er `rclone` in aan.
   De OneDrive-koppeling maak je **op je pc** (de Microsoft-login heeft een browser nodig): installeer rclone (rclone.org),
   voer `rclone config` uit, nieuwe remote `onedrive`, type `onedrive`, log in. Kopieer daarna `rclone.conf`
   (zie `rclone config file`) met File Station naar `/volume1/docker/werktijd/backup/rclone/rclone.conf` op de NAS.
   Test in Container Manager -> Container -> `werktijd-rclone` -> Terminal -> Nieuw -> `rclone lsd onedrive:`.
2. **Wachtwoord voor de versleuteling** maken (lang en willekeurig) en in een bestand
   `/volume1/docker/werktijd/backup/passphrase` zetten. Zonder SSH kan dat met een eenmalige taak in de Taakplanner
   (Door de gebruiker gedefinieerd script, als `root`, één keer uitvoeren, daarna verwijderen):
   ```
   mkdir -p /volume1/docker/werktijd/backup/rclone /volume1/docker/werktijd/backup/dumps
   openssl rand -base64 32 > /volume1/docker/werktijd/backup/passphrase
   chmod 600 /volume1/docker/werktijd/backup/passphrase
   cat /volume1/docker/werktijd/backup/passphrase
   ```
   (met "Uitvoeruitvoer opslaan" aan zie je daar het wachtwoord om te bewaren; je kunt ook zelf een tekstbestand
   met een eigen lang wachtwoord maken in File Station.)
   **Bewaar dit wachtwoord ook buiten de NAS** (wachtwoordmanager), samen met `APP_SECRET` uit je `.env`.
   Zonder het wachtwoord zijn de back-ups onleesbaar, zonder `APP_SECRET` werkt 2FA niet meer na een herstel.
3. **Script en config** met File Station naar `/volume1/docker/werktijd/backup/` kopiëren (`backup.sh`, `restore.sh`, `backup.env.example`), dan:
   `cp backup.env.example backup.env` en pas de paden aan. De scripts hoeven niet uitvoerbaar te zijn als je ze in de taak met `bash ...` start.
4. **Proefrun**: maak in de Taakplanner (zie 5) de taak aan en kies "Uitvoeren" (rechtermuisknop) -> controleer dat het bestand op OneDrive staat.
5. **Plannen**: DSM -> Configuratiescherm -> Taakplanner -> Aanmaken -> Geplande taak -> Door de gebruiker gedefinieerd script.
   Gebruiker `root`, elke dag om 20:00, commando `bash /volume1/docker/werktijd/backup/backup.sh`.
   Zet bij "Taakinstellingen" ook "Uitvoeruitvoer opslaan" aan om het logboek te zien, en e-mailmelding aan voor "abnormale beëindiging": het script stopt met een fout
   als de dump, de controle of de upload mislukt.

## Terugzetten na een crash

1. Zet de containers opnieuw op met `docker-compose.yml` en **dezelfde `APP_SECRET`** als vroeger. Laat de db starten.
2. Haal de nieuwste `.enc` van OneDrive (`rclone copy onedrive:Backups/werktijd/werktijd-...enc .`).
3. `./restore.sh werktijd-JJJJ-MM-DD.sql.gz.enc`, typ `JA`. Herstart daarna de `werktijd`-container en test een login.

Het script controleert vóór de upload dat de back-up terug te ontsleutelen en uit te pakken is.
Test het terugzetten af en toe op een testdatabase, zodat je weet dat het werkt vóór je het nodig hebt.
