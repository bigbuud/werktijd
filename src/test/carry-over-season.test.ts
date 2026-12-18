import { describe, expect, it } from "vitest";
import { isCarryOverSeason } from "@/lib/dates";

describe("isCarryOverSeason", () => {
  it("is aan van 20 t.e.m. 31 december", () => {
    expect(isCarryOverSeason(new Date(2026, 11, 20))).toBe(true);
    expect(isCarryOverSeason(new Date(2026, 11, 31))).toBe(true);
  });
  it("is uit begin december en in januari", () => {
    expect(isCarryOverSeason(new Date(2026, 11, 1))).toBe(false);
    expect(isCarryOverSeason(new Date(2026, 11, 19))).toBe(false);
    expect(isCarryOverSeason(new Date(2027, 0, 1))).toBe(false);
  });
});
