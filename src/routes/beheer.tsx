import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useRequireAal2 } from "@/lib/auth";
import {
  adminDeleteUserFn,
  adminListUsersFn,
  adminCreateResetLinkFn,
  adminCreateInviteFn,
  adminRevokeInvitesFn,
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

  const [link, setLink] = useState<{ label: string; url: string; hours: number } | null>(null);

  async function makeLink(id: string, label: string) {
    try {
      const r = await adminCreateResetLinkFn({ data: { id } });
      setLink({
        label,
        url: `${window.location.origin}/reset?token=${r.token}`,
        hours: r.hours,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Link maken mislukt");
    }
  }

  const [invite, setInvite] = useState<{ url: string; days: number } | null>(null);

  async function makeInvite() {
    try {
      const r = await adminCreateInviteFn();
      setInvite({ url: `${window.location.origin}/login?invite=${r.token}`, days: r.days });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Uitnodiging maken mislukt");
    }
  }

  async function revokeInvites() {
    if (!window.confirm("Alle nog niet gebruikte uitnodigingen ongeldig maken?")) return;
    try {
      const r = await adminRevokeInvitesFn();
      setInvite(null);
      toast.success(
        r.count === 1 ? "1 uitnodiging ingetrokken" : `${r.count} uitnodigingen ingetrokken`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Intrekken mislukt");
    }
  }

  async function copyInvite() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.url);
      toast.success("Link gekopieerd");
    } catch {
      toast.error("Kopiëren lukte niet; selecteer de link en kopieer zelf.");
    }
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success("Link gekopieerd");
    } catch {
      toast.error("Kopiëren lukte niet; selecteer de link en kopieer zelf.");
    }
  }

  return (
    <div className="max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Beheer</h1>
      <p className="text-sm text-muted-foreground">
        Je ziet hier alleen wie een account heeft. De uren, verlof en fietsdagen
        van collega’s zijn niet zichtbaar in de app. Vergeet een collega zijn
        wachtwoord, dan maak je hier een resetlink die je zelf doorgeeft. De
        link werkt één keer en kort. Heeft de collega 2FA aangezet, dan heb je
        met zo’n link nog steeds geen toegang tot zijn gegevens.
      </p>
      <section className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Een nieuw account aanmaken kan enkel met een uitnodiging. Elke link werkt één keer.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={makeInvite}>
            Uitnodigingslink maken
          </Button>
          <Button size="sm" variant="outline" onClick={revokeInvites}>
            Openstaande uitnodigingen intrekken
          </Button>
        </div>
        {invite ? (
          <div className="space-y-2 rounded-lg border border-primary/40 bg-card p-3 text-sm">
            <p className="text-muted-foreground">
              Geef deze link aan één collega. Hij werkt {invite.days} dagen en maar één keer.
            </p>
            <input
              readOnly
              aria-label="Uitnodigingslink"
              value={invite.url}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded border bg-background px-2 py-1 font-mono text-xs"
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={copyInvite}>
                Kopiëren
              </Button>
              <Button size="sm" variant="outline" onClick={() => setInvite(null)}>
                Sluiten
              </Button>
            </div>
          </div>
        ) : null}
      </section>
      {link ? (
        <div className="space-y-2 rounded-lg border border-primary/40 bg-card p-3 text-sm">
          <div className="font-medium">Resetlink voor {link.label}</div>
          <p className="text-muted-foreground">
            Geef deze link door (bv. via Teams of een berichtje). Hij werkt{" "}
            {link.hours} uur en maar één keer. Een nieuwe link maken maakt de
            vorige ongeldig.
          </p>
          <input
            readOnly
            value={link.url}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded border bg-background px-2 py-1 font-mono text-xs"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={copyLink}>
              Kopiëren
            </Button>
            <Button size="sm" variant="outline" onClick={() => setLink(null)}>
              Sluiten
            </Button>
          </div>
        </div>
      ) : null}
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
                        onClick={() => makeLink(u.id, label)}
                      >
                        Resetlink maken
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
