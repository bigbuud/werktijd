import type { EntryRow, RuleKind, RulePart, ScheduleRule } from "./types";

export const RULE_KINDS: readonly RuleKind[] = [
  "deeltijdse prestaties",
  "deeltijdswerken",
];
export const RULE_PARTS: readonly RulePart[] = [
  "dag",
  "voormiddag",
  "namiddag",
];

export const RULE_KIND_LABELS: Record<RuleKind, string> = {
  "deeltijdse prestaties": "Deeltijdse prestaties (na ziekte)",
  deeltijdswerken: "Deeltijds werken (ouderschapsverlof)",
};
export const RULE_PART_LABELS: Record<RulePart, string> = {
  dag: "Hele dag",
  voormiddag: "Voormiddag",
  namiddag: "Namiddag",
};

export const WEEKDAY_NAMES = [
  "maandag",
  "dinsdag",
  "woensdag",
  "donderdag",
  "vrijdag",
] as const;
const WEEKDAY_SHORT = ["ma", "di", "wo", "do", "vr"] as const;

/** Het dagtype dat een regel op een dag invult: een hele dag, of een halve (voor- of namiddag). */
export function ruleType(rule: Pick<ScheduleRule, "kind" | "part">): string {
  return rule.part === "dag" ? rule.kind : `${rule.kind} 1/2`;
}

/** Een dag uit de lijst, met een merkteken als hij door een regel is ingevuld (en dus nog niet bewaard is). */
export type EffectiveRow = EntryRow & { auto?: RulePart };

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Of twee regels op minstens één dag tegelijk gelden (zelfde weekdag én overlappende periode). */
export function rulesOverlap(
  a: Pick<ScheduleRule, "weekdays" | "date_from" | "date_to">,
  b: Pick<ScheduleRule, "weekdays" | "date_from" | "date_to">,
): boolean {
  if (!a.weekdays.some((d) => b.weekdays.includes(d))) return false;
  const aEnd = a.date_to ?? "9999-12-31";
  const bEnd = b.date_to ?? "9999-12-31";
  return a.date_from <= bEnd && b.date_from <= aEnd;
}

/**
 * Legt de regels over de dagen van één jaar. Een dag waarvoor al een rij bewaard is, blijft zoals hij is
 * (wat je zelf invult of prikt, wint altijd). Alle andere werkdagen die onder een regel vallen, krijgen
 * een ingevulde dag met het type van de regel. Weekends tellen nooit mee.
 */
export function applyRules(
  rows: EntryRow[],
  rules: readonly ScheduleRule[],
  year: number,
): EffectiveRow[] {
  if (rules.length === 0) return rows;
  const stored = new Set(rows.map((r) => r.date));
  const extra: EffectiveRow[] = [];
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year, 11, 31);
  for (let t = start; t <= end; t += 86_400_000) {
    const wd = new Date(t).getUTCDay(); // 0 = zondag
    if (wd === 0 || wd === 6) continue;
    const date = iso(t);
    if (stored.has(date)) continue;
    const rule = rules.find(
      (r) =>
        r.weekdays.includes(wd) &&
        r.date_from <= date &&
        (r.date_to === null || date <= r.date_to),
    );
    if (!rule) continue;
    extra.push({
      date,
      time_in: null,
      time_out: null,
      type: ruleType(rule),
      comment: "",
      bike: false,
      auto: rule.part,
    });
  }
  if (extra.length === 0) return rows;
  return [...rows, ...extra].sort((x, y) =>
    x.date < y.date ? -1 : x.date > y.date ? 1 : 0,
  );
}

const fmtDate = (d: string) => {
  const [y, m, day] = d.split("-");
  return `${Number(day)}/${Number(m)}/${y}`;
};

/** Zin voor in de lijst, bv. "Elke woensdag · voormiddag · van 1/1/2027 tot 30/6/2027". */
export function describeRule(rule: ScheduleRule): string {
  const days = [...rule.weekdays].sort((a, b) => a - b);
  const names = days.map((d) => WEEKDAY_NAMES[d - 1] ?? "");
  const everyDay = days.length === 5;
  const dayText = everyDay
    ? "Elke werkdag"
    : days.length === 1
      ? `Elke ${names[0]}`
      : `Elke ${days.map((d) => WEEKDAY_SHORT[d - 1] ?? "").join(", ")}`;
  const period = rule.date_to
    ? `van ${fmtDate(rule.date_from)} tot ${fmtDate(rule.date_to)}`
    : `vanaf ${fmtDate(rule.date_from)}`;
  return `${dayText} · ${RULE_PART_LABELS[rule.part].toLowerCase()} · ${period}`;
}
