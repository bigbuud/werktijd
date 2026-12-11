import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { logoutFn } from "@/server/api.functions";
import type { SessionUser } from "@/lib/types";

const linkClass =
  "rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
const activeClass = "bg-accent text-accent-foreground hover:bg-accent";

/** Klokje in een blauw vierkant: het merkteken van de app. */
export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg bg-primary text-primary-foreground ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </svg>
    </span>
  );
}

/** Scherm voor inloggen, 2FA-code en nieuw wachtwoord: merkpaneel links op breed scherm. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground md:flex">
        <div className="flex items-center gap-3">
          <Mark className="h-9 w-9 bg-primary-foreground/15 text-primary-foreground" />
          <span className="font-display text-xl font-semibold">Werktijd</span>
        </div>
        <div className="space-y-4">
          <p className="font-display text-4xl font-semibold leading-[1.1] tracking-tight">
            Je uren, verlof en fietsdagen op één plek.
          </p>
          <p className="max-w-sm text-primary-foreground/75">
            Zie meteen je overuren, hoeveel verlof en recup je nog hebt en wat je
            fietspremie is.
          </p>
        </div>
        <p className="text-sm text-primary-foreground/60">
          Je gegevens blijven van jou. De beheerder ziet nooit je uren.
        </p>
      </aside>
      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 md:hidden">
            <Mark />
            <span className="font-display text-xl font-semibold">Werktijd</span>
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
    await logoutFn();
    qc.clear();
    void navigate({ to: "/login" });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5">
          <span className="mr-4 flex items-center gap-2.5">
            <Mark />
            <span className="font-display text-lg font-semibold tracking-tight">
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
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
              {(user.displayName || user.email).trim().charAt(0).toUpperCase()}
            </span>
            {user.displayName}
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
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
