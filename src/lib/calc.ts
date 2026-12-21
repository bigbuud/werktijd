import { isWeekendDate, isoDate } from "./dates";

// Rekenregels overgenomen uit het Excel-werkboek (blad 2026), met de foutjes eruit.
export const FULL_DAY_TYPES = [
  "verlof",
  "recup",
  "ziek",
  "soc.verlof",
  "dienstvrijstelling",
  "ouderschapsverlof",
  "omstandigheidsverlof",
  "zorgverlof",
  "deeltijdswerken",
  "thuiswerk",
] as const;
export const HALF_DAY_TYPES = ["verlof 1/2", "recup 1/2", "ziek 1/2", "thuiswerk 1/2", "zorgverlof 1/2"] as const;
export const DONATION_TYPES = [
  "donatie +1u met middagpauze",
  "donatie +2u met middagpauze",
  "donatie +3u met middagpauze",
  "donatie +1u zonder middagpauze",
  "donatie +2u zonder middagpauze",
  "donatie +3u zonder middagpauze",
] as const;
/** Twee halve dagen afwezig op één dag: samen een volle dag, zonder te prikken. */
export const COMBO_TYPES = [
  "verlof 1/2 + recup 1/2",
  "recup 1/2 + thuiswerk 1/2",
  "verlof 1/2 + thuiswerk 1/2",
] as const;
export const ALL_TYPES: string[] = [
  "",
  ...FULL_DAY_TYPES,
  ...HALF_DAY_TYPES,
  ...COMBO_TYPES,
  ...DONATION_TYPES,
];

/** Keuzelijst voor het dagtype, per thema gegroepeerd. Elk type staat in precies één groep. */
export const TYPE_GROUPS: { label: string; types: readonly string[] }[] = [
  {
    label: "Verlof en recup",
    types: ["verlof", "verlof 1/2", "recup", "recup 1/2", "dienstvrijstelling", "soc.verlof", "deeltijdswerken"],
  },
  { label: "Thuiswerk", types: ["thuiswerk", "thuiswerk 1/2"] },
  { label: "Combinaties van halve dagen", types: COMBO_TYPES },
  { label: "Ziekte", types: ["ziek", "ziek 1/2"] },
  { label: "Gezin", types: ["omstandigheidsverlof", "zorgverlof", "zorgverlof 1/2", "ouderschapsverlof"] },
  { label: "Bloeddonatie", types: DONATION_TYPES },
];

/** De onderdelen van een dagtype: een combinatie telt als twee halve dagen, de rest als één. */
export function partsOf(type: string): string[] {
  return (COMBO_TYPES as readonly string[]).includes(type) ? type.split(" + ") : [type];
}

/** Soorten verlof waarbij je op die dag niet (volledig) hoort te werken; ziekte, thuiswerk en donatie horen er niet bij. */
const LEAVE_PARTS = new Set([
  "verlof",
  "verlof 1/2",
  "recup",
  "recup 1/2",
  "soc.verlof",
  "dienstvrijstelling",
  "ouderschapsverlof",
  "omstandigheidsverlof",
  "zorgverlof",
  "zorgverlof 1/2",
]);

/** Staat er voor deze dag verlof ingepland (hele dag, halve dag of een combinatie met verlof/recup)? */
export function isLeaveType(type: string): boolean {
  return partsOf(type).some((p) => LEAVE_PARTS.has(p));
}

const isFullDayType = (type: string) =>
  (FULL_DAY_TYPES as readonly string[]).includes(type) || (COMBO_TYPES as readonly string[]).includes(type);

export const LUNCH_MINUTES = 30;
/** Middagpauze valt tussen 12:00 en 14:00. Wie om 14:00 of vroeger vertrekt, trekt geen pauze af; na 14:00 begint de namiddag. */
export const LUNCH_FROM = "14:00";

/** Af te trekken middagpauze voor een gewone dag die om `timeOut` eindigt. */
export function lunchDeduction(timeOut: string | null | undefined): number {
  const t = toMinutes(timeOut ?? null);
  const l = toMinutes(LUNCH_FROM);
  return t !== null && l !== null && t > l ? LUNCH_MINUTES : 0;
}

export interface Entry {
  date: string; // YYYY-MM-DD
  time_in: string | null; // HH:MM or HH:MM:SS
  time_out: string | null;
  type: string;
  bike: boolean;
}

