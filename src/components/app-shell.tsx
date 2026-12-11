import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { logoutFn } from "@/server/api.functions";
import type { SessionUser } from "@/lib/types";

const linkClass =
  "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground";
const activeClass = "bg-accent text-foreground";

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
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <span className="mr-4 text-lg font-semibold tracking-tight">
            Werktijd
          </span>
          <nav className="order-last flex w-full gap-1 md:order-none md:w-auto md:flex-1">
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
          <span className="ml-auto hidden text-sm text-muted-foreground sm:inline">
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
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
