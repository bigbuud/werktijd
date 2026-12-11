import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SESSION_KEY, useRequireAal2 } from "@/lib/auth";
import { toCsv } from "@/lib/calc";
import { useProfile } from "@/lib/data";
import { formatHM, parseHM } from "@/lib/dates";
import {
  changePasswordFn,
  deleteOwnAccountFn,
  exportEntriesFn,
  updateProfileFn,
} from "@/server/api.functions";

export const Route = createFileRoute("/instellingen")({
  head: () => ({
    meta: [
      { title: "Instellingen — Werktijd" },
      {
        name: "description",
        content:
          "Werkritme, verlof, fietsvergoeding en download van je gegevens.",
      },
    ],
  }),
  component: InstellingenPage,
});

function InstellingenPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.user)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell user={auth.user}>
      <Instellingen userId={auth.user.id} />
    </AppShell>
  );
}

function Instellingen({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const profile = useProfile(userId);
  const [name, setName] = useState("");
  const [week, setWeek] = useState<40 | 38>(40);
  const [leave, setLeave] = useState("");
  const [carry, setCarry] = useState("0:00");
  const [km, setKm] = useState("");
  const [rate, setRate] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = profile.data;
    if (!p) return;
    setName(p.displayName);
    setWeek(p.dailyMinutes === 456 ? 38 : 40);
    setLeave(String(p.leaveDays));
    setCarry(formatHM(p.carryOverMinutes));
    setKm(String(p.bikeKmOneWay));
    setRate(String(p.bikeRate));
  }, [profile.data]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const carryMin = parseHM(carry);
    const leaveN = Number(leave.replace(",", "."));
    const kmN = Number(km.replace(",", "."));
    const rateN = Number(rate.replace(",", "."));
    if (carryMin === null)
      return void toast.error("Overdracht moet er zo uitzien: 1:30 of -0:45");
    if ([leaveN, kmN, rateN].some((n) => Number.isNaN(n) || n < 0))
      return void toast.error("Controleer de getallen");
    setBusy(true);
    try {
      // De server zet bij 40u: 8u/dag + 12 recupdagen, bij 38u: 7u36/dag + geen recup.
      await updateProfileFn({
        data: {
          displayName: name,
          weekHours: week,
          leaveDays: leaveN,
          carryOverMinutes: carryMin,
          bikeKmOneWay: kmN,
          bikeRate: rateN,
        },
      });
      toast.success("Instellingen bewaard");
      void qc.invalidateQueries({ queryKey: ["profile", userId] });
      void qc.invalidateQueries({ queryKey: SESSION_KEY });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bewaren mislukt");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const p = profile.data;
    if (!p) return;
    let data;
    try {
      data = await exportEntriesFn();
    } catch (err) {
      return void toast.error(
        err instanceof Error ? err.message : "Downloaden mislukt",
      );
    }
    // BOM zodat Excel de accenten goed leest; ';' als scheidingsteken voor Belgische instellingen.
    const blob = new Blob(["﻿", toCsv(data, p.dailyMinutes)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "werktijd-gegevens.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (profile.isLoading)
    return <div className="text-sm text-muted-foreground">Laden…</div>;

  return (
    <div className="max-w-xl space-y-8">
      <form onSubmit={save} className="space-y-5">
        <h1 className="text-xl font-semibold tracking-tight">Instellingen</h1>

        <div className="space-y-1.5">
          <Label htmlFor="name">Naam</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="week">Werkritme</Label>
          <select
            id="week"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={week}
            onChange={(e) => setWeek(Number(e.target.value) as 40 | 38)}
          >
            <option value={40}>40-urenweek (8u per dag, 12 recupdagen)</option>
            <option value={38}>38-urenweek (7u36 per dag, geen recup)</option>
          </select>
          <p className="text-xs text-muted-foreground">
            Recup bestaat alleen voor wie een 40-urenweek werkt.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="leave">Verlofdagen per jaar</Label>
          <Input
            id="leave"
            inputMode="decimal"
            value={leave}
            onChange={(e) => setLeave(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Het aantal hangt af van je leeftijd; geef je eigen aantal in.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="carry">Overdracht vorig jaar (uren:minuten)</Label>
          <Input
            id="carry"
            value={carry}
            onChange={(e) => setCarry(e.target.value)}
            placeholder="0:00"
          />
          <p className="text-xs text-muted-foreground">
            Overuren als 1:30, tekort als -0:45.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="km">Fietsen: km enkele rit</Label>
            <Input
              id="km"
              inputMode="decimal"
              value={km}
              onChange={(e) => setKm(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rate">Vergoeding per km (€)</Label>
            <Input
              id="rate"
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </div>
        </div>

        <Button type="submit" disabled={busy}>
          Bewaren
        </Button>
      </form>

      <section className="space-y-2 border-t pt-6">
        <h2 className="text-lg font-semibold">Mijn gegevens</h2>
        <p className="text-sm text-muted-foreground">
          Download al je ingevoerde dagen als CSV (opent in Excel).
        </p>
        <Button variant="outline" onClick={download}>
          Download CSV
        </Button>
      </section>

      <PasswordSection />
      <DeleteAccountSection />
    </div>
  );
}

function PasswordSection() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await changePasswordFn({ data: { current, next } });
      toast.success("Wachtwoord gewijzigd");
      setCurrent("");
      setNext("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Wijzigen mislukt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">Wachtwoord wijzigen</h2>
      <div className="space-y-1.5">
        <Label htmlFor="cur">Huidig wachtwoord</Label>
        <Input
          id="cur"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new">Nieuw wachtwoord (minstens 10 tekens)</Label>
        <Input
          id="new"
          type="password"
          autoComplete="new-password"
          minLength={10}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
      </div>
      <Button type="submit" variant="outline" disabled={busy}>
        Wijzigen
      </Button>
    </form>
  );
}

function DeleteAccountSection() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (
      !window.confirm(
        "Je account en al je gegevens worden definitief verwijderd. Doorgaan?",
      )
    )
      return;
    setBusy(true);
    try {
      await deleteOwnAccountFn({ data: { password } });
      qc.clear();
      void navigate({ to: "/login" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verwijderen mislukt");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">Mijn account verwijderen</h2>
      <p className="text-sm text-muted-foreground">
        Verwijdert je account en al je ingevoerde dagen. Download eerst je
        gegevens als je ze wilt bewaren.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="delpw">Wachtwoord ter bevestiging</Label>
        <Input
          id="delpw"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <Button type="submit" variant="destructive" disabled={busy}>
        Account verwijderen
      </Button>
    </form>
  );
}
