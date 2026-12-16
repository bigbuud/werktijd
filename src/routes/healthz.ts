import { createFileRoute } from "@tanstack/react-router";

// Gezondheidscontrole voor Docker en voor de app zelf (offline-detectie).
// Geeft 200 {"ok":true} als de database antwoordt, anders 503 {"ok":false}. Geen gebruikersgegevens.
export const Route = createFileRoute("/healthz")({
  server: {
    handlers: {
      GET: async () => {
        const { checkHealth } = await import("@/server/health.server");
        const { ok, status } = await checkHealth();
        return new Response(JSON.stringify({ ok }), {
          status,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
