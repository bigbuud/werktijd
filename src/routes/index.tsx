import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LogIn, LogOut, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { BeachBanner } from "@/components/beach-banner";
import { BirdScene } from "@/components/bird-scene";
import { DagQuote } from "@/components/dag-quote";
import { useWeather, WeatherLine } from "@/components/weather-line";
import { fmtDuration, workedMinutes } from "@/lib/calc";
import { useProfile, useYearEntries } from "@/lib/data";
import { formatHM, isWeekendDate, isoDate, nowHM } from "@/lib/dates";
import { useRequireAal2 } from "@/lib/auth";
import {
  applyPrik,
  countedStart,
  EARLIEST_START,
  runningMinutes,
  phaseOf,
  type PrikAction,
} from "@/lib/prik";
import { skyFor } from "@/lib/sky";
import { Button } from "@/components/ui/button";
import { saveDay } from "@/lib/save-day";
import { takeStartRedirect } from "@/lib/start-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Prikken — Werktijd" },
      {
        name: "description",
        content: "Prik je in of uit met één tik, ook vanuit de auto of aan de deur.",
      },
    ],
  }),
  component: PrikPage,
});

function PrikPage() {
  const auth = useRequireAal2();
  const navigate = useNavigate();
  // Wie Dagen als startpagina koos, wordt bij het openen van de app (of na inloggen) doorgestuurd.
  const toDagen = useRef<boolean | null>(null);
  if (auth.ready && auth.user && toDagen.current === null) {
    toDagen.current = takeStartRedirect() === "dagen";
  }
  const redirect = toDagen.current === true;
  useEffect(() => {
    if (redirect) void navigate({ to: "/dagen", replace: true, resetScroll: false });
  }, [redirect, navigate]);
  if (!auth.ready || !auth.user || redirect)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell user={auth.user}>
      <Prikken userId={auth.user.id} />
    </AppShell>
  );
}

const tinOf = (e: { time_in: string | null }) => e.time_in?.slice(0, 5) ?? "…";
const toutOf = (e: { time_out: string | null }) => e.time_out?.slice(0, 5) ?? "";

