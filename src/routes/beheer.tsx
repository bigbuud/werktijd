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
    <div className="max-w-3xl space-y-4">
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
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Naam</th>
                <th className="px-3 py-2">E-mail</th>
                <th className="px-3 py-2">Rol</th>
                <th className="px-3 py-2">2FA</th>
                <th className="px-3 py-2">Aangemaakt</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {(users.data ?? []).map((u) => (
                <tr key={u.id} className="border-t">
                  <td className="px-3 py-1.5">{u.displayName || "—"}</td>
                  <td className="px-3 py-1.5">{u.email}</td>
                  <td className="px-3 py-1.5">
                    {u.role === "admin" ? "Beheerder" : "Gebruiker"}
                  </td>
                  <td className="px-3 py-1.5">
                    {u.totpConfirmed ? "Ja" : "Nee"}
                  </td>
                  <td className="px-3 py-1.5">
                    {new Date(u.createdAt).toLocaleDateString("nl-BE")}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {u.id === selfId ? null : (
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            resetPassword(u.id, u.displayName || u.email)
                          }
                        >
                          Wachtwoord instellen
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => remove(u.id, u.displayName || u.email)}
                        >
                          Verwijderen
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
