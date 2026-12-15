# Back-up naar OneDrive

Elke avond om 20:00 een volledige, versleutelde dump van de database (uren, accounts en 2FA van iedereen)
naar OneDrive. Bestandsnaam: `werktijd-JJJJ-MM-DD.sql.gz.enc`. Lokaal blijven 14 dagen staan, op OneDrive 30 dagen.

## Instellen (eenmalig, op de NAS)

1. **rclone installeren** op de NAS (de binary van rclone.org, bv. naar `/usr/local/bin/rclone`) en OneDrive koppelen:
   `rclone config` -> nieuwe remote `onedrive` -> type `onedrive`. De inlog van Microsoft doe je op je pc via
   `rclone authorize "onedrive"` als de NAS geen browser heeft. Test met `rclone lsd onedrive:`.
2. **Wachtwoord voor de versleuteling** maken (lang en willekeurig) en in een bestand zetten:
   ```
   mkdir -p /volume1/docker/werktijd/backup
   openssl rand -base64 32 > /volume1/docker/werktijd/backup/passphrase
   chmod 600 /volume1/docker/werktijd/backup/passphrase
   ```
   **Bewaar dit wachtwoord ook buiten de NAS** (wachtwoordmanager), samen met `APP_SECRET` uit je `.env`.
   Zonder het wachtwoord zijn de back-ups onleesbaar, zonder `APP_SECRET` werkt 2FA niet meer na een herstel.
3. **Script en config** naar de NAS kopiëren (`backup.sh`, `restore.sh`, `backup.env.example`), dan:
   `cp backup.env.example backup.env` en pas de paden aan. `chmod +x *.sh`.
4. **Proefrun**: `./backup.sh` -> controleer dat het bestand op OneDrive staat.
5. **Plannen**: DSM -> Configuratiescherm -> Taakplanner -> Aanmaken -> Geplande taak -> Door de gebruiker gedefinieerd script.
   Gebruiker `root`, elke dag om 20:00, commando `/volume1/docker/werktijd/backup/backup.sh`.
   Zet bij "Taakinstellingen" e-mailmelding aan voor "abnormale beëindiging": het script stopt met een fout
   als de dump, de controle of de upload mislukt.

## Terugzetten na een crash

1. Zet de containers opnieuw op met `docker-compose.yml` en **dezelfde `APP_SECRET`** als vroeger. Laat de db starten.
2. Haal de nieuwste `.enc` van OneDrive (`rclone copy onedrive:Backups/werktijd/werktijd-...enc .`).
3. `./restore.sh werktijd-JJJJ-MM-DD.sql.gz.enc`, typ `JA`. Herstart daarna de `werktijd`-container en test een login.

Het script controleert vóór de upload dat de back-up terug te ontsleutelen en uit te pakken is.
Test het terugzetten af en toe op een testdatabase, zodat je weet dat het werkt vóór je het nodig hebt.
