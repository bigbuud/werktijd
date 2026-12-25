import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { Fragment, useMemo, useState } from "react";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { BridgePlanner } from "@/components/bridge-planner";
import { YearHeatmap } from "@/components/year-heatmap";
import { useRequireAal2 } from "@/lib/auth";
import { summarizeAbsence, type AbsenceCounts } from "@/lib/calc";
import { useProfile, yearEntriesQuery } from "@/lib/data";
import { effectiveRows } from "@/lib/holidays";
import type { EntryRow } from "@/lib/types";
import { MONTHS } from "@/lib/dates";

export const Route = createFileRoute("/overzicht")({
  head: () => ({
    meta: [
      { title: "Jaaroverzicht — Werktijd" },
      {
        name: "description",
        content: "Hoeveel dagen je per jaar verlof, recup, ziek of afwezig was.",
      },
    ],
  }),
  component: OverzichtPage,
});

/** Het eerste jaar waarin Werktijd gebruikt wordt (de Excel van 2026 was het eerste blad dat meetelt). */
const FIRST_YEAR = 2026;

function OverzichtPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.user)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell user={auth.user}>
      <Overzicht userId={auth.user.id} />
    </AppShell>
  );
}

const nr = (n: number) =>
  new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 }).format(n);

interface Column {
  key: keyof AbsenceCounts;
  /** Kort genoeg voor een smalle gsm-kolom. */
  head: string;
}

const COLUMNS: Column[] = [
  { key: "verlof", head: "Verlof" },
  { key: "recup", head: "Recup" },
  { key: "ziek", head: "Ziek" },
  { key: "thuiswerk", head: "Thuiswerk" },
  { key: "gezin", head: "Gezin" },
  { key: "soc", head: "Soc." },
  { key: "donatie", head: "Bloed" },
];

