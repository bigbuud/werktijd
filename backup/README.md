# Back-up naar OneDrive

Elke avond om 20:00 een volledige, versleutelde dump van de database (uren, accounts en 2FA van iedereen)
naar OneDrive. Bestandsnaam: `werktijd-JJJJ-MM-DD.sql.gz.enc`. Lokaal blijven 14 dagen staan, op OneDrive 30 dagen.

## Instellen (eenmalig, op de NAS)

1. **Eigen rclone-container met web-GUI** (image `rclone/rclone`, container `rclone`, `rcd --rc-web-gui`, poort 5572).
   Voorbeeld van de compose, met de map van Werktijd als `/data`:
   ```yaml
   services:
     rclone:
       image: rclone/rclone:latest
       container_name: rclone
       restart: unless-stopped
       ports: ["5572:5572"]
       environment: [TZ=Europe/Brussels]
       volumes:
         - /volume1/docker/rclone/config:/config/rclone
         - /volume1/nas/docker/werktijd:/data
       command: rcd --rc-web-gui --rc-addr :5572 --rc-user <gebruiker> --rc-pass <sterk-wachtwoord>
   ```
   Kies een sterk wachtwoord en zet poort 5572 niet open naar het internet. De GUI geeft toegang tot je OneDrive.
   **OneDrive koppelen** doe je in de GUI (Config -> nieuwe remote `onedrive`). De Microsoft-login stuurt je terug naar
   `localhost:53682`, wat op je pc niet naar de NAS wijst. Lukt dat niet, voer dan op je pc `rclone authorize "onedrive"` uit
   en plak de token in de GUI, of maak `rclone.conf` op je pc en kopieer het naar `/volume1/docker/rclone/config/`.
   Test: Container Manager -> `rclone` -> Terminal -> `rclone lsd onedrive:`.
2. **Wachtwoord voor de versleuteling** maken (lang en willekeurig) en in een bestand
   `/volume1/nas/docker/werktijd/backup/passphrase` zetten. Zonder SSH kan dat met een eenmalige taak in de Taakplanner
   (Door de gebruiker gedefinieerd script, als `root`, één keer uitvoeren, daarna verwijderen):
   ```
   mkdir -p /volume1/nas/docker/werktijd/backup/dumps
   openssl rand -base64 32 > /volume1/nas/docker/werktijd/backup/passphrase
   chmod 600 /volume1/nas/docker/werktijd/backup/passphrase
   cat /volume1/nas/docker/werktijd/backup/passphrase
   ```
   (met "Uitvoeruitvoer opslaan" aan zie je daar het wachtwoord om te bewaren; je kunt ook zelf een tekstbestand
   met een eigen lang wachtwoord maken in File Station.)
   **Bewaar dit wachtwoord ook buiten de NAS** (wachtwoordmanager), samen met `APP_SECRET` uit je `.env`.
   Zonder het wachtwoord zijn de back-ups onleesbaar, zonder `APP_SECRET` werkt 2FA niet meer na een herstel.
3. **Script en config** met File Station naar `/volume1/nas/docker/werktijd/backup/` kopiëren (`backup.sh`, `restore.sh`, `backup.env.example`), dan:
   `cp backup.env.example backup.env` en pas de paden aan. De scripts hoeven niet uitvoerbaar te zijn als je ze in de taak met `bash ...` start.
4. **Proefrun**: maak in de Taakplanner (zie 5) de taak aan en kies "Uitvoeren" (rechtermuisknop) -> controleer dat het bestand op OneDrive staat.
5. **Plannen**: DSM -> Configuratiescherm -> Taakplanner -> Aanmaken -> Geplande taak -> Door de gebruiker gedefinieerd script.
   Gebruiker `root`, elke dag om 20:00, commando `bash /volume1/nas/docker/werktijd/backup/backup.sh`.
   De rclone-GUI heeft geen eigen planner: de taak om 20:00 loopt via de Taakplanner, die `backup.sh` start (dump, versleuteling en upload via `docker exec rclone rclone`).
   Wil je de upload toch zelf in de GUI beheren, laat dan `REMOTE` leeg in `backup.env`: het script bewaart dan enkel lokaal en jij synchroniseert `/data/backup/dumps` handmatig.
   Zet bij "Taakinstellingen" ook "Uitvoeruitvoer opslaan" aan om het logboek te zien, en e-mailmelding aan voor "abnormale beëindiging": het script stopt met een fout
   als de dump, de controle of de upload mislukt.

## Terugzetten na een crash

1. Zet de containers opnieuw op met `docker-compose.yml` en **dezelfde `APP_SECRET`** als vroeger. Laat de db starten.
2. Haal de nieuwste `.enc` van OneDrive (`rclone copy onedrive:Backups/werktijd/werktijd-...enc .`).
3. `./restore.sh werktijd-JJJJ-MM-DD.sql.gz.enc`, typ `JA`. Herstart daarna de `werktijd`-container en test een login.

Het script controleert vóór de upload dat de back-up terug te ontsleutelen en uit te pakken is.
Test het terugzetten af en toe op een testdatabase, zodat je weet dat het werkt vóór je het nodig hebt.
