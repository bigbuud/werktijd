export const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD in lokale tijd (niet via toISOString, dat verschuift rond middernacht). */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const MONTHS = [
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
];

const WEEKDAYS = ["zo", "ma", "di", "wo", "do", "vr", "za"];

/** Alle werkdagen (ma–vr) van een maand. `month` is 0–11. */
export function weekdaysOfMonth(year: number, month: number): string[] {
  const out: string[] = [];
  const d = new Date(year, month, 1);
  while (d.getMonth() === month) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) out.push(isoDate(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Is deze datum (YYYY-MM-DD) een zaterdag of zondag? Weekends tellen nooit mee. */
export function isWeekendDate(iso: string): boolean {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const wd = new Date(y, m - 1, d).getDay();
  return wd === 0 || wd === 6;
}

export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAYS[dt.getDay()]} ${pad(d)}/${pad(m)}`;
}

/** "1:30", "+1:30", "-0:45" of "" → minuten (null bij ongeldige invoer). */
export function parseHM(s: string): number | null {
  const t = s.trim().replace("−", "-");
  if (t === "") return 0;
  const m = /^([+-]?)(\d{1,3}):([0-5]\d)$/.exec(t);
  if (!m) return null;
  const mins = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === "-" ? -mins : mins;
}

export function formatHM(minutes: number): string {
  const sign = minutes < 0 ? "-" : "";
  const a = Math.abs(Math.round(minutes));
  return `${sign}${Math.floor(a / 60)}:${pad(a % 60)}`;
}

/**
 * Leest een ingetikt uur: "730", "7:30", "07.30", "7u30", "1530" of "9" geven "07:30", "09:00", ...
 * Leeg geeft "", iets ongeldigs geeft null.
 */
export function parseTimeInput(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (s === "") return "";
  const m = /^(\d{1,2})[:.hu]?(\d{2})?$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Het huidige uur als "HH:MM". */
export function nowHM(d: Date = new Date()): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Eind december (20 t.e.m. 31 december): tijd om te tonen hoe je verlof meeneemt naar volgend jaar. */
export function isCarryOverSeason(now: Date): boolean {
  return now.getMonth() === 11 && now.getDate() >= 20;
}

export type Season = "winter" | "zomer";

/** Winter = december, januari en februari (meteorologisch); de rest van het jaar is het zomer. */
export function seasonOf(now: Date): Season {
  const m = now.getMonth();
  return m === 11 || m <= 1 ? "winter" : "zomer";
}

export type YearSeason = "lente" | "zomer" | "herfst" | "winter";

/** De vier meteorologische seizoenen: lente mrt–mei, zomer jun–aug, herfst sep–nov, winter dec–feb. */
export function yearSeasonOf(now: Date): YearSeason {
  const m = now.getMonth();
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "lente";
  if (m <= 7) return "zomer";
  return "herfst";
}
