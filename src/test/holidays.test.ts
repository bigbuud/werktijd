import { describe, expect, it } from "vitest";
import { restMinutes } from "@/lib/calc";
import { applyHolidays, holidaysOf } from "@/lib/holidays";

describe("feestdagen", () => {
  it("berekent de dagen rond Pasen en de brugdagen van 2027", () => {
    const d = holidaysOf(2027);
    for (const date of [
      "2027-03-29",
      "2027-05-06",
      "2027-05-07",
      "2027-05-17",
      "2027-11-12",
    ])
      expect(d.has(date)).toBe(true);
  });
  it("vult de eindejaarssluiting in als volle gewerkte dag", () => {
    const rows = applyHolidays([], 2026).filter((r) => r.date >= "2026-12-25");
    expect(rows.map((r) => r.date.slice(8))).toEqual([
      "25",
      "28",
      "29",
      "30",
      "31",
    ]);
    expect(restMinutes(rows[0]!, 456)).toBe(0);
  });
  it("laat een eigen invulling staan", () => {
    const own = {
      date: "2027-01-01",
      time_in: "08:00",
      time_out: "12:00",
      type: "",
      comment: "",
      bike: false,
    };
    expect(
      applyHolidays([own], 2027).filter((r) => r.date === own.date),
    ).toEqual([own]);
  });
});
