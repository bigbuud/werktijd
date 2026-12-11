import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useRequireAal2 } from "@/lib/auth";
import {
  adminDeleteUserFn,
  adminListUsersFn,
  adminResetPasswordFn,
} from "@/server/api.functions";

// Kolommen op breed scherm: naam, e-mail, rol, 2FA, aangemaakt, knoppen.
const GRID = "md:grid-cols-[1fr_1.4fr_6.5rem_3.5rem_6.5rem_17rem]";

export const Route = createFileRoute("/beheer")({
  head: () => ({
    meta: [
      { title: "Beheer — Werktijd" },
      { name: "description", content: "Overzicht van accounts." },
    ],
  }),
  component: BeheerPage,
});

function BeheerPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.user)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell user={auth.user}>
      {auth.user.role === "admin" ? (
        <Beheer selfId={auth.user.id} />
      ) : (
        <div className="text-sm text-muted-foreground">Geen toegang.</div>
      )}
    </AppShell>
  );
}

function Beheer({ selfId }: { selfId: string }) {
  const qc = useQueryClient();
  const users = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminListUsersFn(),
  });

  async function remove(id: string, label: string) {
    if (
      !window.confirm(
        `Account van ${label} en al zijn/haar gegevens definitief verwijderen?`,
      )
    )
      return;
    try {
      await adminDeleteUserFn({ data: { id } });
      void qc.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verwijderen mislukt");
    }
  }

  async function resetPassword(id: string, label: string) {
    const pw = window.prompt(
      `Nieuw tijdelijk wachtwoord voor ${label} (minstens 10 tekens). Geef het door aan je collega; die kan het daarna zelf wijzigen in Instellingen.`,
    );
    if (!pw) return;
    try {
      await adminResetPasswordFn({ data: { id, password: pw } });
      toast.success(`Wachtwoord van ${label} is ingesteld.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Instellen mislukt");
    }
  }

  return (
    <div className="max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Beheer</h1>
      <p className="text-sm text-muted-foreground">
        Je ziet hier alleen wie een account heeft. De uren, verlof en fietsdagen
        van collega’s zijn niet zichtbaar in de app. Vergeet een collega zijn
        wachtwoord, dan stel je hier een nieuw in; zonder zijn authenticator-app
        kom je daarmee nooit in zijn gegevens.
      </p>
      {users.isLoading ? (
        <div className="text-sm text-muted-foreground">Laden…</div>
      ) : users.error ? (
        <div className="text-sm text-destructive">Laden mislukt.</div>
      ) : (
        <div className="space-y-2 md:space-y-0 md:divide-y md:overflow-hidden md:rounded-lg md:border">
          <div
            className={`hidden gap-x-3 bg-muted/50 px-3 py-2 text-xs uppercase tracking-wide text-muted-foreground md:grid ${GRID}`}
          >
            <div>Naam</div>
            <div>E-mail</div>
            <div>Rol</div>
            <div>2FA</div>
            <div>Aangemaakt</div>
            <div />
          </div>
          {(users.data ?? []).map((u) => {
            const label = u.displayName || u.email;
            const role = u.role === "admin" ? "Beheerder" : "Gebruiker";
            const created = new Date(u.createdAt).toLocaleDateString("nl-BE");
            return (
              <div
                key={u.id}
                className={`grid gap-x-3 gap-y-1 rounded-lg border bg-card p-3 text-sm md:items-center md:rounded-none md:border-0 md:bg-transparent md:py-2 ${GRID}`}
              >
                <div className="text-base font-semibold md:text-sm md:font-medium">
                  {u.displayName || "—"}
                </div>
                <div className="break-all text-muted-foreground md:text-foreground">
                  {u.email}
                </div>
                {/* gsm: één regel; computer: aparte kolommen */}
                <div className="text-xs text-muted-foreground md:hidden">
                  {role} · 2FA {u.totpConfirmed ? "aan" : "uit"} · aangemaakt{" "}
                  {created}
                </div>
                <div className="hidden md:block">{role}</div>
                <div className="hidden md:block">
                  {u.totpConfirmed ? "Ja" : "Nee"}
                </div>
                <div className="hidden md:block">{created}</div>
                <div className="mt-1 flex flex-wrap gap-2 md:mt-0 md:justify-end">
                  {u.id === selfId ? null : (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => resetPassword(u.id, label)}
                      >
                        Wachtwoord instellen
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => remove(u.id, label)}
                      >
                        Verwijderen
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