const longDate = new Intl.DateTimeFormat("nl-BE", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

function Prikken({ userId }: { userId: string }) {
  const qc = useQueryClient();
  // De klok loopt mee; ook over middernacht heen verschuift "vandaag" zo vanzelf.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10000);
    const wake = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  const today = isoDate(now);
  const clock = nowHM(now);
  const profile = useProfile(userId);
  const weather = useWeather();
  const entries = useYearEntries(userId, now.getFullYear());
  const entry = entries.data?.find((e) => e.date === today);
  const phase = phaseOf(entry);

  // Dubbele tikken vangen we op, zodat één druk nooit twee keer wordt weggeschreven.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  // Telt op bij elke geslaagde prik; de vogelscène speelt dan zijn animatie af.
  const [inRun, setInRun] = useState(0);
  const [outRun, setOutRun] = useState(0);

  async function prik(action: PrikAction) {
    if (busy.current || !entries.data) return;
    if (isWeekendDate(isoDate(new Date()))) return;
    busy.current = true;
    setSaving(true);
    try {
      // Het uur van dit exacte moment, niet dat van de laatste klok-update.
      const at = nowHM();
      const day = isoDate(new Date());
      const existing = entries.data.find((e) => e.date === day);
      if (existing?.type === "feestdag") return;
      const input = applyPrik(day, existing, action, at);
      const result = await saveDay(qc, userId, input);
      if (result === "failed") return;
      if (action === "in") setInRun((n) => n + 1);
      if (action === "uit") setOutRun((n) => n + 1);
      navigator.vibrate?.(40);
      const wait = result === "queued" ? " Het wacht op verbinding en wordt later doorgestuurd." : "";
      if (action === "in") {
        const early = countedStart(at) !== at;
        toast.success(
          `Ingeprikt om ${at}.${early ? ` Je uren tellen vanaf ${EARLIEST_START}.` : ""}${wait}`,
        );
      }
      else if (action === "uit") toast.success(`Uitgeprikt om ${at}.${wait}`);
      else toast.success(`Laatste prik ongedaan gemaakt.${wait}`);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function wipe() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const result = await saveDay(qc, userId, {
        date: isoDate(new Date()),
        time_in: null,
        time_out: null,
        type: "",
        comment: "",
        bike: false,
      });
      if (result !== "failed") toast.success("Prik van vandaag gewist.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  if (entries.isLoading || profile.isLoading)
    return <div className="text-sm text-muted-foreground">Laden…</div>;
  if (!entries.data || !profile.data) {
    return (
      <div className="text-sm text-destructive">
        Gegevens laden mislukt. Probeer te herladen.
      </div>
    );
  }

  if (isWeekendDate(today)) {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <header className="text-center">
          <p className="text-base font-semibold capitalize text-muted-foreground">
            {longDate.format(now)}
          </p>
          <p className="font-display text-7xl font-semibold tabular-nums md:text-8xl">
            {clock}
          </p>
          <WeatherLine />
        </header>
        <BeachBanner now={now}>
          <div className="[text-shadow:0_1px_10px_rgb(255_255_255/0.9)]">
            <p className="font-display text-4xl font-semibold">Het is weekend!</p>
            <p className="mt-1 text-lg">Geniet ervan...</p>
          </div>
        </BeachBanner>
        {entry ? (
          <div className="space-y-2 text-center">
            <p className="text-xs text-muted-foreground">
              Er staat nog een prik van vandaag ({tinOf(entry)} → {toutOf(entry) || "…"}) die niet meetelt.
            </p>
            <Button variant="outline" size="sm" disabled={saving} onClick={() => void wipe()}>
              Wissen
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (entry?.type === "feestdag") {
    return (
      <div className="mx-auto max-w-xl space-y-6 text-center">
        <header>
          <p className="text-base font-semibold capitalize text-muted-foreground">
            {longDate.format(now)}
          </p>
          <p className="font-display text-7xl font-semibold tabular-nums md:text-8xl">{clock}</p>
          <WeatherLine />
        </header>
        <div className="rounded-[2rem] bg-secondary px-6 py-10">
          <p className="font-display text-4xl font-semibold">Feestdag!</p>
          <p className="mt-1 text-lg">
            {entry.comment ? `${entry.comment}. ` : ""}Vandaag hoef je niet te prikken.
          </p>
        </div>
      </div>
    );
  }

  const tin = entry?.time_in?.slice(0, 5) ?? "";
  const tout = entry?.time_out?.slice(0, 5) ?? "";
  const running = runningMinutes(tin, clock);
  const worked = entry
    ? workedMinutes(
        {
          date: today,
          time_in: tin || null,
          time_out: tout || null,
          type: entry.type,
          bike: entry.bike,
        },
        profile.data.dailyMinutes,
      )
    : null;
  const special = entry?.type ? entry.type : "";

  const sky = skyFor(now, weather?.sunrise, weather?.sunset);
  const skyStyle = { background: sky.background, color: sky.light ? "#fff" : "#132640" };
  const stars =
    sky.phase === "nacht" ? (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-80 [background-image:radial-gradient(1.5px_1.5px_at_12%_22%,#fff,transparent),radial-gradient(1px_1px_at_28%_68%,#fff,transparent),radial-gradient(1.5px_1.5px_at_73%_16%,#fff,transparent),radial-gradient(1px_1px_at_86%_55%,#fff,transparent),radial-gradient(1px_1px_at_62%_82%,#fff,transparent),radial-gradient(1.5px_1.5px_at_8%_80%,#fff,transparent)]"
      />
    ) : null;

  const big =
    "relative flex w-full flex-col items-center justify-center gap-2 rounded-[2rem] px-6 py-10 text-center shadow-sm transition-transform active:scale-[0.98] disabled:opacity-60 md:py-14";

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header className="text-center">
        <p className="text-base font-semibold capitalize text-muted-foreground">
          {longDate.format(now)}
        </p>
        <p className="font-display text-7xl font-semibold tabular-nums md:text-8xl">
          {clock}
        </p>
        <WeatherLine />
      </header>

      {phase === "in" ? <DagQuote /> : null}

      {phase === "in" ? (
        <button
          type="button"
          disabled={saving}
          onClick={() => void prik("in")}
          className={big}
          style={skyStyle}
        >
          {stars}
          <LogIn aria-hidden="true" className="h-12 w-12" />
          <span className="font-display text-5xl font-semibold">Inprikken</span>
          <span className="text-base opacity-80">
            om {clock}
            {countedStart(clock) !== clock ? ` · telt vanaf ${EARLIEST_START}` : ""}
          </span>
        </button>
      ) : null}

      {phase === "uit" ? (
        <button
          type="button"
          disabled={saving}
          onClick={() => void prik("uit")}
          className={big}
          style={skyStyle}
        >
          {stars}
          <LogOut aria-hidden="true" className="h-12 w-12" />
          <span className="font-display text-5xl font-semibold">Uitprikken</span>
          <span className="text-base opacity-85">
            ingeprikt om {tin}
            {running !== null ? ` · al ${formatHM(running)} bezig` : ""}
          </span>
        </button>
      ) : null}

      {phase === "in" ? <BirdScene mode="leeg" now={now} /> : null}

      {phase === "uit" ? (
        <BirdScene mode="ochtend" playKey={inRun} now={now} />
      ) : null}

      {phase === "klaar" ? (
        <BirdScene mode="avond" playKey={outRun} now={now}>
          <p className="klaar-titel font-display text-4xl font-semibold text-white [text-shadow:0_2px_12px_rgb(0_0_0/0.55)]">
            Klaar voor vandaag
          </p>
          <p className="mt-2 text-lg tabular-nums text-white/90 [text-shadow:0_1px_8px_rgb(0_0_0/0.55)]">
            {tin} → {tout}
            {worked !== null ? ` · ${fmtDuration(worked)} gepresteerd` : ""}
          </p>
        </BirdScene>
      ) : null}

      {special ? (
        <p className="text-center text-sm text-muted-foreground">
          Vandaag staat aangeduid als “{special}”. Dat blijft zo, ook als je prikt.
        </p>
      ) : null}

      <div className="flex items-center justify-center gap-4 text-sm">
        {phase !== "in" ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void prik("undo")}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-60"
          >
            <Undo2 aria-hidden="true" className="h-4 w-4" />
            Ongedaan maken
          </button>
        ) : null}
        <Link
          to="/dagen"
          resetScroll={false}
          className="rounded-full px-3 py-1.5 font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          Uren aanpassen
        </Link>
      </div>
    </div>
  );
}
