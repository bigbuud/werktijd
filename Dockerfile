# syntax=docker/dockerfile:1

# ---- build ----
FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

COPY . .

# Deze waarden worden bij het bouwen in de frontend ingebakken (het zijn publieke waarden,
# geen geheimen). Je vindt ze in je Supabase-project.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY

RUN test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_PUBLISHABLE_KEY" \
 || (echo "Geef VITE_SUPABASE_URL en VITE_SUPABASE_PUBLISHABLE_KEY mee als build-arg" && exit 1)
RUN bun run build

# ---- run ----
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

COPY --from=build /app/.output ./.output

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/login || exit 1

CMD ["node", ".output/server/index.mjs"]
