import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password";
import { resetPasswordFn } from "@/server/api.functions";

export const Route = createFileRoute("/reset")({
  validateSearch: (s: Record<string, unknown>): { token?: string | undefined } => ({
    token: typeof s["token"] === "string" ? s["token"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Nieuw wachtwoord — Werktijd" },
      { name: "description", content: "Kies een nieuw wachtwoord." },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(pw);
    if (problem) return void toast.error(problem);
    if (pw !== pw2) return void toast.error("De twee wachtwoorden zijn niet gelijk.");
    setBusy(true);
    try {
      await resetPasswordFn({ data: { token: token ?? "", password: pw } });
      setDone(true);
      // De token uit de adresbalk en de geschiedenis halen.
      void navigate({ to: "/reset", search: {}, replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Wijzigen mislukt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">Nieuw wachtwoord</h1>
        {done ? (
          <>
            <p className="text-sm text-muted-foreground">
              Je wachtwoord is gewijzigd. Je kunt nu inloggen. Heb je 2FA aanstaan,
              dan blijft de code uit je authenticator-app nodig.
            </p>
            <Button asChild className="w-full">
              <Link to="/login">Naar inloggen</Link>
            </Button>
          </>
        ) : !token ? (
          <p className="text-sm text-muted-foreground">
            Deze pagina werkt enkel met de link die je van de beheerder kreeg.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pw">Nieuw wachtwoord</Label>
              <Input
                id="pw"
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw2">Herhaal wachtwoord</Label>
              <Input
                id="pw2"
                type="password"
                autoComplete="new-password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              Wachtwoord opslaan
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
