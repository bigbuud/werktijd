import { createFileRoute } from "@tanstack/react-router";
import {
  Bike,
  BatteryMedium,
  CalendarDays,
  Clock,
  Droplet,
  Heart,
  HeartPulse,
  House,
  Thermometer,
  TreePalm,
  type LucideIcon,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { CommentField } from "@/components/comment-field";
import { LeaveBar } from "@/components/leave-bar";
import { LeaveCarryBanner } from "@/components/leave-carry-banner";
import type { SaveInput } from "@/lib/offline";
import { saveDay } from "@/lib/save-day";
import { TimeField } from "@/components/time-field";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { TypeHelp } from "@/components/type-help";
import { TypePicker } from "@/components/type-picker";
import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useRequireAal2 } from "@/lib/auth";
import {
  TYPE_GROUPS,
  fmtDuration,
  fmtMinutes,
  restMinutes,
  summarize,
  weeklyAverageHours,
  workedMinutes,
  type Entry,
} from "@/lib/calc";
import { GO_TODAY_EVENT } from "@/lib/navigation";
import { useProfile, useYearEntries, toSettings } from "@/lib/data";
import type { RulePart } from "@/lib/types";
import { MONTHS, dayLabel, isoDate, nowHM, weekdaysOfMonth } from "@/lib/dates";

