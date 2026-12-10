import { describe, expect, it } from "vitest";
import { restMinutes, summarize, workedMinutes, type Entry } from "@/lib/calc";

const e = (p: Partial<Entry>): Entry => ({ date: "2026-01-05", time_in: null, time_out: null, type: "", bike: false, ...p });
const S = { daily_minutes: 480, leave_days: 44, recup_days: 12, carry_over_minutes: 0, bike_km_one_way: 28, bike_rate: 0.37 };

describe("rekenregels", () => {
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
