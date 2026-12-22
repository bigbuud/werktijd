import { describe, expect, it } from "vitest";
import { ALL_TYPES, COMBO_TYPES, TYPE_GROUPS, restMinutes, summarize, workedMinutes, type Entry } from "@/lib/calc";

const e = (p: Partial<Entry>): Entry => ({ date: "2026-01-05", time_in: null, time_out: null, type: "", bike: false, ...p });
const S = { daily_minutes: 480, leave_days: 44, recup_days: 12, carry_over_minutes: 0, bike_km_one_way: 28, bike_rate: 0.37 };

describe("rekenregels", () => {
  it("vertrek tussen 12 en 14 uur (of om 14:00): geen middagpauze af", () => {
    expect(workedMinutes(e({ time_in: "08:00", time_out: "14:00" }), 480)).toBe(360);
    expect(workedMinutes(e({ time_in: "07:00", time_out: "12:30" }), 480)).toBe(330);
    expect(workedMinutes(e({ time_in: "07:00", time_out: "13:15" }), 480)).toBe(375);
  });
  it("vertrek na 14:00: 30 minuten middagpauze af", () => {
    expect(workedMinutes(e({ time_in: "08:00", time_out: "14:01" }), 480)).toBe(361 - 30);
    expect(workedMinutes(e({ time_in: "07:00", time_out: "15:30" }), 480)).toBe(480);
  });
  it("gewone dag trekt 30 min middagpauze af", () => {
    expect(workedMinutes(e({ time_in: "07:08", time_out: "16:18" }), 480)).toBe(520);
    expect(restMinutes(e({ time_in: "07:08", time_out: "16:18" }), 480)).toBe(40);
  });
  it("hele verlofdag telt 8u en geeft geen rest", () => {
    expect(restMinutes(e({ type: "verlof" }), 480)).toBe(0);
  });
  it("halve dag = gewerkte tijd + 4u zonder pauze", () => {
    expect(workedMinutes(e({ type: "recup 1/2", time_in: "07:00", time_out: "11:00" }), 480)).toBe(480);
  });
  it("donatie +3u met middagpauze", () => {
    expect(workedMinutes(e({ type: "donatie +3u met middagpauze", time_in: "07:00", time_out: "12:00" }), 480)).toBe(450);
  });
  it("donatie +2u zonder middagpauze", () => {
    expect(workedMinutes(e({ type: "donatie +2u zonder middagpauze", time_in: "07:00", time_out: "12:00" }), 480)).toBe(420);
  });
  it("recup: 12 dagen, halve dagen tellen half", () => {
    const s = summarize([e({ type: "recup" }), e({ type: "recup 1/2" })], S);
    expect(s.recupLeft).toBe(10.5);
  });
  it("halve ziektedag telt als hele dag voor de teller", () => {
    const s = summarize([e({ type: "ziek" }), e({ type: "ziek 1/2", time_in: "07:00", time_out: "11:00" })], S);
    expect(s.sickDays).toBe(2);
  });
  it("38-urenweek: 7u36 per dag en geen recup", () => {
    const s38 = { ...S, daily_minutes: 456, recup_days: 0 };
    expect(restMinutes(e({ time_in: "07:00", time_out: "15:06" }), 456)).toBe(0);
    expect(summarize([], s38).recupLeft).toBe(0);
  });
  it("fietspremie = km enkel × 2 × €0,37 per fietsdag", () => {
    const s = summarize([e({ bike: true, time_in: "07:00", time_out: "15:30" })], S);
    expect(s.bikeKm).toBe(56);
    expect(s.bikePremium).toBe(20.72);
  });
});

