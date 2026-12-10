import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/lib/data";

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
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const admin = useIsAdmin(userId);

  async function logout() {
    await supabase.auth.signOut();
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
          <nav className="flex flex-1 flex-wrap gap-1">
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
            {admin.data ? (
              <Link
                to="/beheer"
                className={linkClass}
                activeProps={{ className: activeClass }}
              >
                Beheer
              </Link>
            ) : null}
          </nav>
          <Button variant="outline" size="sm" onClick={logout}>
            Uitloggen
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
