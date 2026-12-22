import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { InstallPrompt } from "@/components/install-prompt";
import { Toaster } from "@/components/ui/sonner";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error }: ErrorComponentProps) {
  console.error(error);
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const btn =
    "inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-medium transition-colors";

  // Alles op dit toestel wissen (offline-kopie en service worker) en vers laden: werkt alleen met verbinding.
  async function fresh() {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations();
      await Promise.all((regs ?? []).map((r) => r.unregister()));
      for (const k of await caches.keys()) await caches.delete(k);
    } catch {
      /* negeren */
    }
    location.reload();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
          Deze pagina kon niet laden
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Er ging iets mis. Probeer de pagina opnieuw te laden. Lukt dat niet, dan kun je de offline-kopie
          verversen (daarvoor heb je verbinding nodig).
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => location.reload()}
            className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}
          >
            Opnieuw laden
          </button>
          <button
            onClick={() => void fresh()}
            className={`${btn} border border-input bg-background text-foreground hover:bg-accent`}
          >
            Offline-kopie verversen
          </button>
        </div>
        <p className="mt-6 break-words text-xs text-muted-foreground/70">{detail}</p>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Werktijd" },
      { name: "theme-color", content: "#0d2b17" },
      { name: "description", content: "Urenregistratie met overuren, verlof, recup en fietspremie." },
      { property: "og:title", content: "Werktijd" },
      { property: "og:description", content: "Urenregistratie met overuren, verlof, recup en fietspremie." },
      { property: "og:type", content: "website" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=2" },
      { rel: "manifest", href: "/site.webmanifest?v=2" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="nl" suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* Zet de donkere weergave vóór de eerste tekening, zodat er geen lichte flits is. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Service worker: bewaart de app op dit toestel, zodat ze ook opent als de server uit staat.
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    async function start() {
      // De versie in de URL zorgt dat een eerder door Cloudflare bewaarde kopie niet meer gebruikt wordt.
      const reg = await navigator.serviceWorker.register("/sw.js?v=4", { updateViaCache: "none" });
      // Staat er nog een oudere versie actief, dan eerst de overgang naar de nieuwe afwachten
      // (een bericht naar de oude versie zou die juist wakker houden).
      const next = reg.installing ?? reg.waiting;
      if (next && next.state !== "activated") {
        next.postMessage({ type: "skip" });
        await new Promise<void>((done) => {
          const t = setTimeout(done, 10000);
          next.addEventListener("statechange", () => {
            if (next.state === "activated" || next.state === "redundant") {
              clearTimeout(t);
              done();
            }
          });
        });
      }
      const ready = await navigator.serviceWorker.ready;
      // Alles wat deze pagina al geladen heeft, meteen laten bewaren (anders pas bij het volgende bezoek).
      const urls = performance
        .getEntriesByType("resource")
        .map((e) => new URL(e.name))
        .filter((u) => u.origin === location.origin && u.pathname.startsWith("/assets/"))
        .map((u) => u.pathname);
      ready.active?.postMessage({
        type: "cache",
        urls: ["/", ...urls, ...(location.pathname === "/" ? [] : [location.pathname])],
      });
    }
    void start().catch(() => undefined);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster richColors />
      <InstallPrompt />
    </QueryClientProvider>
  );
}
