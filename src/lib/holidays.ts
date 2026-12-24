import { applyRules, type EffectiveRow } from "./schedule";
import type { EntryRow, ScheduleRule } from "./types";

/**
 * Vrije dagen van de federale overheid. Ze worden vooraf ingevuld als "feestdag" en tellen als een
 * volle gewerkte dag. Wat je zelf invult of prikt, wint altijd.
 */
const FIRST_YEAR = 2026;

/** Extra brugdag, per jaar beslist (naast de vrijdag na Hemelvaart, die vanaf 2027 vastligt). */
const EXTRA_BRIDGE: Record<number, string> = { 2027: "11-12" };

const FIXED: [string, string][] = [
  ["01-01", "Nieuwjaar"],
  ["05-01", "Dag van de Arbeid"],
  ["07-21", "Nationale feestdag"],
  ["08-15", "O.L.V.-Hemelvaart"],
  ["11-01", "Allerheiligen"],
  ["11-02", "Allerzielen"],
  ["11-11", "Wapenstilstand"],
  ["11-15", "Koningsdag"],
  ["12-25", "Kerstmis"],
  ["12-26", "Tweede kerstdag"],
  // Eindejaarssluiting; vangt ook de vervanging van feestdagen in het weekend op.
  ...["27", "28", "29", "30", "31"].map((d): [string, string] => [
    `12-${d}`,
    "Eindejaarssluiting",
  ]),
];

/** Paaszondag (algoritme van Meeus/Jones/Butcher), als UTC-tijdstip. */
function easter(y: number): number {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h =
    (19 * a +
      b -
      Math.floor(b / 4) -
      Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) +
      15) %
    30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** Alle vrije dagen van een jaar: datum → naam. */
export function holidaysOf(year: number): Map<string, string> {
  const days = new Map(FIXED.map(([md, name]) => [`${year}-${md}`, name]));
  const sunday = easter(year);
  const add = (offset: number, name: string) =>
    days.set(
      new Date(sunday + offset * 86_400_000).toISOString().slice(0, 10),
      name,
    );
  add(1, "Paasmaandag");
  add(39, "O.H. Hemelvaart");
  add(50, "Pinkstermaandag");
  if (year >= 2027) add(40, "Brugdag");
  const bridge = EXTRA_BRIDGE[year];
  if (bridge) days.set(`${year}-${bridge}`, "Brugdag");
  return days;
}

export function applyHolidays(rows: EntryRow[], year: number): EffectiveRow[] {
  if (year < FIRST_YEAR) return rows;
  const stored = new Set(rows.map((r) => r.date));
  const extra: EffectiveRow[] = [];
  for (const [date, name] of holidaysOf(year)) {
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6 || stored.has(date)) continue;
    extra.push({
      date,
      time_in: null,
      time_out: null,
      type: "feestdag",
      comment: name,
      bike: false,
      auto: "dag",
    });
  }
  return [...rows, ...extra].sort((x, y) => x.date.localeCompare(y.date));
}

/** De dagen zoals ze gelden. Feestdagen gaan voor op de deeltijdse regels. */
export function effectiveRows(
  rows: EntryRow[],
  rules: readonly ScheduleRule[],
  year: number,
): EffectiveRow[] {
  return applyRules(applyHolidays(rows, year), rules, year);
}
