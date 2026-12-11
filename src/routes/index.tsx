import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useRequireAal2 } from "@/lib/auth";
import {
  ALL_TYPES,
  fmtDuration,
  fmtMinutes,
  restMinutes,
  summarize,
  weeklyAverageHours,
  workedMinutes,
  type Entry,
} from "@/lib/calc";
import { useProfile, useYearEntries, toSettings } from "@/lib/data";
import { MONTHS, dayLabel, isoDate, weekdaysOfMonth } from "@/lib/dates";
import { saveEntryFn } from "@/server/api.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dagen — Werktijd" },
      {
        name: "description",
        content: "Houd je uren, verlof, recup en fietsdagen bij.",
      },
    ],
  }),
  component: DagenPage,
});

function DagenPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.user)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell user={auth.user}>
      <Dagen userId={auth.user.id} />
    </AppShell>
  );
}

function Tile({
  label,
  value,
  sub,
  hero,
  wide,
  progress,
}: {
  label: string;
  value: string;
  sub?: string | undefined;
  hero?: boolean;
  wide?: boolean;
  /** 0 tot 1: hoeveel van het totaal al genomen is. */
  progress?: number | undefined;
}) {
  return (
    <div
      className={`rounded-2xl p-4 md:p-5 ${
        hero
          ? "col-span-2 bg-primary text-primary-foreground md:col-span-1"
          : `border bg-card ${wide ? "col-span-2 md:col-span-1" : ""}`
      }`}
    >
      <div
        className={`text-sm ${hero ? "text-primary-foreground/75" : "text-muted-foreground"}`}
      >
        {label}
      </div>
      <div
        className={`mt-1 font-display font-semibold tabular-nums tracking-tight ${
          hero ? "text-5xl" : "text-3xl"
        }`}
      >
        {value}
      </div>
      {progress !== undefined ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${Math.min(Math.max(progress, 0), 1) * 100}%` }}
          />
        </div>
      ) : null}
      {sub ? (
        <div
          className={`mt-2 text-xs ${hero ? "text-primary-foreground/70" : "text-muted-foreground"}`}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
}

/** Kleur van een daltype, voor de streep links van elke dag. */
function toneOf(type: string): string {
  if (!type) return "transparent";
  if (type.startsWith("verlof")) return "var(--t-verlof)";
  if (type.startsWith("recup")) return "var(--t-recup)";
  if (type.startsWith("ziek")) return "var(--t-ziek)";
  if (type.startsWith("donatie")) return "var(--t-donatie)";
  if (type.startsWith("thuiswerk")) return "var(--t-thuis)";
  return "var(--t-overig)";
}

const euro = new Intl.NumberFormat("nl-BE", {
  style: "currency",
  currency: "EUR",
});
const nr = (n: number) =>
  new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 }).format(n);

function Dagen({ userId }: { userId: string }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const profile = useProfile(userId);
  const entries = useYearEntries(userId, year);

  const byDate = useMemo(
    () => new Map((entries.data ?? []).map((e) => [e.date, e])),
    [entries.data],
  );
  const days = useMemo(() => weekdaysOfMonth(year, month), [year, month]);

  // Op de gsm: bij het openen meteen naar de kaart van vandaag scrollen.
  const scrolled = useRef(false);
  const ready = !profile.isLoading && !entries.isLoading;
  useEffect(() => {
    if (!ready || scrolled.current) return;
    scrolled.current = true;
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    document
      .getElementById(`dag-${isoDate(new Date())}`)
      ?.scrollIntoView({ block: "center" });
  }, [ready]);

  if (profile.isLoading || entries.isLoading)
    return <div className="text-sm text-muted-foreground">Laden…</div>;
  if (profile.error || entries.error || !profile.data) {
    return (
      <div className="text-sm text-destructive">
        Gegevens laden mislukt. Probeer te herladen.
      </div>
    );
  }

  const settings = toSettings(profile.data);
  const list: Entry[] = entries.data ?? [];
  const sum = summarize(list, settings);
  const hasRecup = settings.recup_days > 0;
  const avg =
    year === now.getFullYear()
      ? weeklyAverageHours(list, settings.daily_minutes, now)
      : null;

  function step(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-[1.35fr_1fr_1fr_1fr]">
        <Tile
          hero
          label="Overuren / tekort"
          value={fmtMinutes(sum.balanceMinutes) || "0:00"}
          sub={
            avg !== null
              ? `Gem. ${nr(avg)} u/week (laatste 4 maanden)`
              : undefined
          }
        />
        <Tile
          label="Verlof over"
          value={`${nr(sum.leaveLeft)} d`}
          progress={settings.leave_days ? sum.leaveTaken / settings.leave_days : undefined}
          sub={`${nr(sum.leaveTaken)} genomen van ${nr(settings.leave_days)}`}
        />
        {hasRecup ? (
          <Tile
            label="Recup over"
            value={`${nr(sum.recupLeft)} d`}
            progress={settings.recup_days ? sum.recupTaken / settings.recup_days : undefined}
            sub={`${nr(sum.recupTaken)} genomen van ${nr(settings.recup_days)}`}
          />
        ) : (
          <Tile label="Ziektedagen" value={nr(sum.sickDays)} />
        )}
        <Tile
          wide={hasRecup}
          label="Fietspremie"
          value={euro.format(sum.bikePremium)}
          sub={`${sum.bikeDays} dagen · ${nr(sum.bikeKm)} km`}
        />
      </section>
      {hasRecup ? (
        <p className="-mt-3 text-xs text-muted-foreground">
          Ziektedagen dit jaar: {nr(sum.sickDays)}
        </p>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold capitalize">
            {MONTHS[month]} {year}
          </h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => step(-1)}>
              Vorige
            </Button>
            <Button variant="outline" size="sm" onClick={() => step(1)}>
              Volgende
            </Button>
          </div>
        </div>
        <div className="space-y-2 md:space-y-0 md:divide-y md:overflow-hidden md:rounded-2xl md:border md:bg-card">
          <div
            className={`hidden gap-x-3 bg-muted/60 px-4 py-2.5 text-xs font-medium text-muted-foreground md:grid ${GRID}`}
          >
            <div>Datum</div>
            <div>In</div>
            <div>Uit</div>
            <div>Type</div>
            <div className="text-right">Gepresteerd</div>
            <div className="text-right">Rest / tekort</div>
            <div>Fiets</div>
            <div>Opmerking</div>
          </div>
          {days.map((date) => (
            <DayRow
              key={`${userId}-${date}`}
              userId={userId}
              year={year}
              date={date}
              entry={byDate.get(date)}
              daily={settings.daily_minutes}
              allowRecup={hasRecup}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Wijzigingen worden automatisch bewaard. Een volledig lege rij wordt
          weer verwijderd.
        </p>
      </section>
    </div>
  );
}

// Kolombreedtes van de tabel op breed scherm: datum, in, uit, type, gepresteerd, rest, fiets, opmerking.
const GRID =
  "md:grid-cols-[6rem_8rem_8rem_minmax(0,1fr)_6rem_6rem_3.5rem_minmax(0,1.2fr)]";

interface Row {
  tin: string;
  tout: string;
  type: string;
  bike: boolean;
  comment: string;
}

function DayRow({
  userId,
  year,
  date,
  entry,
  daily,
  allowRecup,
}: {
  userId: string;
  year: number;
  date: string;
  entry?:
    | {
        time_in: string | null;
        time_out: string | null;
        type: string;
        bike: boolean;
        comment: string;
      }
    | undefined;
  daily: number;
  allowRecup: boolean;
}) {
  const qc = useQueryClient();
  const initial: Row = {
    tin: entry?.time_in?.slice(0, 5) ?? "",
    tout: entry?.time_out?.slice(0, 5) ?? "",
    type: entry?.type ?? "",
    bike: entry?.bike ?? false,
    comment: entry?.comment ?? "",
  };
  const [row, setRow] = useState<Row>(initial);
  const saved = useRef(JSON.stringify(initial));

  const draft: Entry = {
    date,
    time_in: row.tin || null,
    time_out: row.tout || null,
    type: row.type,
    bike: row.bike,
  };
  const worked = workedMinutes(draft, daily);
  const rest = restMinutes(draft, daily);
  const types = allowRecup
    ? ALL_TYPES
    : ALL_TYPES.filter((t) => !t.startsWith("recup"));
  // Een bestaand recup-type blijft zichtbaar, ook als iemand zijn werkritme later wijzigt.
  const options =
    row.type && !types.includes(row.type) ? [...types, row.type] : types;

  async function save(next: Row) {
    const key = JSON.stringify(next);
    if (key === saved.current) return;
    try {
      await saveEntryFn({
        data: {
          date,
          time_in: next.tin || null,
          time_out: next.tout || null,
          type: next.type,
          comment: next.comment,
          bike: next.bike,
        },
      });
    } catch (err) {
      toast.error(
        `Bewaren mislukt voor ${dayLabel(date)}: ${err instanceof Error ? err.message : "onbekende fout"}`,
      );
      return;
    }
    saved.current = key;
    void qc.invalidateQueries({ queryKey: ["entries", userId, year] });
  }

  function change(patch: Partial<Row>, saveNow: boolean) {
    const next = { ...row, ...patch };
    setRow(next);
    if (saveNow) void save(next);
  }

  const field =
    "h-10 w-full rounded-lg border border-input bg-background px-2 text-base transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 md:h-8 md:text-sm";
  const label = "mb-0.5 block text-xs text-muted-foreground md:hidden";
  const isToday = date === isoDate(new Date());
  const restColor =
    rest === null || rest === 0
      ? ""
      : rest > 0
        ? "text-positive"
        : "text-destructive";

  // Smal scherm (gsm): een kaartje per dag. Breed scherm: een rij in de tabel (kolommen via `order`).
  return (
    <div
      id={`dag-${date}`}
      style={{ "--tone": toneOf(row.type) } as CSSProperties}
      className={`grid grid-cols-6 items-center gap-x-3 gap-y-2 rounded-xl border bg-card p-3 shadow-[inset_4px_0_0_0_var(--tone)] md:rounded-none md:border-0 md:px-4 md:py-1.5 ${GRID} ${
        isToday ? "bg-accent/60 md:bg-accent/50" : ""
      }`}
    >
      <div className="col-span-3 whitespace-nowrap text-base font-semibold md:order-1 md:col-span-1 md:text-sm md:font-medium">
        {dayLabel(date)}
        {isToday ? (
          <span className="ml-2 rounded-full bg-primary px-1.5 py-0.5 align-middle text-[10px] font-medium text-primary-foreground">
            vandaag
          </span>
        ) : null}
      </div>
      <div className="col-span-3 flex items-baseline justify-end gap-2 tabular-nums md:contents">
        <span className="md:order-5 md:text-right">{fmtDuration(worked)}</span>
        <span className={`md:order-6 md:text-right ${restColor}`}>
          {fmtMinutes(rest)}
        </span>
      </div>
      <label className="col-span-3 md:order-2 md:col-span-1">
        <span className={label}>In</span>
        <input
          type="time"
          className={field}
          value={row.tin}
          onChange={(e) => change({ tin: e.target.value }, false)}
          onBlur={() => void save(row)}
        />
      </label>
      <label className="col-span-3 md:order-3 md:col-span-1">
        <span className={label}>Uit</span>
        <input
          type="time"
          className={field}
          value={row.tout}
          onChange={(e) => change({ tout: e.target.value }, false)}
          onBlur={() => void save(row)}
        />
      </label>
      <label className="col-span-6 md:order-4 md:col-span-1">
        <span className={label}>Type</span>
        <select
          className={field}
          value={row.type}
          onChange={(e) => change({ type: e.target.value }, true)}
        >
          {options.map((t) => (
            <option key={t} value={t}>
              {t || "—"}
            </option>
          ))}
        </select>
      </label>
      <label className="col-span-2 flex h-10 items-center gap-2 text-base md:order-7 md:col-span-1 md:h-auto md:text-sm">
        <input
          type="checkbox"
          className="h-5 w-5 md:h-4 md:w-4"
          aria-label={`Met de fiets op ${dayLabel(date)}`}
          checked={row.bike}
          onChange={(e) => change({ bike: e.target.checked }, true)}
        />
        <span className="md:hidden">Fiets</span>
      </label>
      <input
        type="text"
        placeholder="Opmerking"
        aria-label={`Opmerking voor ${dayLabel(date)}`}
        className={`${field} col-span-4 md:order-8 md:col-span-1`}
        value={row.comment}
        onChange={(e) => change({ comment: e.target.value }, false)}
        onBlur={() => void save(row)}
      />
    </div>
  );
}
