# Werktijd

Urenregistratie voor mij en mijn collega's, ter vervanging van het Excel-werkboek: uren, overuren en tekort,
verlof, recup, ziekte, bloeddonatie en fietsdagen met fietspremie. Beveiligd met login en verplichte 2FA.

## Regels in de app

- Werkritme per gebruiker: 40-urenweek (8u per dag, 12 recupdagen) of 38-urenweek (7u36 per dag, geen recup).
- Verlofdagen stelt elke gebruiker zelf in (hangt af van leeftijd).
- Een halve ziektedag (`ziek 1/2`) telt als hele dag voor de ziekteteller.
- Fietspremie = km enkele rit × 2 × tarief × aantal fietsdagen.
- Elke gebruiker kan zijn eigen gegevens downloaden (CSV). De beheerder ziet enkel namen van accounts, geen uren.

## Ontwikkelen

Vereist [Bun](https://bun.sh) en een Supabase-project.

```sh
bun install
cp .env.example .env   # vul VITE_SUPABASE_URL en VITE_SUPABASE_PUBLISHABLE_KEY in
bun run dev
bun run test
```

De databaseschema's staan in `drizzle/migrations/`.

## Draaien in een container

De app draait als Node-server in een container en wordt via GitHub Actions gebouwd en gepubliceerd.

1. Zet in GitHub (Settings → Secrets and variables → Actions → **Variables**) twee variabelen:
   `VITE_SUPABASE_URL` en `VITE_SUPABASE_PUBLISHABLE_KEY` (publieke waarden uit je Supabase-project).
2. Elke push naar `main` draait de tests en publiceert `ghcr.io/bigbuud/werktijd:latest`.
3. Op je server: `docker compose pull && docker compose up -d` (zie `docker-compose.yml`), met HTTPS ervoor.

Lokaal bouwen:

```sh
docker build \
  --build-arg VITE_SUPABASE_URL=... \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=... \
  -t werktijd .
docker run -p 3000:3000 werktijd
```