export const Route = createFileRoute("/dagen")({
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

type Tone = "sun" | "sky" | "lilac" | "peach" | "white";
const TONES: Record<Tone, string> = {
  sun: "bg-sun text-sun-foreground",
  sky: "bg-sky text-foreground",
  lilac: "bg-lilac text-foreground",
  peach: "bg-peach text-foreground",
  white: "border-2 bg-card text-foreground",
};

/** Batterij voor recup: elk blokje is een dag, gevuld = nog over. */
function BatteryGauge({ total, left }: { total: number; left: number }) {
  const cells = Math.max(1, Math.round(total));
  const low = left <= 2;
  return (
    <div
      role="img"
      aria-label={`${left} van ${total} recupdagen over`}
      className="relative mt-3 flex items-center"
    >
      <div className="flex h-6 flex-1 gap-[3px] rounded-md border-2 border-foreground/70 p-[3px]">
        {Array.from({ length: cells }, (_, i) => {
          const fill = Math.min(Math.max(left - i, 0), 1);
          return (
            <span key={i} className="relative flex-1 overflow-hidden rounded-[2px] bg-foreground/10">
              <span
                className={`absolute inset-y-0 left-0 ${low ? "bg-destructive" : "bg-primary"}`}
                style={{ width: `${fill * 100}%` }}
              />
            </span>
          );
        })}
      </div>
      <span aria-hidden="true" className="ml-0.5 h-3 w-1 rounded-r-sm bg-foreground/70" />
    </div>
  );
}

function Tile({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  hero,
  wide,
  bar,
  battery,
}: {
  label: string;
  value: string;
  sub?: string | undefined;
  icon: LucideIcon;
  tone: Tone;
  hero?: boolean;
  wide?: boolean;
  /** Verlofbalk: genomen, gepland (in de toekomst) en totaal aantal dagen. */
  bar?: { done: number; planned: number; total: number } | undefined;
  battery?: { total: number; left: number } | undefined;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-3xl p-4 md:p-5 ${TONES[tone]} ${
        hero || wide ? "col-span-2 md:col-span-1" : ""
      }`}
    >
      {hero ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/35 dark:bg-white/10"
        />
      ) : null}
      <div className="relative flex items-center gap-2 text-sm font-semibold opacity-80">
        <Icon aria-hidden="true" className="h-4 w-4" />
        {label}
      </div>
      <div
        className={`relative mt-1 font-display font-semibold tabular-nums ${
          hero ? "text-6xl" : "text-4xl"
        }`}
      >
        {value}
      </div>
      {battery ? <BatteryGauge total={battery.total} left={battery.left} /> : null}
      {bar ? <LeaveBar {...bar} /> : null}
      {sub ? <div className="relative mt-2 text-sm opacity-75">{sub}</div> : null}
    </div>
  );
}

/** Eén vriendelijke zin bij het saldo. */
function balanceNote(min: number): string {
  if (min > 0) return "Lekker bezig, je staat voor.";
  if (min < 0) return "Even inhalen en je bent weer in balans.";
  return "Mooi in balans.";
}

/** Klein icoon per daltype, naast de datum. */
function iconOf(type: string): LucideIcon | null {
  if (type.startsWith("verlof")) return TreePalm;
  if (type.startsWith("recup")) return BatteryMedium;
  if (type.startsWith("ziek")) return Thermometer;
  if (type.startsWith("donatie")) return Droplet;
  if (type.startsWith("thuiswerk")) return House;
  if (type === "omstandigheidsverlof") return Heart;
  if (type.startsWith("zorgverlof")) return HeartPulse;
  if (type) return CalendarDays;
  return null;
}

/** Kleur van een daltype, voor de streep links van elke dag. */
function toneOf(type: string, worked: boolean): string {
  if (!type) return worked ? "var(--t-werk)" : "transparent";
  if (type.startsWith("verlof")) return "var(--t-verlof)";
  if (type.startsWith("recup")) return "var(--t-recup)";
  if (type.startsWith("ziek")) return "var(--t-ziek)";
  if (type.startsWith("donatie")) return "var(--t-donatie)";
  if (type.startsWith("thuiswerk")) return "var(--t-thuis)";
  if (type === "omstandigheidsverlof" || type.startsWith("zorgverlof")) return "var(--t-zorg)";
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

  // Bij het openen naar vandaag scrollen. Valt vandaag in het weekend, dan naar de volgende werkdag.
  // De links naar deze pagina zetten resetScroll uit, anders zet de router de pagina daarna weer
  // bovenaan of op de oude scrollstand.
  const scrolled = useRef(false);
  const [scrollTick, setScrollTick] = useState(0);
  const ready = !profile.isLoading && !entries.isLoading;
  useEffect(() => {
    if (!ready || scrolled.current) return;
    scrolled.current = true;
    const today = isoDate(new Date());
    const target = days.find((d) => d >= today) ?? days[days.length - 1];
    const el = target ? document.getElementById(`dag-${target}`) : null;
    if (!el) return;
    const small = window.matchMedia("(max-width: 767px)").matches;
    const r = el.getBoundingClientRect();
    const visible = r.top >= 120 && r.bottom <= window.innerHeight;
    // Breed scherm: enkel scrollen als de rij buiten beeld valt, zodat de tegels bovenaan zichtbaar blijven.
    if (small || !visible) el.scrollIntoView({ block: "center" });
  }, [ready, days, scrollTick]);

  // Klikt iemand in de balk op "Dagen" terwijl hij al op deze pagina is: terug naar de huidige maand en vandaag.
  useEffect(() => {
    const onGoToday = () => {
      const d = new Date();
      setYear(d.getFullYear());
      setMonth(d.getMonth());
      scrolled.current = false;
      setScrollTick((t) => t + 1);
    };
    window.addEventListener(GO_TODAY_EVENT, onGoToday);
    return () => window.removeEventListener(GO_TODAY_EVENT, onGoToday);
  }, []);

  // Kleine samenvatting in de bovenbalk (gsm en pc), zodra de grote tegels uit beeld zijn.
  const tilesRef = useRef<HTMLElement>(null);
  const [tilesVisible, setTilesVisible] = useState(true);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("header-summary")), []);
  useEffect(() => {
    const el = tilesRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setTilesVisible(e?.isIntersecting ?? true),
      { rootMargin: "-120px 0px 0px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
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
  const sum = summarize(list, settings, isoDate(now));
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

  const bal = sum.balanceMinutes;
  const mini: Array<{ k: string; v: string; cls?: string }> = [
    {
      k: "saldo",
      v: fmtMinutes(bal) || "0:00",
      cls: bal > 0 ? "text-positive" : bal < 0 ? "text-destructive" : "",
    },
    { k: "verlof", v: `${nr(sum.leaveLeft)} d` },
    hasRecup
      ? { k: "recup", v: `${nr(sum.recupLeft)} d` }
      : { k: "ziek", v: `${nr(sum.sickDays)} d` },
    { k: "fiets", v: euro.format(sum.bikePremium) },
  ];

  return (
    <div className="space-y-6">
      {year === now.getFullYear() ? (
        <LeaveCarryBanner leaveLeft={sum.leaveLeft} now={now} />
      ) : null}
      {slot && !tilesVisible
        ? createPortal(
            <div
              aria-label="Overzicht"
              className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-1.5 gap-y-1 px-4 pb-2 text-[11px] animate-in fade-in slide-in-from-top-1 min-[400px]:text-xs md:justify-start md:gap-3 md:text-sm"
            >
              {mini.map((m) => (
                <span
                  key={m.k}
                  className="flex items-baseline gap-1 whitespace-nowrap rounded-full bg-secondary px-2 py-1 md:px-2.5"
                >
                  <span className="text-muted-foreground">{m.k}</span>
                  <span className={`font-bold tabular-nums ${m.cls ?? ""}`}>
                    {m.v}
                  </span>
                </span>
              ))}
            </div>,
            slot,
          )
        : null}
      <section
        ref={tilesRef}
        className="grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr]"
      >
        <Tile
          hero
          tone="sun"
          icon={Clock}
          label="Je tijdssaldo"
          value={fmtMinutes(sum.balanceMinutes) || "0:00"}
          sub={`${balanceNote(sum.balanceMinutes)}${
            avg !== null ? ` Gem. ${nr(avg)} u/week de laatste 4 maanden.` : ""
          }`}
        />
        <Tile
          tone="sky"
          icon={TreePalm}
          label="Verlof over"
          value={`${nr(sum.leaveLeft)} d`}
          bar={
            settings.leave_days
              ? { done: sum.leaveDone, planned: sum.leavePlanned, total: settings.leave_days }
              : undefined
          }
          sub={`${nr(sum.leaveDone)} genomen${
            sum.leavePlanned > 0 ? ` · ${nr(sum.leavePlanned)} gepland` : ""
          } van ${nr(settings.leave_days)}`}
        />
        {hasRecup ? (
          <Tile
            tone="peach"
            icon={BatteryMedium}
            label="Recup over"
            value={`${nr(sum.recupLeft)} d`}
            battery={settings.recup_days ? { total: settings.recup_days, left: sum.recupLeft } : undefined}
            sub={`${nr(sum.recupTaken)} genomen van ${nr(settings.recup_days)}`}
          />
        ) : (
          <Tile tone="peach" icon={Thermometer} label="Ziektedagen" value={nr(sum.sickDays)} />
        )}
        <Tile
          wide={hasRecup}
          tone="white"
          icon={Bike}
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
          <h2 className="text-2xl capitalize md:text-3xl">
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
        <div className="space-y-2 md:space-y-0 md:divide-y md:overflow-hidden md:rounded-3xl md:border-2 md:bg-card">
          <div
            className={`hidden gap-x-3 bg-secondary px-4 py-3 text-xs font-semibold text-muted-foreground md:grid ${GRID}`}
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
              date={date}
              entry={byDate.get(date)}
              daily={settings.daily_minutes}
              allowRecup={hasRecup}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-xs text-muted-foreground">
            Alles wordt vanzelf bewaard. Maak je een rij helemaal leeg, dan
            verdwijnt die weer.
          </p>
          <TypeHelp />
        </div>
      </section>
    </div>
  );
}

// Kolombreedtes van de tabel op breed scherm: datum, in, uit, type, gepresteerd, rest, fiets, opmerking.
const GRID =
  "md:grid-cols-[10.5rem_8rem_8rem_minmax(0,1fr)_6rem_6rem_3.5rem_minmax(0,1.2fr)]";

interface Row {
  tin: string;
  tout: string;
  type: string;
  bike: boolean;
  comment: string;
}

function DayRow({
  userId,
  date,
  entry,
  daily,
  allowRecup,
}: {
  userId: string;
  date: string;
  entry?:
    | {
        time_in: string | null;
        time_out: string | null;
        type: string;
        bike: boolean;
        comment: string;
        /** Gezet als een deeltijdse regel deze dag invult (nog niet zelf bewaard). */
        auto?: RulePart;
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

  // In- en uitprikken op het beginscherm wijzigt deze uren van buitenaf: neem ze over.
  // Opmerking, type en fiets blijven zoals ze zijn, zodat iets dat je net typt niet verdwijnt.
  useEffect(() => {
    setRow((r) => (r.tin === initial.tin && r.tout === initial.tout ? r : { ...r, tin: initial.tin, tout: initial.tout }));
    try {
      const s = JSON.parse(saved.current) as Row;
      saved.current = JSON.stringify({ ...s, tin: initial.tin, tout: initial.tout });
    } catch {
      /* ongeldige kopie: dan blijft het zoals het was */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.tin, initial.tout]);

  const draft: Entry = {
    date,
    time_in: row.tin || null,
    time_out: row.tout || null,
    type: row.type,
    bike: row.bike,
  };
  const worked = workedMinutes(draft, daily);
  const rest = restMinutes(draft, daily);
  const usable = (t: string) => allowRecup || !t.includes("recup");
  const groups = TYPE_GROUPS.map((g) => ({ ...g, types: g.types.filter(usable) })).filter(
    (g) => g.types.length > 0,
  );
  // Een bestaand type dat niet (meer) in de lijst staat, blijft zichtbaar zodat het niet stilletjes verdwijnt.
  const known = groups.some((g) => g.types.includes(row.type));
  const orphan = row.type && !known ? row.type : null;

  async function save(next: Row) {
    const key = JSON.stringify(next);
    if (key === saved.current) return;
    const input: SaveInput = {
      date,
      time_in: next.tin || null,
      time_out: next.tout || null,
      type: next.type,
      comment: next.comment,
      bike: next.bike,
    };
    const result = await saveDay(qc, userId, input);
    if (result !== "failed") saved.current = key;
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
  // Het huidige uur, bijgehouden zolang het de rij van vandaag is (voor het "nu"-knopje).
  const [clock, setClock] = useState(() => nowHM());
  useEffect(() => {
    if (!isToday) return;
    setClock(nowHM());
    const t = setInterval(() => setClock(nowHM()), 15000);
    return () => clearInterval(t);
  }, [isToday]);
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
      style={{ "--tone": toneOf(row.type, Boolean(row.tin || row.tout)) } as CSSProperties}
      className={`grid grid-cols-6 items-center gap-x-3 gap-y-2 rounded-2xl border-2 bg-card p-3 shadow-[inset_6px_0_0_0_var(--tone)] md:rounded-none md:border-0 md:px-4 md:py-1.5 ${GRID} ${
        isToday ? "bg-accent/50 md:bg-accent/40" : ""
      }`}
    >
      <div className="col-span-3 whitespace-nowrap text-base font-semibold md:order-1 md:col-span-1 md:text-sm md:font-medium">
        {dayLabel(date)}
        {(() => {
          const Icon = iconOf(row.type);
          return Icon ? (
            <Icon aria-hidden="true" className="ml-1.5 inline h-4 w-4 align-[-2px] text-muted-foreground" />
          ) : null;
        })()}
        {entry?.auto ? (
          <span
            title="Automatisch ingevuld"
            className="ml-2 inline-block rounded-full bg-secondary px-2 py-0.5 align-middle text-[11px] font-semibold text-muted-foreground"
          >
            {entry.type === "feestdag" ? "vooraf ingevuld" : `regel · ${entry.auto}`}
          </span>
        ) : null}
        {isToday ? (
          <span className="ml-2 inline-block -rotate-3 rounded-full bg-sun px-2 py-0.5 align-middle text-[11px] font-bold text-sun-foreground">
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
{row.type === "feestdag" ? (
          <span className="flex h-10 items-center text-muted-foreground md:h-auto">—</span>
        ) : (
          <TimeField
          label={`In op ${dayLabel(date)}`}
          className={field}
          suggest={isToday ? clock : undefined}
          value={row.tin}
          onCommit={(v) => change({ tin: v }, true)}
        />
        )}
      </label>
      <label className="col-span-3 md:order-3 md:col-span-1">
        <span className={label}>Uit</span>
{row.type === "feestdag" ? (
          <span className="flex h-10 items-center text-muted-foreground md:h-auto">—</span>
        ) : (
          <TimeField
          label={`Uit op ${dayLabel(date)}`}
          className={field}
          suggest={isToday ? clock : undefined}
          value={row.tout}
          onCommit={(v) => change({ tout: v }, true)}
        />
        )}
      </label>
      <label className="col-span-6 md:order-4 md:col-span-1">
        <span className={label}>Type</span>
        <TypePicker
          className={field}
          value={row.type}
          groups={groups}
          orphan={orphan}
          onChange={(t) => change({ type: t }, true)}
        />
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
      <CommentField
        label={`Opmerking voor ${dayLabel(date)}`}
        className={`${field} col-span-4 md:order-8 md:col-span-1`}
        value={row.comment}
        onChange={(v) => change({ comment: v }, false)}
        onBlur={() => void save(row)}
      />
    </div>
  );
}
