import { partsOf, type Entry } from "./calc";
import { weekdaysOfMonth } from "./dates";

/** Soort dag voor de jaarkalender. Elke soort heeft één kleur. */
export type HeatKind =
  | "werk"
  | "verlof"
  | "recup"
  | "ziek"
  | "thuis"
  | "gezin"
  | "overig"
  | "donatie"
  | "leeg";

export const HEAT_LABELS: Record<HeatKind, string> = {
  werk: "Gewerkt",
  verlof: "Verlof",
  recup: "Recup",
  ziek: "Ziek",
  thuis: "Thuiswerk",
  gezin: "Gezin",
  overig: "Overig verlof",
  donatie: "Bloeddonatie",
  leeg: "Niets ingevuld",
};

/** Zelfde indeling als het jaaroverzicht: omstandigheids-, zorg- en ouderschapsverlof zijn "gezin". */
export function kindOfPart(part: string): HeatKind {
  if (part.startsWith("verlof")) return "verlof";
  if (part.startsWith("recup")) return "recup";
  if (part.startsWith("ziek")) return "ziek";
  if (part.startsWith("thuiswerk")) return "thuis";
  if (
    part === "omstandigheidsverlof" ||
    part.startsWith("zorgverlof") ||
    part === "ouderschapsverlof"
  )
    return "gezin";
  if (part.startsWith("donatie")) return "donatie";
  return "overig";
}

/**
 * De kleur(en) van één dag. Een halve dag geeft twee kleuren (de afwezigheid en "gewerkt"),
 * een combinatie van twee halve dagen geeft de kleuren van allebei.
 */
export function kindsOfEntry(
  e: Pick<Entry, "type" | "time_in" | "time_out"> | undefined,
): HeatKind[] {
  if (!e) return ["leeg"];
  if (!e.type) return e.time_in || e.time_out ? ["werk"] : ["leeg"];
  const parts = partsOf(e.type);
  if (parts.length > 1) return parts.map(kindOfPart);
  const kind = kindOfPart(e.type);
  return e.type.endsWith("1/2") ? [kind, "werk"] : [kind];
}

export interface HeatCell {
  date: string;
  /** Dag van de maand (1–31). */
  day: number;
  type: string;
  kinds: HeatKind[];
}

export interface HeatMonth {
  /** 0 = januari. */
  month: number;
  /** Rijen = weken, 5 kolommen = maandag t.e.m. vrijdag; `null` is een dag buiten de maand. */
  rows: (HeatCell | null)[][];
}

/** Maandblokken (ma–vr) voor de jaarkalender. Weekends tellen nooit mee en staan er dus niet in. */
export function buildYearHeatmap(
  entries: Pick<Entry, "date" | "type" | "time_in" | "time_out">[],
  year: number,
): HeatMonth[] {
  const byDate = new Map(entries.map((e) => [e.date, e]));
  return Array.from({ length: 12 }, (_, month) => {
    const offset = (new Date(year, month, 1).getDay() + 6) % 7; // maandag = 0
    const weeks = new Map<number, (HeatCell | null)[]>();
    for (const date of weekdaysOfMonth(year, month)) {
      const day = Number(date.slice(8, 10));
      const idx = day - 1 + offset;
      const week = Math.floor(idx / 7);
      const row =
        weeks.get(week) ??
        Array.from({ length: 5 }, () => null as HeatCell | null);
      const e = byDate.get(date);
      row[idx % 7] = { date, day, type: e?.type ?? "", kinds: kindsOfEntry(e) };
      weeks.set(week, row);
    }
    const rows = [...weeks.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, r]) => r);
    return { month, rows };
  });
}