export interface Settings {
  daily_minutes: number;
  leave_days: number;
  recup_days: number;
  carry_over_minutes: number;
  bike_km_one_way: number;
  bike_rate: number;
}

export function toMinutes(t: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.split(":");
  const hh = Number(h);
  const mm = Number(m);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return hh * 60 + mm;
}

/** Gepresteerde minuten voor één dag, of null als er niets te rekenen valt. */
export function workedMinutes(e: Entry, dailyMinutes: number): number | null {
  const tin = toMinutes(e.time_in);
  const tout = toMinutes(e.time_out);
  const span = tin !== null && tout !== null ? tout - tin : null;
  if (isFullDayType(e.type)) return dailyMinutes;
  if ((HALF_DAY_TYPES as readonly string[]).includes(e.type)) {
    return (span ?? 0) + dailyMinutes / 2;
  }
  const don = /^donatie \+(\d)u (met|zonder) middagpauze$/.exec(e.type);
  if (don) {
    if (span === null) return null;
    const extra = Number(don[1]) * 60;
    return span + extra - (don[2] === "met" ? LUNCH_MINUTES : 0);
  }
  if (span === null) return null;
  return span - lunchDeduction(e.time_out);
}

/** Overuren (+) of tekort (−) voor één dag. Zoals in Excel: alleen als er een in-uur is, of bij een hele afwezigheidsdag (0). */
export function restMinutes(e: Entry, dailyMinutes: number): number | null {
  const w = workedMinutes(e, dailyMinutes);
  if (w === null) return null;
  if (!isFullDayType(e.type) && !e.time_in) return null;
  return w - dailyMinutes;
}

export interface Summary {
  balanceMinutes: number;
  /** Alle ingeplande verlofdagen van het jaar (genomen + gepland). */
  leaveTaken: number;
  /** Daarvan al voorbij (tot en met vandaag). */
  leaveDone: number;
  /** Daarvan nog in de toekomst. Altijd 0 als `summarize` geen vandaag meekreeg. */
  leavePlanned: number;
  leaveLeft: number;
  recupTaken: number;
  recupLeft: number;
  sickDays: number;
  bikeDays: number;
  bikeKm: number;
  bikePremium: number;
}

/** `today` (YYYY-MM-DD) splitst het verlof in al genomen (t.e.m. vandaag) en nog gepland. */
export function summarize(
  entries: Entry[],
  s: Settings,
  today?: string,
): Summary {
  let balance = s.carry_over_minutes;
  let leave = 0;
  let leavePlanned = 0;
  let recup = 0;
  let sick = 0;
  let bikeDays = 0;
  for (const e of entries) {
    // Zaterdag en zondag tellen nooit mee, ook niet als er per ongeluk een dag voor bewaard is.
    if (isWeekendDate(e.date)) continue;
    balance += restMinutes(e, s.daily_minutes) ?? 0;
    for (const part of partsOf(e.type)) {
      const days = part === "verlof" ? 1 : part === "verlof 1/2" ? 0.5 : 0;
      leave += days;
      if (today && e.date > today) leavePlanned += days;
      if (part === "recup") recup += 1;
      if (part === "recup 1/2") recup += 0.5;
    }
    if (e.type === "ziek") sick += 1;
    // Halve ziektedag = halftijds terug aan het werk, maar nog deels ziek: telt als hele dag voor de teller.
    if (e.type === "ziek 1/2") sick += 1;
    if (e.bike) bikeDays += 1;
  }
  const bikeKm = bikeDays * s.bike_km_one_way * 2;
  return {
    balanceMinutes: balance,
    leaveTaken: leave,
    leaveDone: leave - leavePlanned,
    leavePlanned,
    leaveLeft: s.leave_days - leave,
    recupTaken: recup,
    recupLeft: s.recup_days - recup,
    sickDays: sick,
    bikeDays,
    bikeKm,
    bikePremium: Math.round(bikeKm * s.bike_rate * 100) / 100,
  };
}

/**
 * Dagen per soort afwezigheid. Halve dagen tellen 0,5; "afwezig" is verlof + recup + ziek + gezin + sociaal verlof.
 * Dienstvrijstelling en deeltijdswerken worden hier bewust niet geteld.
 */
