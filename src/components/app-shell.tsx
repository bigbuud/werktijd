import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";

import { LeaveTodayDialog } from "@/components/leave-today-dialog";
import { Button } from "@/components/ui/button";
import {
  cacheDel,
  isConfirmed,
  clearLocalCaches,
  getOfflineState,
  refreshPending,
  syncNow,
  useOfflineState,
} from "@/lib/offline";
import { SESSION_KEY } from "@/lib/auth";
import { GO_TODAY_EVENT } from "@/lib/navigation";
import { resetStartRedirect } from "@/lib/start-page";
import { logoutFn, saveEntryFn } from "@/server/api.functions";
import type { SessionUser } from "@/lib/types";

const linkClass =
  "rounded-full px-4 py-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";
const activeClass = "bg-accent text-accent-foreground hover:bg-accent";

/** Het merkteken: klok met vork en mes als wijzers (vereenvoudigd uit het logo). */
export function Mark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 ${className}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="64" height="64" rx="18" fill="#0f2a17" />
        <g fill="none" stroke="#e6c22e" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="32" r="25" strokeWidth="3" />
          <path d="M44 44L27 27" strokeWidth="3.4" />
          <path d="M29.8 24.2L24.2 29.8" strokeWidth="2.4" />
          <path d="M29.8 24.2L24.9 19.3M27 27L22 22M24.2 29.8L19.3 24.9" strokeWidth="2.2" />
          <path d="M20 44L35 29" strokeWidth="3.4" />
        </g>
        <path d="M34 31L47 16 49 18 38 33Z" fill="#e6c22e" />
        <circle cx="32" cy="32" r="2.6" fill="#0f2a17" stroke="#e6c22e" strokeWidth="1.6" />
      </svg>
    </span>
  );
}

/** Scherm voor inloggen, 2FA-code en nieuw wachtwoord: merkpaneel links op breed scherm. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-panel p-10 text-panel-foreground md:flex">
        {/* grote klokring als decor, zoals in het logo */}
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-24 -right-24 h-[30rem] w-[30rem] text-sun opacity-20" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
          <circle cx="100" cy="100" r="92" />
          <circle cx="100" cy="100" r="74" strokeDasharray="2 10" strokeLinecap="round" />
          <path d="M100 100L100 40M100 100L148 124" strokeLinecap="round" strokeWidth="6" />
        </svg>
        <div className="relative flex items-center gap-3">
          <Mark className="h-11 w-11" />
          <span className="font-display text-2xl">Werktijd</span>
        </div>
        <div className="relative space-y-4">
          <p className="font-display text-5xl leading-[1.05]">
            Tik je uren in, Werktijd telt mee.
          </p>
          <p className="max-w-sm text-lg text-panel-foreground/80">
            Overuren, verlof, recup en je fietspremie: je ziet meteen hoe je
            ervoor staat.
          </p>
        </div>
        <p className="relative text-sm text-panel-foreground/70">
          Je gegevens blijven van jou. De beheerder kijkt niet mee.
        </p>
      </aside>
      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 md:hidden">
            <Mark />
            <span className="font-display text-xl">Werktijd</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function FullPageMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();

  async function logout() {
    try {
      await logoutFn();
    } catch {
      toast.error("Je hebt geen verbinding met de server. Uitloggen lukt pas als die terug is.");
      return;
    }
    clearLocalCaches();
    qc.clear();
    resetStartRedirect();
    void navigate({ to: "/login" });
  }

  // Wijzigingen die tijdens een storing bewaard zijn, doorsturen zodra de server weer bereikbaar is.
  useEffect(() => {
    refreshPending(user.id);
    async function run() {
      const r = await syncNow(user.id, async (i) => {
        const res = await saveEntryFn({ data: i });
        if (!isConfirmed(res)) throw new TypeError("Geen bevestiging van de server");
        return res;
      });
      if (!r) return;
      if (r.loginNeeded) {
        // De server kent deze sessie niet meer: opnieuw inloggen. De wachtende wijzigingen blijven bewaard
        // en worden na het inloggen automatisch doorgestuurd.
        cacheDel("session");
        qc.removeQueries({ queryKey: SESSION_KEY });
        toast.error("Je bent uitgelogd. Log opnieuw in: je wachtende wijzigingen blijven bewaard en worden dan doorgestuurd.");
        void navigate({ to: "/login" });
        return;
      }
      if (r.sent > 0 || r.recovered) void qc.invalidateQueries();
      if (r.sent > 0)
        toast.success(
          r.sent === 1
            ? "Weer verbonden: 1 wijziging doorgestuurd."
            : `Weer verbonden: ${r.sent} wijzigingen doorgestuurd.`,
        );
      if (r.dropped > 0)
        toast.error(`${r.dropped} wijziging(en) werden door de server geweigerd en zijn niet bewaard.`);
    }
    void run();
    const timer = setInterval(() => {
      const st = getOfflineState();
      if (st.offline || st.pending > 0) void run();
    }, 15000);
    const wake = () => {
      if (document.visibilityState === "visible") void run();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [user.id, qc, navigate]);
  const net = useOfflineState();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b-2 border-border bg-background/90 backdrop-blur">
        {net.offline || net.pending > 0 ? (
          <div
            role="status"
            className="bg-sun px-4 py-1.5 text-center text-xs font-semibold text-sun-foreground"
          >
            {net.offline
              ? `Geen verbinding met de server. Wat je invult blijft op dit toestel bewaard en wordt later doorgestuurd${
                  net.pending > 0 ? ` (${net.pending} wachtend)` : ""
                }.`
              : `Bezig met doorsturen van ${net.pending} wijziging${net.pending === 1 ? "" : "en"}…`}
          </div>
        ) : null}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5">
          <span className="mr-4 flex items-center gap-2.5">
            <Mark />
            <span className="font-display text-xl">
              Werktijd
            </span>
          </span>
          <nav className="order-last -mx-1 flex w-full gap-1 pb-1 md:order-none md:mx-0 md:w-auto md:flex-1 md:pb-0">
            <Link
              to="/"
              className={linkClass}
              activeProps={{ className: activeClass }}
              activeOptions={{ exact: true }}
            >
              Prikken
            </Link>
            <Link
              to="/dagen"
              // Anders zet de router de pagina terug bovenaan of op de oude stand; Dagen scrollt zelf naar vandaag.
              resetScroll={false}
              onClick={() => window.dispatchEvent(new Event(GO_TODAY_EVENT))}
              className={linkClass}
              activeProps={{ className: activeClass }}
            >
              Dagen
            </Link>
            <Link
              to="/instellingen"
              className={linkClass}
              activeProps={{ className: activeClass }}
            >
              Instellingen
            </Link>
            {user.role === "admin" ? (
              <Link
                to="/beheer"
                className={linkClass}
                activeProps={{ className: activeClass }}
              >
                Beheer
              </Link>
            ) : null}
          </nav>
          <span className="ml-auto hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sun text-sm font-bold text-sun-foreground">
              {(user.displayName || user.email).trim().charAt(0).toUpperCase()}
            </span>
            Hoi {(user.displayName || user.email).trim().split(/\s+/)[0]}!
          </span>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto sm:ml-0"
            onClick={logout}
          >
            Uitloggen
          </Button>
        </div>
        {/* Plek voor een kleine samenvatting (gsm en pc); de dagenpagina vult die in. */}
        <div id="header-summary" />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      <LeaveTodayDialog userId={user.id} />
    </div>
  );
}
