/* Werktijd service worker: de app (pagina's en bestanden) bewaren zodat ze ook opent als de server uit staat.
   Gegevens van gebruikers gaan nooit door deze cache: serverfuncties en alles met ?ping gaan altijd rechtstreeks naar het netwerk. */
const VERSION = "v3";
const ASSETS = `werktijd-assets-${VERSION}`;
const PAGES = `werktijd-pages-${VERSION}`;
const STATIC = `werktijd-static-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        if (![ASSETS, PAGES, STATIC].includes(k)) await caches.delete(k);
      }
      await self.clients.claim();
    })(),
  );
});

// De pagina geeft door wat ze al geladen heeft, zodat dat meteen offline beschikbaar is.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "skip") {
    self.skipWaiting();
    return;
  }
  if (!event.data || event.data.type !== "cache") return;
  event.waitUntil(
    (async () => {
      for (const url of event.data.urls || []) {
        if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) continue;
        const isAsset = url.startsWith("/assets/");
        const cache = await caches.open(isAsset ? ASSETS : PAGES);
        if (await cache.match(url)) continue;
        try {
          const res = await fetch(url, { credentials: "same-origin" });
          if (res.ok && !res.redirected) await cache.put(url, res);
        } catch {
          /* offline: later opnieuw */
        }
      }
    })(),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Gegevens en verbindingstest: altijd live.
  if (url.pathname.startsWith("/_serverFn") || url.searchParams.has("ping")) return;

  if (url.pathname.startsWith("/assets/")) {
    // Bestanden met een hash in de naam veranderen nooit: eerst de kopie, anders ophalen en bewaren.
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate") {
    // Pagina's: eerst de server (max. 4 s), anders de bewaarde kopie. Nooit pagina's met een ?token bewaren.
    const cacheable = !url.search && url.pathname !== "/reset";
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        try {
          const res = await Promise.race([fetch(req), timeout(4000)]);
          // Een tussenserver (bv. Cloudflare) antwoordt met 502/503/504/52x als de app zelf uit staat:
          // dat is geen pagina van ons, dus val terug op de bewaarde kopie.
          if (res.status >= 500) throw new Error("server onbereikbaar");
          if (res.ok && !res.redirected && cacheable) cache.put(url.pathname, res.clone());
          return res;
        } catch {
          return (
            (await cache.match(url.pathname)) ||
            (await cache.match("/")) ||
            new Response("Geen verbinding en de app is nog niet op dit toestel bewaard.", {
              status: 503,
              headers: { "content-type": "text/plain; charset=utf-8" },
            })
          );
        }
      })(),
    );
    return;
  }

  // Icoontjes en manifest: de bewaarde kopie meteen tonen en op de achtergrond verversen.
  if (/\.(svg|png|ico|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || fresh;
      }),
    );
  }
});
