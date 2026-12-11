import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SESSION_KEY, useSession } from "@/lib/auth";
import {
  logoutFn,
  startTotpSetupFn,
  verifyTotpFn,
} from "@/server/api.functions";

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
  const started = useRef(false);
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const info = session.data;
  const needsSetup = !!info && !info.user.totpConfirmed;

  useEffect(() => {
    if (session.isLoading) return;
    if (!info) {
      void navigate({ to: "/login" });
      return;
    }
    if (info.aal2) {
      void navigate({ to: "/" });
      return;
    }
    if (needsSetup && !started.current) {
      started.current = true;
      startTotpSetupFn()
        .then(setSetup)
        .catch((err: unknown) =>
          toast.error(err instanceof Error ? err.message : "Starten mislukt"),
        );
    }
  }, [session.isLoading, info, needsSetup, navigate]);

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
    await logoutFn();
    qc.clear();
    void navigate({ to: "/login" });
  }

  if (session.isLoading || !info || (needsSetup && !setup)) {
    return <FullPageMessage>Laden…</FullPageMessage>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <form
        onSubmit={verify}
        className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6 shadow-sm"
      >
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Tweestapsverificatie
          </h1>
          <p className="text-sm text-muted-foreground">
            {setup
              ? "Scan de QR-code met een authenticator-app (bv. Google Authenticator, Aegis of Microsoft Authenticator) en geef de code in."
              : "Geef de 6-cijferige code uit je authenticator-app in."}
          </p>
        </div>
        {setup ? (
          <div className="space-y-2">
            <img
              src={setup.qr}
              alt="QR-code voor 2FA"
              className="mx-auto h-44 w-44 rounded bg-white p-2"
            />
            <p className="break-all text-center text-xs text-muted-foreground">
              Lukt scannen niet? Sleutel:{" "}
              <span className="font-mono">{setup.secret}</span>
            </p>
          </div>
        ) : null}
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
    </div>
  );
}
