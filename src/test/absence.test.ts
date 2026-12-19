import { describe, expect, it } from "vitest";

import { summarize, summarizeAbsence, type Entry } from "@/lib/calc";

const e = (date: string, type: string, bike = false): Entry => ({ date, time_in: null, time_out: null, type, bike });

describe("jaaroverzicht afwezigheid", () => {
  it("telt hele en halve dagen per soort, per maand en samen", () => {
    const r = summarizeAbsence([
      e("2026-01-05", "verlof"),
      e("2026-01-06", "verlof 1/2"),
      e("2026-02-02", "recup"),
      e("2026-02-03", "ziek"),
      e("2026-02-04", "ziek 1/2"),
      e("2026-03-02", "thuiswerk"),
      e("2026-03-03", "thuiswerk 1/2"),
      e("2026-03-04", "zorgverlof 1/2"),
      e("2026-03-05", "omstandigheidsverlof"),
      e("2026-04-01", "soc.verlof"),
      e("2026-04-02", "donatie +2u met middagpauze"),
    ]);
    expect(r.months[0]).toMatchObject({ verlof: 1.5, afwezig: 1.5 });
    expect(r.months[1]).toMatchObject({ recup: 1, ziek: 2, afwezig: 3 });
    expect(r.months[2]).toMatchObject({ thuiswerk: 1.5, gezin: 1.5, afwezig: 1.5 });
    expect(r.months[3]).toMatchObject({ soc: 1, donatie: 1, afwezig: 1 });
    expect(r.total).toMatchObject({ verlof: 1.5, recup: 1, ziek: 2, thuiswerk: 1.5, gezin: 1.5, soc: 1, donatie: 1, afwezig: 7 });
  });

  it("een combinatie van halve dagen telt bij beide soorten een halve dag", () => {
    const r = summarizeAbsence([e("2026-05-04", "verlof 1/2 + recup 1/2"), e("2026-05-05", "recup 1/2 + thuiswerk 1/2")]);
    expect(r.total).toMatchObject({ verlof: 0.5, recup: 1, thuiswerk: 0.5, afwezig: 1.5 });
  });

  it("dienstvrijstelling en deeltijdswerken tellen niet mee als afwezig", () => {
    const r = summarizeAbsence([e("2026-06-02", "dienstvrijstelling"), e("2026-06-03", "deeltijdswerken")]);
    expect(r.total.afwezig).toBe(0);
  });

  it("weekenddagen en gewone werkdagen tellen niet mee", () => {
    const r = summarizeAbsence([e("2026-01-03", "verlof"), e("2026-01-04", "ziek"), e("2026-01-05", "")]);
    expect(r.total.afwezig).toBe(0);
  });

  it("komt overeen met de tellers van summarize (verlof, recup, ziek)", () => {
    const list = [
      e("2026-01-05", "verlof"),
      e("2026-01-06", "verlof 1/2 + recup 1/2"),
      e("2026-01-07", "recup 1/2"),
      e("2026-01-08", "ziek 1/2"),
      e("2026-01-09", "ziek"),
    ];
    const S = { daily_minutes: 480, leave_days: 44, recup_days: 12, carry_over_minutes: 0, bike_km_one_way: 0, bike_rate: 0 };
    const a = summarizeAbsence(list).total;
    const s = summarize(list, S);
    expect(a.verlof).toBe(s.leaveTaken);
    expect(a.recup).toBe(s.recupTaken);
    expect(a.ziek).toBe(s.sickDays);
  });
});

describe("verlof vandaag", () => {
  it("herkent verlofsoorten, ook halve dagen en combinaties", async () => {
    const { isLeaveType } = await import("@/lib/calc");
    for (const t of ["verlof", "verlof 1/2", "recup", "soc.verlof", "zorgverlof 1/2", "verlof 1/2 + thuiswerk 1/2", "recup 1/2 + thuiswerk 1/2"])
      expect(isLeaveType(t), t).toBe(true);
    for (const t of ["", "ziek", "ziek 1/2", "thuiswerk", "thuiswerk 1/2", "deeltijdswerken", "donatie +2u met middagpauze"])
      expect(isLeaveType(t), t).toBe(false);
  });
});
