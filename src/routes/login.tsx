import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { looksOffline } from "@/lib/offline";

import { AuthLayout } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SESSION_KEY } from "@/lib/auth";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password";
import { loginFn, registerFn, signupStateFn } from "@/server/api.functions";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { invite?: string | undefined } => ({
    invite: typeof s["invite"] === "string" ? s["invite"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Inloggen — Werktijd" },
      { name: "description", content: "Log in om je uren bij te houden." },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { invite } = Route.useSearch();
  // Registreren kan enkel met een uitnodiging, of zolang er nog geen enkel account is.
  const signup = useQuery({ queryKey: ["signup-state"], queryFn: () => signupStateFn() });
  const canRegister = Boolean(invite) || signup.data?.first === true;
  const [chosen, setMode] = useState<"in" | "up">(invite ? "up" : "in");
  const mode = canRegister ? chosen : "in";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      let needs2fa = false;
      if (mode === "up") {
        const problem = passwordProblem(password);
        if (problem) {
          toast.error(problem);
          return;
        }
        await registerFn({ data: { email, password, name, invite } });
      } else {
        needs2fa = (await loginFn({ data: { email, password } })).needs2fa;
      }
      // Weggooien (niet "invalidate"): op deze pagina is er geen actieve sessie-query, dus de oude
      // "niet ingelogd"-uitkomst zou blijven staan en /mfa meteen terug naar /login sturen.
      qc.removeQueries({ queryKey: SESSION_KEY });
      void navigate({ to: needs2fa ? "/mfa" : "/" });
    } catch (err) {
      if (await looksOffline(err)) {
        toast.error("Geen verbinding met de server. Inloggen kan pas als de server weer bereikbaar is.");
      } else {
        toast.error(err instanceof Error ? err.message : "Er ging iets mis");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <form
        onSubmit={submit}
        className="w-full space-y-4"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "in" ? "Hoi, welkom terug!" : "Account aanmaken"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "in"
              ? "Log in met je e-mailadres en wachtwoord."
              : "Vul je gegevens in en je kunt starten."}
          </p>
        </div>
        {mode === "up" ? (
          <div className="space-y-1.5">
            <Label htmlFor="name">Naam</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Wachtwoord</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            minLength={mode === "up" ? 12 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {mode === "up" ? (
            <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
          ) : null}
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {mode === "in" ? "Inloggen" : "Account aanmaken"}
        </Button>
        {canRegister ? (
          <button
            type="button"
            className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => setMode(mode === "in" ? "up" : "in")}
          >
            {mode === "in"
              ? "Nog geen account? Maak er een"
              : "Al een account? Log in"}
          </button>
        ) : null}
        {mode === "in" ? (
          <p className="text-center text-xs text-muted-foreground">
            Wachtwoord kwijt? Vraag de beheerder om een resetlink.
            {canRegister ? null : (
              <span className="mt-1 block">
                Nog geen account? Vraag de beheerder om een uitnodiging.
              </span>
            )}
          </p>
        ) : null}
      </form>
    </AuthLayout>
  );
}
