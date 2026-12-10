import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useRequireAal2 } from "@/lib/auth";
import { toCsv } from "@/lib/calc";
import { useProfile } from "@/lib/data";
import { formatHM, parseHM } from "@/lib/dates";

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
  if (!auth.ready || !auth.session)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell userId={auth.session.user.id}>
      <Instellingen userId={auth.session.user.id} />
    </AppShell>
  );
}

// 38u-week = 7u36 per dag, 40u-week = 8u per dag.
const SCHEDULES = [
  { weekHours: 40, daily: 480, recup: 12 },
  { weekHours: 38, daily: 456, recup: 0 },
] as const;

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
    setName(p.display_name);
    setWeek(Number(p.daily_minutes) === 456 ? 38 : 40);
    setLeave(String(p.leave_days));
    setCarry(formatHM(Number(p.carry_over_minutes)));
    setKm(String(p.bike_km_one_way));
    setRate(String(p.bike_rate));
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
    const sched = SCHEDULES.find((s) => s.weekHours === week)!;
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: name.trim(),
        daily_minutes: sched.daily,
        // Recup (12 dagen) enkel voor de 40-urenweek.
        recup_days: sched.recup,
        leave_days: leaveN,
        carry_over_minutes: carryMin,
        bike_km_one_way: kmN,
        bike_rate: rateN,
      })
      .eq("id", userId);
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast.success("Instellingen bewaard");
    void qc.invalidateQueries({ queryKey: ["profile", userId] });
  }

  async function download() {
    const p = profile.data;
    if (!p) return;
    const { data, error } = await supabase
      .from("entries")
      .select("*")
      .order("date");
    if (error) return void toast.error(error.message);
    // BOM zodat Excel de accenten goed leest; ';' als scheidingsteken voor Belgische instellingen.
    const blob = new Blob(["﻿", toCsv(data, Number(p.daily_minutes))], {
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
    </div>
  );
}
