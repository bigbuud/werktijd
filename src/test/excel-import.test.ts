import { describe, expect, it } from "vitest";

import { parseSheetRows } from "@/lib/excel-import";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const t = (hm: string) => new Date(`1904-01-01T${hm}:00.000Z`);

const rows: unknown[][] = [
  [null, null, null, null],
  [null, "IN", "OUT", "Gepresteerd", "REST", "Verlof/recup", "Commentaar", "Met de fiets?"],
  ["Overdracht vorig jaar", null, null, new Date("1903-12-31T21:30:00.000Z"), null, null, "kms", 28],
  [d("2026-01-02"), null, null, t("08:00"), null, "verlof", "laatste dag", null],
  [d("2026-01-05"), t("07:08"), t("16:18"), t("08:40"), null, null, null, "ja"],
  [d("2026-01-06"), null, null, null, null, null, null, null], // lege dag
  [d("2026-01-07"), t("07:00"), t("15:00"), null, null, "Recup  1/2", null, null],
  [d("2026-01-08"), null, null, null, null, "mysterie", "x", null],
  [d("2025-12-31"), t("07:00"), t("15:00"), null, null, null, null, null], // ander jaar
];

describe("parseSheetRows", () => {
  const r = parseSheetRows(rows, 2026);
  it("neemt enkel ingevulde dagen van het gevraagde jaar over", () => {
    expect(r.entries.map((e) => e.date)).toEqual(["2026-01-02", "2026-01-05", "2026-01-07", "2026-01-08"]);
  });
  it("leest tijden, type, opmerking en fiets", () => {
    expect(r.entries[0]).toEqual({
      date: "2026-01-02",
      time_in: null,
      time_out: null,
      type: "verlof",
      comment: "laatste dag",
      bike: false,
    });
    expect(r.entries[1]).toMatchObject({ time_in: "07:08", time_out: "16:18", bike: true });
  });
  it("normaliseert het type en meldt onbekende types", () => {
    expect(r.entries[2]!.type).toBe("recup 1/2");
    expect(r.entries[3]!.type).toBe("");
    expect(r.warnings.join(" ")).toMatch(/mysterie/);
  });
  it("leest overdracht (ook negatief) en kilometers", () => {
    expect(r.carryOverMinutes).toBe(-150);
    expect(r.bikeKmOneWay).toBe(28);
  });
  it("werkt ook met tekst- en fractietijden", () => {
    const x = parseSheetRows(
      [[null, "IN", "OUT"], [d("2026-02-02"), "08:15", 17 / 24, "x"]],
      2026,
    );
    expect(x.entries[0]).toMatchObject({ time_in: "08:15", time_out: "17:00" });
  });
});