describe("weekends", () => {
  const settings = {
    daily_minutes: 480,
    leave_days: 20,
    recup_days: 0,
    carry_over_minutes: 0,
    bike_km_one_way: 10,
    bike_rate: 0.35,
  };
  it("tellen niet mee in saldo, fiets of verlof", () => {
    const week: Entry = { date: "2026-12-11", time_in: "07:00", time_out: "15:30", type: "", bike: false };
    const zondag: Entry = { date: "2026-12-13", time_in: "15:09", time_out: "15:16", type: "", bike: true };
    const zaterdag: Entry = { date: "2026-12-12", time_in: null, time_out: null, type: "verlof", bike: false };
    const s = summarize([week, zaterdag, zondag], settings);
    expect(s.balanceMinutes).toBe(0);
    expect(s.leaveTaken).toBe(0);
    expect(s.bikeDays).toBe(0);
  });
});

describe("omstandigheids- en zorgverlof", () => {
  const settings = { daily_minutes: 480, leave_days: 20, recup_days: 0, carry_over_minutes: 0, bike_km_one_way: 10, bike_rate: 0.35 };
  it.each(["omstandigheidsverlof", "zorgverlof"])("%s telt als volle dag zonder saldo-effect of verlofdag", (type) => {
    const e: Entry = { date: "2026-12-14", time_in: null, time_out: null, type, bike: false };
    expect(workedMinutes(e, 480)).toBe(480);
    const sum = summarize([e], settings);
    expect(sum.balanceMinutes).toBe(0);
    expect(sum.leaveTaken).toBe(0);
  });
});

describe("zorgverlof 1/2", () => {
  it("telt een halve dag bij de gewerkte uren", () => {
    const e: Entry = { date: "2026-12-14", time_in: "07:00", time_out: "11:00", type: "zorgverlof 1/2", bike: false };
    expect(workedMinutes(e, 480)).toBe(240 + 240);
    expect(restMinutes(e, 480)).toBe(0);
  });
});

describe("combinaties van halve dagen", () => {
  const settings = { daily_minutes: 480, leave_days: 20, recup_days: 12, carry_over_minutes: 0, bike_km_one_way: 10, bike_rate: 0.35 };
  const dag = (type: string): Entry => ({ date: "2026-12-14", time_in: null, time_out: null, type, bike: false });
  it("tellen als een volle dag zonder prik, saldo 0", () => {
    for (const t of COMBO_TYPES) {
      expect(workedMinutes(dag(t), 480)).toBe(480);
      expect(restMinutes(dag(t), 480)).toBe(0);
    }
  });
  it("verlof + recup: een halve dag van elk", () => {
    const s = summarize([dag("verlof 1/2 + recup 1/2")], settings);
    expect(s.leaveTaken).toBe(0.5);
    expect(s.recupTaken).toBe(0.5);
  });
  it("recup + thuiswerk telt enkel de halve recup", () => {
    const s = summarize([dag("recup 1/2 + thuiswerk 1/2")], settings);
    expect(s.recupTaken).toBe(0.5);
    expect(s.leaveTaken).toBe(0);
  });
  it("verlof + thuiswerk telt enkel het halve verlof", () => {
    const s = summarize([dag("verlof 1/2 + thuiswerk 1/2")], settings);
    expect(s.leaveTaken).toBe(0.5);
    expect(s.recupTaken).toBe(0);
  });
  it("zorgverlof + recup telt enkel de halve recup", () => {
    const s = summarize([dag("zorgverlof 1/2 + recup 1/2")], settings);
    expect(s.recupTaken).toBe(0.5);
    expect(s.leaveTaken).toBe(0);
  });
  it("zorgverlof + verlof telt enkel het halve verlof", () => {
    const s = summarize([dag("zorgverlof 1/2 + verlof 1/2")], settings);
    expect(s.leaveTaken).toBe(0.5);
    expect(s.recupTaken).toBe(0);
  });
  it("zorgverlof + thuiswerk telt niets van verlof of recup", () => {
    const s = summarize([dag("zorgverlof 1/2 + thuiswerk 1/2")], settings);
    expect(s.leaveTaken).toBe(0);
    expect(s.recupTaken).toBe(0);
  });
});

describe("keuzelijst per thema", () => {
  it("bevat elk type precies één keer", () => {
    const all = TYPE_GROUPS.flatMap((g) => [...g.types]);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(ALL_TYPES.filter(Boolean).sort());
  });
});