export interface AbsenceCounts {
  verlof: number;
  recup: number;
  ziek: number;
  /** Omstandigheids-, zorg- en ouderschapsverlof. */
  gezin: number;
  /** Sociaal verlof (soc.verlof). */
  soc: number;
  /** Thuiswerk telt niet als afwezig. */
  thuiswerk: number;
  /** Aantal bloeddonaties (geen afwezigheid: je werkt die dag gewoon). */
  donatie: number;
  afwezig: number;
}

export const emptyCounts = (): AbsenceCounts => ({
  verlof: 0,
  recup: 0,
  ziek: 0,
  gezin: 0,
  soc: 0,
  thuiswerk: 0,
  donatie: 0,
  afwezig: 0,
});

const GEZIN_PARTS: Record<string, number> = {
  omstandigheidsverlof: 1,
  zorgverlof: 1,
  "zorgverlof 1/2": 0.5,
  ouderschapsverlof: 1,
};

export interface YearAbsence {
  total: AbsenceCounts;
  /** Index 0 = januari. */
  months: AbsenceCounts[];
}

/**
 * Telt de afwezigheden van een jaar, in totaal en per maand. Zelfde regels als `summarize`:
 * weekenddagen tellen nooit mee en "ziek 1/2" telt als een hele ziektedag.
 */
export function summarizeAbsence(entries: Entry[]): YearAbsence {
  const months = Array.from({ length: 12 }, emptyCounts);
  for (const e of entries) {
    if (isWeekendDate(e.date)) continue;
    const m = months[Number(e.date.slice(5, 7)) - 1];
    if (!m) continue;
    for (const part of partsOf(e.type)) {
      if (part === "verlof") m.verlof += 1;
      else if (part === "verlof 1/2") m.verlof += 0.5;
      else if (part === "recup") m.recup += 1;
      else if (part === "recup 1/2") m.recup += 0.5;
      else if (part === "ziek" || part === "ziek 1/2") m.ziek += 1;
      else if (part === "thuiswerk") m.thuiswerk += 1;
      else if (part === "thuiswerk 1/2") m.thuiswerk += 0.5;
      else if (part === "soc.verlof") m.soc += 1;
      else if (part in GEZIN_PARTS) m.gezin += GEZIN_PARTS[part]!;
    }
    if (e.type.startsWith("donatie ")) m.donatie += 1;
  }
  const total = emptyCounts();
  for (const m of months) {
    m.afwezig = m.verlof + m.recup + m.ziek + m.gezin + m.soc;
    for (const k of Object.keys(total) as (keyof AbsenceCounts)[]) total[k] += m[k];
  }
  return { total, months };
}

/** Gemiddelde uren per week over de laatste 4 maanden tot `today`. */
export function weeklyAverageHours(entries: Entry[], dailyMinutes: number, today: Date): number {
  const from = new Date(today);
  from.setMonth(from.getMonth() - 4);
  const f = isoDate(from);
  const t = isoDate(today);
  let total = 0;
  for (const e of entries) {
    if (isWeekendDate(e.date)) continue;
    if (e.date >= f && e.date <= t) total += workedMinutes(e, dailyMinutes) ?? 0;
  }
  const weeks = (today.getTime() - from.getTime()) / (7 * 86400000);
  return weeks > 0 ? total / 60 / weeks : 0;
}

export function fmtMinutes(m: number | null): string {
  if (m === null) return "";
  const sign = m < 0 ? "−" : m > 0 ? "+" : "";
  const a = Math.abs(Math.round(m));
  return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
}

export function fmtDuration(m: number | null): string {
  if (m === null) return "";
  const a = Math.round(m);
  return `${Math.floor(a / 60)}:${String(Math.abs(a % 60)).padStart(2, "0")}`;
}

export function toCsv(rows: (Entry & { comment: string })[], dailyMinutes: number): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const head = ["datum", "in", "uit", "type", "gepresteerd", "rest_tekort", "fiets", "commentaar"];
  const lines = rows.map((r) =>
    [
      r.date,
      r.time_in?.slice(0, 5) ?? "",
      r.time_out?.slice(0, 5) ?? "",
      r.type,
      fmtDuration(workedMinutes(r, dailyMinutes)),
      fmtMinutes(restMinutes(r, dailyMinutes)),
      r.bike ? "ja" : "nee",
      r.comment,
    ]
      .map(esc)
      .join(";"),
  );
  return [head.join(";"), ...lines].join("\n");
}