function Overzicht({ userId }: { userId: string }) {
  const thisYear = new Date().getFullYear();
  const years = useMemo(
    () =>
      Array.from(
        { length: Math.max(thisYear, FIRST_YEAR) - FIRST_YEAR + 1 },
        (_, i) => FIRST_YEAR + i,
      ),
    [thisYear],
  );
  const [year, setYear] = useState(Math.max(thisYear, FIRST_YEAR));

  const profile = useProfile(userId);
  const rules = profile.data?.scheduleRules;
  const queries = useMemo(
    () =>
      years.map((y) => ({
        ...yearEntriesQuery(userId, y),
        select: (rows: EntryRow[]) => effectiveRows(rows, rules ?? [], y),
      })),
    [years, userId, rules],
  );
  const results = useQueries({ queries });
  const perYear = useMemo(
    () =>
      years.map((y, i) => ({
        year: y,
        absence: results[i]?.data ? summarizeAbsence(results[i]!.data!) : null,
      })),
    // `results` krijgt elke render een nieuwe verwijzing; de data zelf verandert pas na een fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [years, ...results.map((r) => r.data)],
  );

  const current = perYear.find((p) => p.year === year);
  const loading = profile.isLoading || results.some((r) => r.isLoading);
  const failed = results.find((r) => r.error);

  return (
    <div className="max-w-3xl space-y-8">
      <div className="space-y-2">
        <Link
          to="/instellingen"
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          Instellingen
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Jaaroverzicht</h1>
        <p className="text-sm text-muted-foreground">
          Hoeveel dagen je afwezig, ziek of met verlof was. Halve dagen tellen
          voor een halve dag.
        </p>
      </div>

      {years.length > 1 ? (
        <div role="tablist" aria-label="Jaar" className="flex flex-wrap gap-2">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              role="tab"
              aria-selected={y === year}
              onClick={() => setYear(y)}
              className={`h-10 rounded-full border-2 px-5 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                y === year
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-background text-foreground hover:bg-secondary"
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <div className="text-sm text-muted-foreground">Laden…</div>
      ) : failed || !current?.absence ? (
        <div className="text-sm text-destructive">
          Gegevens laden mislukt. Probeer te herladen.
        </div>
      ) : (
        <>
          <YearTiles year={year} total={current.absence.total} />
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Kalender {year}</h2>
            <YearHeatmap
              entries={results[years.indexOf(year)]?.data ?? []}
              year={year}
            />
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Per maand in {year}</h2>
            <CountTable
              rows={current.absence.months.map((m, i) => ({
                label: MONTHS[i]!.slice(0, 3),
                full: MONTHS[i]!,
                counts: m,
              }))}
              total={current.absence.total}
              totalLabel="Totaal"
            />
          </section>
          {years.length > 1 ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Alle jaren</h2>
              <CountTable
                rows={perYear.map((p) => ({
                  label: String(p.year),
                  full: String(p.year),
                  counts: p.absence?.total ?? null,
                }))}
              />
            </section>
          ) : null}
          <Legend />
          <BridgePlanner userId={userId} />
        </>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  sub,
  tone,
  wide,
}: {
  label: string;
  value: number;
  sub?: string | undefined;
  tone: string;
  wide?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl p-4 md:p-5 ${tone} ${wide ? "col-span-2 md:col-span-3" : ""}`}
    >
      <div className="text-sm font-semibold opacity-80">{label}</div>
      <div
        className={`mt-1 font-display font-semibold tabular-nums ${
          wide ? "text-6xl" : "text-4xl"
        }`}
      >
        {nr(value)}
        <span className="ml-1.5 text-base font-semibold opacity-70">
          {value === 1 ? "dag" : "dagen"}
        </span>
      </div>
      {sub ? <div className="mt-1 text-sm opacity-75">{sub}</div> : null}
    </div>
  );
}

function YearTiles({ year, total }: { year: number; total: AbsenceCounts }) {
  // Minder gebruikte soorten pas tonen als ze voorkomen, zodat het scherm rustig blijft.
  const extra: { label: string; value: number; tone: string }[] = [];
  if (total.thuiswerk > 0)
    extra.push({ label: "Thuiswerk", value: total.thuiswerk, tone: "bg-card border-2 text-foreground" });
  if (total.gezin > 0)
    extra.push({ label: "Gezin", value: total.gezin, tone: "bg-card border-2 text-foreground" });
  if (total.soc > 0)
    extra.push({ label: "Sociaal verlof", value: total.soc, tone: "bg-card border-2 text-foreground" });

  return (
    <section aria-label={`Totalen ${year}`} className="grid grid-cols-2 gap-3 md:grid-cols-3">
      <Tile
        wide
        tone="bg-sun text-sun-foreground"
        label={`Afwezig in ${year}`}
        value={total.afwezig}
        sub="verlof, recup, ziek, gezin en sociaal verlof samen"
      />
      <Tile tone="bg-sky text-foreground" label="Verlof" value={total.verlof} />
      <Tile tone="bg-peach text-foreground" label="Recup" value={total.recup} />
      <Tile
        tone="bg-lilac text-foreground"
        label="Ziek"
        value={total.ziek}
        sub={total.ziek > 0 ? "ziek ½ telt als hele dag" : undefined}
      />
      {extra.map((t) => (
        <Tile key={t.label} {...t} />
      ))}
      {total.donatie > 0 ? (
        <Tile
          tone="bg-card border-2 text-foreground"
          label="Bloeddonaties"
          value={total.donatie}
          sub="geen afwezigheid, je werkt die dag"
        />
      ) : null}
    </section>
  );
}

interface Row {
  label: string;
  /** Voor schermlezers: de volledige naam (bv. "januari"). */
  full: string;
  counts: AbsenceCounts | null;
}

/** Cijfers per rij; een nul wordt een stipje zodat de dagen die er wel zijn opvallen. */
function CountTable({
  rows,
  total,
  totalLabel,
}: {
  rows: Row[];
  total?: AbsenceCounts;
  totalLabel?: string;
}) {
  // Sociaal verlof is een uitzondering: de kolom verschijnt alleen als het in deze tabel voorkomt.
  const showSoc = rows.some((r) => (r.counts?.soc ?? 0) > 0);
  const columns = COLUMNS.filter((c) => c.key !== "soc" || showSoc);
  const grid = showSoc
    ? "grid grid-cols-[2.5rem_repeat(7,minmax(min-content,1fr))_3rem] items-center gap-x-0.5 px-2 md:grid-cols-[4rem_repeat(7,minmax(min-content,1fr))_4.5rem] md:gap-x-2 md:px-4"
    : "grid grid-cols-[2.5rem_repeat(6,minmax(min-content,1fr))_3rem] items-center gap-x-0.5 px-2 md:grid-cols-[4rem_repeat(6,minmax(min-content,1fr))_4.5rem] md:gap-x-2 md:px-4";
  const cell = (v: number, bold = false) =>
    v === 0 ? (
      <span className="text-center text-muted-foreground/60" aria-label="geen">
        ·
      </span>
    ) : (
      <span className={`text-center tabular-nums ${bold ? "font-bold" : ""}`}>{nr(v)}</span>
    );

  return (
    <div className="overflow-hidden rounded-3xl border-2 bg-card text-[13px] md:text-sm">
      <div
        className={`${grid} bg-secondary py-2.5 text-[10px] font-semibold text-muted-foreground md:text-xs`}
      >
        <span />
        {columns.map((c) => (
          <span key={c.key} className="text-center">
            {c.head}
          </span>
        ))}
        <span className="text-center text-foreground">Afwezig</span>
      </div>
      <div className="divide-y">
        {rows.map((r) => (
          <div key={r.label} className={`${grid} py-2 ${r.counts ? "" : "opacity-60"}`}>
            <span className="font-semibold capitalize" title={r.full}>
              {r.label}
            </span>
            {columns.map((c) => (
              <Fragment key={c.key}>
                {r.counts ? cell(r.counts[c.key]) : <span className="text-center">…</span>}
              </Fragment>
            ))}
            {r.counts ? cell(r.counts.afwezig, true) : <span className="text-center">…</span>}
          </div>
        ))}
      </div>
      {total ? (
        <div className={`${grid} border-t-2 bg-secondary py-2.5 font-semibold`}>
          <span>{totalLabel}</span>
          {columns.map((c) => (
            <Fragment key={c.key}>{cell(total[c.key], true)}</Fragment>
          ))}
          {cell(total.afwezig, true)}
        </div>
      ) : null}
    </div>
  );
}

function Legend() {
  return (
    <p className="text-xs text-muted-foreground">
      <strong>Afwezig</strong> = verlof + recup + ziek + gezin + sociaal verlof.
      Gezin is omstandigheids-, zorg- en ouderschapsverlof; Soc. is
      sociaal verlof (die kolom verschijnt alleen als je het gebruikt). Thuiswerk en
      bloeddonatie (Bloed) tellen niet als afwezig. Dienstvrijstelling,
      deeltijdswerken en deeltijdse prestaties staan niet in dit overzicht. Weekenddagen tellen nooit mee. Een halve
      ziektedag (ziek ½) telt als een hele dag, zoals bij de teller op Dagen.
    </p>
  );
}
