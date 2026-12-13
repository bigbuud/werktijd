/* Werktijd service worker: de app (pagina's en bestanden) bewaren zodat ze ook opent als de server uit staat.
   Gegevens van gebruikers gaan nooit door deze cache: serverfuncties en alles met ?ping gaan altijd rechtstreeks naar het netwerk. */
const VERSION = "v4";
const ASSETS = `werktijd-assets-${VERSION}`;
const PAGES = `werktijd-pages-${VERSION}`;
const STATIC = `werktijd-static-${VERSION}`;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(precache(["/"]));
});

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

// Bewaart een bestand en alles waar het naar verwijst (scripts, stijlen, lettertypes), zodat de hele app offline kan.
async function precache(urls) {
  const seen = new Set();
  const queue = [...urls];
  while (queue.length && seen.size < 200) {
    const url = queue.shift();
    if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//") || seen.has(url)) continue;
    seen.add(url);
    const isAsset = url.startsWith("/assets/");
    const cache = await caches.open(isAsset ? ASSETS : PAGES);
    let res = await cache.match(url);
    try {
      if (!res) {
        const fresh = await fetch(url, { credentials: "same-origin" });
        if (!fresh.ok || fresh.redirected) continue;
        await cache.put(url, fresh.clone());
        res = fresh;
      } else if (!isAsset) {
        continue;
      }
      const type = res.headers.get("content-type") || "";
      if (/html|javascript|css/.test(type)) {
        const text = await res.clone().text();
        for (const m of text.matchAll(/\/?assets\/[\w.-]+\.(?:js|css|woff2)/g)) {
          queue.push(m[0].startsWith("/") ? m[0] : "/" + m[0]);
        }
        if (/javascript|css/.test(type)) {
          for (const m of text.matchAll(/["'(]\.\/([\w.-]+\.(?:js|css|woff2))/g)) queue.push("/assets/" + m[1]);
        }
      }
    } catch {
      /* offline: later opnieuw */
    }
  }
}

// De pagina geeft door wat ze al geladen heeft, zodat dat meteen offline beschikbaar is.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "skip") {
    self.skipWaiting();
    return;
  }
  if (!event.data || event.data.type !== "cache") return;
  event.waitUntil(precache(event.data.urls || []));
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
  if (/\.(svg|png|jpg|ico|webmanifest)$/.test(url.pathname)) {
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
