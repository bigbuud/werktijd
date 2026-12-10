import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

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
  const auth = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.session) {
      void navigate({ to: "/login" });
      return;
    }
    if (auth.aal2) {
      void navigate({ to: "/" });
      return;
    }
    if (started.current) return;
    started.current = true;
    void (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        toast.error(error.message);
        return;
      }
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        return;
      }
      // Een eerder, nooit bevestigd factor opruimen voor we een nieuwe maken.
      for (const f of data.all.filter((x) => x.status === "unverified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const enr = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Werktijd",
      });
      if (enr.error) {
        toast.error(enr.error.message);
        return;
      }
      setFactorId(enr.data.id);
      setQr(enr.data.totp.qr_code);
      setSecret(enr.data.totp.secret);
    })();
  }, [auth.loading, auth.session, auth.aal2, navigate]);

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    try {
      const ch = await supabase.auth.mfa.challenge({ factorId });
      if (ch.error) throw ch.error;
      const v = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.data.id,
        code: code.trim(),
      });
      if (v.error) throw v.error;
      void navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Code onjuist");
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  if (auth.loading || !factorId)
    return <FullPageMessage>Laden…</FullPageMessage>;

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
            {qr
              ? "Scan de QR-code met een authenticator-app (bv. Google Authenticator, Aegis of Microsoft Authenticator) en geef de code in."
              : "Geef de 6-cijferige code uit je authenticator-app in."}
          </p>
        </div>
        {qr ? (
          <div className="space-y-2">
            <img
              src={qr}
              alt="QR-code voor 2FA"
              className="mx-auto h-44 w-44 rounded bg-white p-2"
            />
            {secret ? (
              <p className="break-all text-center text-xs text-muted-foreground">
                Lukt scannen niet? Sleutel:{" "}
                <span className="font-mono">{secret}</span>
              </p>
            ) : null}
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
          onClick={async () => {
            await supabase.auth.signOut();
            void navigate({ to: "/login" });
          }}
        >
          Uitloggen
        </button>
      </form>
    </div>
  );
}
