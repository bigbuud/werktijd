# Werktijd

Urenregistratie voor mij en mijn collega's, ter vervanging van het Excel-werkboek.

## Stack

- [TanStack Start](https://tanstack.com/start) met React 19, TanStack Router en TanStack Query, in TypeScript
- Vite, Tailwind CSS 4 en shadcn/ui (Radix)
- PostgreSQL via postgres.js
- Eigen login (scrypt) met optionele 2FA (TOTP), zonder externe diensten
- Zod voor validatie, Vitest voor tests
- PWA met service worker (werkt ook zonder verbinding)
- Bun, Docker (Node 22 Alpine) en GitHub Actions naar ghcr.io

## Privacy

Alles draait zelf gehost en er gaan geen gegevens van gebruikers naar externe diensten. Enkel de server haalt het weer
voor Tervuren op bij [Open-Meteo](https://open-meteo.com/). De gegevens van een gebruiker (uren, verlof,
ziekte, fietsdagen) zijn anoniem voor anderen: ook de beheerder ziet enkel naam, e-mail en of 2FA aan staat.
