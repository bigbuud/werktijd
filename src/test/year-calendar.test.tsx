import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LeaveBar } from "@/components/leave-bar";
import { YearHeatmap } from "@/components/year-heatmap";
import { summarize, type Entry } from "@/lib/calc";
import { buildYearHeatmap, kindsOfEntry } from "@/lib/heatmap";

const e = (date: string, type = "", extra: Partial<Entry> = {}): Entry => ({
  date,
  time_in: null,
  time_out: null,
  type,
  bike: false,
  ...extra,
});
const S = {
  daily_minutes: 480,
  leave_days: 30,
  recup_days: 0,
  carry_over_minutes: 0,
  bike_km_one_way: 0,
  bike_rate: 0,
};

describe("verlof: genomen en gepland", () => {
  const entries = [
    e("2026-06-01", "verlof"),
    e("2026-06-02", "verlof 1/2"),
    e("2026-06-10", "verlof"),
    e("2026-06-11", "recup"),
  ];
  it("splitst op vandaag: t.e.m. vandaag is genomen, daarna gepland", () => {
    const r = summarize(entries, S, "2026-06-02");
    expect(r.leaveDone).toBe(1.5);
    expect(r.leavePlanned).toBe(1);
    expect(r.leaveTaken).toBe(2.5);
    expect(r.leaveLeft).toBe(27.5);
  });
  it("vandaag zelf telt als genomen", () => {
    expect(summarize(entries, S, "2026-06-10")).toMatchObject({
      leaveDone: 2.5,
      leavePlanned: 0,
    });
  });
  it("zonder vandaag is niets gepland (zoals voorheen)", () => {
    expect(summarize(entries, S)).toMatchObject({
      leaveDone: 2.5,
      leavePlanned: 0,
      leaveTaken: 2.5,
    });
  });
});

describe("LeaveBar", () => {
  it("beschrijft genomen, gepland en vrij voor schermlezers", () => {
    const { getByRole } = render(<LeaveBar done={10} planned={5} total={30} />);
    expect(getByRole("img").getAttribute("aria-label")).toBe(
      "10 genomen, 5 gepland, 15 nog vrij van 30",
    );
  });
  it("zegt het als je meer boekt dan je hebt", () => {
    const { getByRole } = render(<LeaveBar done={28} planned={5} total={30} />);
    expect(getByRole("img").getAttribute("aria-label")).toContain(
      "meer geboekt dan je hebt",
    );
  });
});

describe("jaarkalender", () => {
  it("kleurt per soort; halve dag = afwezigheid + gewerkt, combinatie = beide soorten", () => {
    expect(kindsOfEntry(undefined)).toEqual(["leeg"]);
    expect(kindsOfEntry(e("2026-01-05"))).toEqual(["leeg"]);
    expect(kindsOfEntry(e("2026-01-05", "", { time_in: "07:00" }))).toEqual([
      "werk",
    ]);
    expect(kindsOfEntry(e("2026-01-05", "verlof"))).toEqual(["verlof"]);
    expect(kindsOfEntry(e("2026-01-05", "ziek 1/2"))).toEqual(["ziek", "werk"]);
    expect(kindsOfEntry(e("2026-01-05", "verlof 1/2 + recup 1/2"))).toEqual([
      "verlof",
      "recup",
    ]);
    expect(kindsOfEntry(e("2026-01-05", "zorgverlof 1/2 + recup 1/2"))).toEqual(
      ["gezin", "recup"],
    );
    expect(
      kindsOfEntry(e("2026-01-05", "zorgverlof 1/2 + thuiswerk 1/2")),
    ).toEqual(["gezin", "thuis"]);
    expect(kindsOfEntry(e("2026-01-05", "zorgverlof"))).toEqual(["gezin"]);
    expect(kindsOfEntry(e("2026-01-05", "soc.verlof"))).toEqual(["overig"]);
    expect(
      kindsOfEntry(e("2026-01-05", "donatie +2u met middagpauze")),
    ).toEqual(["donatie"]);
  });

  it("zet de werkdagen in weken van ma tot vr, zonder lege eerste rij", () => {
    const months = buildYearHeatmap([e("2026-08-03", "verlof")], 2026);
    expect(months).toHaveLength(12);
    // 1 augustus 2026 is een zaterdag: de eerste rij begint dus op maandag 3 augustus.
    const aug = months[7]!;
    expect(aug.rows[0]!.map((c) => c?.day)).toEqual([3, 4, 5, 6, 7]);
    expect(aug.rows[0]![0]!.kinds).toEqual(["verlof"]);
    expect(aug.rows.flat().filter(Boolean)).toHaveLength(21);
    // januari 2026 begint op donderdag: ma-di-wo van de eerste week zijn leeg
    const jan = months[0]!;
    expect(jan.rows[0]!.map((c) => c?.day ?? null)).toEqual([
      null,
      null,
      null,
      1,
      2,
    ]);
    expect(jan.rows.flat().filter(Boolean)).toHaveLength(22);
  });

  it("toont alle maanden, de legenda en een samenvatting per maand", () => {
    const entries = [
      e("2027-03-01", "verlof"),
      e("2027-03-02", "verlof"),
      e("2027-03-03", "ziek 1/2"),
      e("2027-03-04", "", { time_in: "07:00" }),
    ];
    const { container, getAllByRole, getByText } = render(
      <YearHeatmap entries={entries} year={2027} now={new Date(2027, 2, 2)} />,
    );
    const months = getAllByRole("img");
    expect(months).toHaveLength(12);
    expect(months[2]!.getAttribute("aria-label")).toBe(
      "maart: 2 verlof, 1 ziek",
    );
    expect(months[0]!.getAttribute("aria-label")).toBe(
      "januari: geen bijzondere dagen",
    );
    expect(getByText("Halve dag")).toBeTruthy();
    expect(getByText("Gepland")).toBeTruthy();
    expect(container.querySelectorAll("[title]").length).toBe(
      buildYearHeatmap(entries, 2027)
        .flatMap((m) => m.rows.flat())
        .filter(Boolean).length,
    );
  });
});
