import { useMemo } from "react";

import { summarizeAbsence, type AbsenceCounts, type Entry } from "@/lib/calc";
import { MONTHS, dayLabel, isoDate } from "@/lib/dates";
import {
  buildYearHeatmap,
  HEAT_LABELS,
  type HeatCell,
  type HeatKind,
} from "@/lib/heatmap";

/** Kleur per soort dag; dezelfde tinten als de streep links van elke dag op Dagen. */
const COLOR: Record<HeatKind, string> = {
  werk: "var(--t-werk-soft)",
  verlof: "var(--t-verlof)",
  recup: "var(--t-recup)",
  ziek: "var(--t-ziek)",
  thuis: "var(--t-thuis)",
  gezin: "var(--t-zorg)",
  overig: "var(--t-overig)",
  donatie: "var(--t-donatie)",
  leeg: "transparent",
};

/** Volgorde in de legenda; "gewerkt" en "niets ingevuld" staan er altijd in, de rest alleen als ze voorkomen. */
const LEGEND_ORDER: HeatKind[] = [
  "werk",
  "verlof",
  "recup",
  "ziek",
  "thuis",
  "gezin",
  "overig",
  "donatie",
];
const WEEKDAYS = ["m", "d", "w", "d", "v"];

function background(kinds: HeatKind[]): string | undefined {
  if (kinds.length === 1)
    return kinds[0] === "leeg" ? undefined : COLOR[kinds[0]!];
  const [a, b] = kinds as [HeatKind, HeatKind];
  return `linear-gradient(135deg, ${COLOR[a]} 50%, ${COLOR[b]} 50%)`;
}

function Cell({ cell, today }: { cell: HeatCell; today: string }) {
  const empty = cell.kinds[0] === "leeg";
  const future = cell.date > today;
  const label = `${dayLabel(cell.date)}: ${
    cell.type || (empty ? "niets ingevuld" : "gewerkt")
  }${future && !empty ? " (gepland)" : ""}`;
  return (
    <div
      title={label}
      style={{ background: background(cell.kinds) }}
      className={`flex aspect-square items-center justify-center rounded-md border text-[9px] font-semibold leading-none tabular-nums sm:text-[10px] ${
        empty
          ? "border-border bg-secondary/50 text-muted-foreground"
          : "text-[oklch(0.25_0.03_250)]"
      } ${future && !empty ? "border-dashed border-foreground/60" : "border-transparent"} ${
        cell.date === today
          ? "ring-2 ring-foreground ring-offset-1 ring-offset-background"
          : ""
      }`}
    >
      {cell.day}
    </div>
  );
}

const nr = (n: number) =>
  new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 }).format(n);
const SUMMARY: [keyof AbsenceCounts, string][] = [
  ["verlof", "verlof"],
  ["recup", "recup"],
  ["ziek", "ziek"],
  ["thuiswerk", "thuiswerk"],
  ["gezin", "gezin"],
  ["soc", "sociaal verlof"],
  ["donatie", "bloeddonatie"],
];

/** Voor schermlezers: de dagen van de maand, geteld zoals in de tabel eronder. */
function summary(month: string, counts: AbsenceCounts): string {
  const parts = SUMMARY.filter(([k]) => counts[k] > 0).map(
    ([k, label]) => `${nr(counts[k])} ${label}`,
  );
  return `${month}: ${parts.length ? parts.join(", ") : "geen bijzondere dagen"}`;
}

/**
 * Het hele jaar in één blik: per maand een kalender van maandag tot vrijdag, elke dag gekleurd naar soort.
 * Halve dagen zijn half gekleurd, geplande dagen hebben een gestippelde rand, vandaag een ring.
 */
export function YearHeatmap({
  entries,
  year,
  now = new Date(),
}: {
  entries: Entry[];
  year: number;
  now?: Date;
}) {
  const months = useMemo(
    () => buildYearHeatmap(entries, year),
    [entries, year],
  );
  const absence = useMemo(() => summarizeAbsence(entries), [entries]);
  const today = isoDate(now);

  const present = new Set<HeatKind>();
  for (const m of months)
    for (const row of m.rows)
      for (const c of row) c?.kinds.forEach((k) => present.add(k));
  const legend = LEGEND_ORDER.filter((k) => k === "werk" || present.has(k));
  const hasFuture = months.some((m) =>
    m.rows.some((r) =>
      r.some((c) => c && c.date > today && c.kinds[0] !== "leeg"),
    ),
  );
  const hasHalf = months.some((m) =>
    m.rows.some((r) => r.some((c) => c && c.kinds.length > 1)),
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 md:grid-cols-4">
        {months.map((m) => {
          return (
            <div
              key={m.month}
              role="img"
              aria-label={summary(MONTHS[m.month]!, absence.months[m.month]!)}
              className="space-y-1"
            >
              <div className="text-sm font-semibold capitalize">
                {MONTHS[m.month]}
              </div>
              <div aria-hidden="true" className="grid grid-cols-5 gap-1">
                {WEEKDAYS.map((d, i) => (
                  <span
                    key={i}
                    className="text-center text-[9px] font-semibold uppercase text-muted-foreground"
                  >
                    {d}
                  </span>
                ))}
                {m.rows.map((row, r) =>
                  row.map((c, i) =>
                    c ? (
                      <Cell key={c.date} cell={c} today={today} />
                    ) : (
                      <span key={`${r}-${i}`} />
                    ),
                  ),
                )}
              </div>
            </div>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {legend.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-[4px]"
              style={{ background: COLOR[k] }}
            />
            {HEAT_LABELS[k]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 rounded-[4px] border border-border bg-secondary/50"
          />
          {HEAT_LABELS.leeg}
        </li>
        {hasHalf ? (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-[4px]"
              style={{
                background: `linear-gradient(135deg, ${COLOR.verlof} 50%, ${COLOR.werk} 50%)`,
              }}
            />
            Halve dag
          </li>
        ) : null}
        {hasFuture ? (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-[4px] border border-dashed border-foreground/60"
            />
            Gepland
          </li>
        ) : null}
      </ul>
    </div>
  );
}
