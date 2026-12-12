import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AuthLayout, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SESSION_KEY, useSession } from "@/lib/auth";
import { clearLocalCaches } from "@/lib/offline";
import { logoutFn, verifyTotpFn } from "@/server/api.functions";

export const Route = createFileRoute("/mfa")({
  head: () => ({
    meta: [
      { title: "Tweestapsverificatie — Werktijd" },
      { name: "description", content: "Bevestig je 2FA-code." },
    ],
  }),
  component: MfaPage,
});

function MfaPage() {
  const session = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const info = session.data;

  useEffect(() => {
    if (session.isLoading) return;
    if (!info) void navigate({ to: "/login" });
    else if (info.aal2) void navigate({ to: "/" });
  }, [session.isLoading, info, navigate]);

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await verifyTotpFn({ data: { code } });
      await qc.invalidateQueries({ queryKey: SESSION_KEY });
      void navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Code onjuist");
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    try {
      await logoutFn();
    } catch {
      /* geen verbinding: toch terug naar het inlogscherm */
    }
    clearLocalCaches();
    qc.clear();
    void navigate({ to: "/login" });
  }

  if (session.isLoading || !info) {
    return <FullPageMessage>Laden…</FullPageMessage>;
  }

  return (
    <AuthLayout>
      <form
        onSubmit={verify}
        className="w-full space-y-4"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Tweestapsverificatie
          </h1>
          <p className="text-sm text-muted-foreground">
            Geef de 6-cijferige code uit je authenticator-app in.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="code">Code</Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            required
          />
        </div>
        <Button
          type="submit"
          className="w-full"
          disabled={busy || code.length !== 6}
        >
          Bevestigen
        </Button>
        <button
          type="button"
          className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          onClick={cancel}
        >
          Uitloggen
        </button>
      </form>
    </AuthLayout>
  );
}
