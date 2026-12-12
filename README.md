# Werktijd

Urenregistratie voor mij en mijn collega's, ter vervanging van het Excel-werkboek: uren, overuren en tekort,
verlof, recup, ziekte, bloeddonatie en fietsdagen met fietspremie. Alles draait zelf gehost in twee containers
(de app en een Postgres-database), zonder externe diensten.

## Regels in de app

- Werkritme per gebruiker: 40-urenweek (8u per dag, 12 recupdagen) of 38-urenweek (7u36 per dag, geen recup).
- Verlofdagen stelt elke gebruiker zelf in (hangt af van leeftijd).
- Een halve ziektedag (`ziek 1/2`) telt als hele dag voor de ziekteteller.
- Fietspremie = km enkele rit × 2 × tarief × aantal fietsdagen.
- Elke gebruiker kan zijn eigen gegevens downloaden (CSV).
- Elke gebruiker kan zijn Excel-werkboek (blad "2026") importeren via Instellingen. Het bestand wordt in de browser gelezen en pas na bevestiging bewaard.

## Beveiliging en privacy

- Inloggen met e-mail en wachtwoord (scrypt-hash). Wachtwoord: minstens 12 tekens met kleine letter, hoofdletter, cijfer en speciaal teken.
- **2FA is optioneel**: elke gebruiker kiest zelf in Instellingen of hij een authenticator-app (TOTP) aanzet. Wie 2FA aan heeft,
  krijgt zonder geldige code geen enkele gegevens van de server.
- **Wachtwoord vergeten**: de beheerder maakt in Beheer een resetlink (24 uur, eenmalig) en geeft die zelf door. Er is geen e-mail nodig.
  Let op: wie 2FA niet aanzet, is enkel door zijn wachtwoord beschermd; met een resetlink kan de beheerder dan dus in principe
  zelf een nieuw wachtwoord kiezen. Met 2FA aan kan dat niet.
- De 2FA-sleutels staan versleuteld (AES-256-GCM) in de database, met `APP_SECRET` als sleutel.
- Een 2FA-code werkt maar één keer; mislukte pogingen worden beperkt.
- Je blijft 1 jaar ingelogd op een toestel (instelbaar met `SESSION_DAYS`); daarna vraagt de app weer wachtwoord en 2FA-code. Wijzig je je wachtwoord, dan worden alle andere toestellen afgemeld.
- De beheerder (eerste account) ziet enkel naam, e-mail en of 2FA aan staat. Uren, verlof en fietsdagen van
  collega's zijn nergens in de app zichtbaar. De beheerder kan een wachtwoord opnieuw instellen of een account
  verwijderen, maar komt daarmee niet in andermans gegevens: daarvoor is de authenticator-code van die
  gebruiker nodig.
- Let op: wie rechtstreeks toegang heeft tot de server of de database kan technisch altijd gegevens lezen. De
  anonimiteit geldt voor wat de app toont.

## Zonder verbinding werken

Valt de server uit (stroompanne, NAS herstart), dan blijft de app bruikbaar op elk toestel waar ze al eens geopend is:

- De app zelf wordt op het toestel bewaard (service worker, enkel via https) en opent dus ook zonder server.
- Je ziet de laatst geladen gegevens. Wat je invult of wijzigt wordt op het toestel bewaard (een geel balkje meldt dat) en
  automatisch doorgestuurd zodra de server terug is. Per dag geldt de laatste wijziging.
- Instellingen wijzigen, in- en uitloggen en beheer vragen wel verbinding.
- Bij uitloggen wordt de bewaarde kopie van de gegevens van het toestel gewist.

## Installeren (container)

1. Zet in GitHub niets speciaals in: elke push naar `main` draait de tests en publiceert
   `ghcr.io/bigbuud/werktijd:latest`. Maak het pakket eenmalig leesbaar voor je server
   (GitHub → Packages → werktijd → Package settings), of log in met `docker login ghcr.io`.
2. Op je server: kopieer `docker-compose.yml` en `.env.example` (hernoem naar `.env`) naar één map en vul in:
   - `POSTGRES_PASSWORD`: enkel letters en cijfers, bv. `openssl rand -hex 24`
   - `APP_SECRET`: minstens 16 tekens, bv. `openssl rand -base64 32`. **Bewaar deze goed**: zonder deze
     sleutel moeten gebruikers met 2FA die opnieuw instellen.
3. Start: `docker compose pull && docker compose up -d`.
4. Zet er een reverse proxy met HTTPS voor die `X-Forwarded-Proto` doorgeeft (naar poort 8642 op de NAS).
5. Registreer als eerste **jezelf**: het eerste account wordt automatisch beheerder.
6. Als iedereen een account heeft: zet `ALLOW_REGISTRATION=false` in `.env` en `docker compose up -d`.

De databasetabellen worden bij het opstarten automatisch aangemaakt en bijgewerkt (`src/server/migrations.server.ts`).
Back-up: `docker compose exec db pg_dump -U werktijd werktijd > werktijd.sql`.

## Ontwikkelen

Vereist [Bun](https://bun.sh) en een Postgres-database.

```sh
bun install
export DATABASE_URL=postgres://werktijd:wachtwoord@localhost:5432/werktijd
export APP_SECRET=minstens-zestien-tekens
bun run dev
bun run test
```

Zelf de image bouwen: `docker build -t werktijd .`
