import { describe, expect, it } from "vitest";

import {
  summarize,
  workedMinutes,
  restMinutes,
  ALL_TYPES,
  TYPE_GROUPS,
  type Settings,
} from "@/lib/calc";
import {
  applyRules,
  describeRule,
  ruleType,
  rulesOverlap,
} from "@/lib/schedule";
import type { EntryRow, ScheduleRule } from "@/lib/types";

const rule = (p: Partial<ScheduleRule> = {}): ScheduleRule => ({
  id: "r1",
  kind: "deeltijdswerken",
  part: "dag",
  weekdays: [3],
  date_from: "2027-01-01",
  date_to: "2027-06-30",
  ...p,
});
const row = (
  date: string,
  type = "",
  extra: Partial<EntryRow> = {},
): EntryRow => ({
  date,
  time_in: null,
  time_out: null,
  type,
  comment: "",
  bike: false,
  ...extra,
});

describe("ruleType", () => {
  it("hele dag of halve dag", () => {
    expect(ruleType({ kind: "deeltijdswerken", part: "dag" })).toBe(
      "deeltijdswerken",
    );
    expect(ruleType({ kind: "deeltijdswerken", part: "voormiddag" })).toBe(
      "deeltijdswerken 1/2",
    );
    expect(ruleType({ kind: "deeltijdse prestaties", part: "namiddag" })).toBe(
      "deeltijdse prestaties 1/2",
    );
  });
  it("geeft enkel bestaande types terug", () => {
    for (const kind of ["deeltijdse prestaties", "deeltijdswerken"] as const)
      for (const part of ["dag", "voormiddag", "namiddag"] as const)
        expect(ALL_TYPES).toContain(ruleType({ kind, part }));
  });
  it("elk type staat precies één keer in de keuzelijst", () => {
    const all = TYPE_GROUPS.flatMap((g) => g.types);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain("deeltijdse prestaties 1/2");
  });
});

describe("applyRules", () => {
  it("vult elke woensdag in de periode in", () => {
    const out = applyRules([], [rule()], 2027);
    const dates = out.map((r) => r.date);
    expect(dates[0]).toBe("2027-01-06"); // eerste woensdag van 2027
    expect(dates.at(-1)).toBe("2027-06-30"); // 30 juni 2027 is een woensdag
    expect(out).toHaveLength(26);
    expect(
      out.every((r) => new Date(`${r.date}T00:00:00Z`).getUTCDay() === 3),
    ).toBe(true);
    expect(out[0]).toMatchObject({
      type: "deeltijdswerken",
      auto: "dag",
      time_in: null,
    });
  });

  it("laat een zelf bewaarde dag ongemoeid, ook zonder type", () => {
    const own = row("2027-01-06", "", {
      time_in: "08:00:00",
      time_out: "16:00:00",
    });
    const out = applyRules([own], [rule()], 2027);
    expect(out.find((r) => r.date === "2027-01-06")).toBe(own);
    expect(out.find((r) => r.date === "2027-01-06")?.auto).toBeUndefined();
  });

  it("slaat weekends over, ook als ze verkeerd gekozen werden", () => {
    const out = applyRules([], [rule({ weekdays: [1, 2, 3, 4, 5] })], 2027);
    expect(
      out.some((r) =>
        [0, 6].includes(new Date(`${r.date}T00:00:00Z`).getUTCDay()),
      ),
    ).toBe(false);
  });

  it("zonder einddatum loopt de regel het hele jaar door", () => {
    const out = applyRules(
      [],
      [rule({ date_to: null, date_from: "2027-12-01" })],
      2027,
    );
    expect(out[0]?.date).toBe("2027-12-01");
    expect(out.at(-1)?.date).toBe("2027-12-29");
  });

  it("een regel van een ander jaar doet niets", () => {
    const r = rule({ date_from: "2028-01-01", date_to: null });
    const rows = [row("2027-03-03", "verlof")];
    expect(applyRules(rows, [r], 2027)).toBe(rows);
  });

  it("de dagen blijven op datum gesorteerd", () => {
    const out = applyRules(
      [row("2027-02-01", "verlof"), row("2027-12-31", "ziek")],
      [rule()],
      2027,
    );
    const dates = out.map((r) => r.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("voormiddag en namiddag geven een halve dag", () => {
    const out = applyRules(
      [],
      [rule({ part: "namiddag", weekdays: [1] })],
      2027,
    );
    expect(out[0]).toMatchObject({
      type: "deeltijdswerken 1/2",
      auto: "namiddag",
    });
  });
});

describe("rulesOverlap", () => {
  const base = {
    weekdays: [3],
    date_from: "2027-01-01",
    date_to: "2027-06-30",
  };
  it("zelfde dag en overlappende periode", () => {
    expect(
      rulesOverlap(base, { ...base, date_from: "2027-06-30", date_to: null }),
    ).toBe(true);
  });
  it("andere dag of andere periode mogen naast elkaar", () => {
    expect(rulesOverlap(base, { ...base, weekdays: [1, 2] })).toBe(false);
    expect(
      rulesOverlap(base, { ...base, date_from: "2027-07-01", date_to: null }),
    ).toBe(false);
  });
});

describe("describeRule", () => {
  it("leest als een zin", () => {
    expect(describeRule(rule({ part: "voormiddag" }))).toBe(
      "Elke woensdag · voormiddag · van 1/1/2027 tot 30/6/2027",
    );
    expect(
      describeRule(rule({ weekdays: [1, 2, 3, 4, 5], date_to: null })),
    ).toBe("Elke werkdag · hele dag · vanaf 1/1/2027");
    expect(describeRule(rule({ weekdays: [1, 3] }))).toBe(
      "Elke ma, wo · hele dag · van 1/1/2027 tot 30/6/2027",
    );
  });
});

describe("nieuwe dagtypes in de berekening", () => {
  const settings: Settings = {
    daily_minutes: 480,
    leave_days: 26,
    recup_days: 12,
    carry_over_minutes: 0,
    bike_km_one_way: 0,
    bike_rate: 0.37,
  };
  const e = (
    type: string,
    tin: string | null = null,
    tout: string | null = null,
  ) => ({
    date: "2027-03-03",
    time_in: tin,
    time_out: tout,
    type,
    bike: false,
  });

  it("een hele dag telt als volle dagnorm, zonder tekort", () => {
    expect(workedMinutes(e("deeltijdse prestaties"), 480)).toBe(480);
    expect(restMinutes(e("deeltijdse prestaties"), 480)).toBe(0);
  });
  it("een halve dag telt een halve norm plus wat je prikte", () => {
    expect(
      workedMinutes(e("deeltijdse prestaties 1/2", "13:00", "17:00"), 480),
    ).toBe(240 + 240);
    expect(restMinutes(e("deeltijdswerken 1/2", "08:00", "12:00"), 480)).toBe(
      0,
    );
  });
  it("ze gaan niet van verlof of recup af", () => {
    const s = summarize(
      [
        e("deeltijdse prestaties"),
        { ...e("deeltijdswerken 1/2"), date: "2027-03-04" },
      ],
      settings,
    );
    expect(s.leaveTaken).toBe(0);
    expect(s.recupTaken).toBe(0);
  });
});
