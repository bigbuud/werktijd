import { describe, expect, it } from "vitest";
import { findBridges } from "@/lib/bridge";

const today = new Date(2026, 11, 25);

describe("brugdagenplanner", () => {
  it("stelt enkel toekomstige werkdagen voor, met 1 of 2 dagen en zonder overlap", () => {
    const found = findBridges(today, []);
    expect(found.length).toBeGreaterThan(0);
    let last = "";
    for (const b of found) {
      expect([1, 2]).toContain(b.take.length);
      expect(b.take.every((d) => d > "2026-12-25")).toBe(true);
      expect(b.from > last).toBe(true);
      expect(b.holidays.length).toBeGreaterThan(0);
      last = b.to;
    }
  });
  it("vindt de dagen voor de nationale feestdag op woensdag in 2027", () => {
    const b = findBridges(today, [], 20).find((x) => x.take.includes("2027-07-20"));
    expect(b).toMatchObject({ from: "2027-07-17", to: "2027-07-21", length: 5 });
  });
  it("stelt een dag die al verlof is niet meer voor", () => {
    const rows = [{ date: "2027-07-20", time_in: null, time_out: null, type: "verlof", comment: "", bike: false }];
    expect(findBridges(today, rows, 20).some((b) => b.take.includes("2027-07-20"))).toBe(false);
  });
});
