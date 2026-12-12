import { expect, it } from "vitest";
import { nowHM, parseTimeInput } from "@/lib/dates";

it("parseTimeInput leest gangbare invoer", () => {
  const cases: Array<[string, string | null]> = [
    ["730", "07:30"], ["7:30", "07:30"], ["07.30", "07:30"], ["7u30", "07:30"],
    ["0730", "07:30"], ["1530", "15:30"], ["9", "09:00"], ["17", "17:00"],
    [" 930 ", "09:30"], ["", ""], ["   ", ""],
    ["24:00", null], ["7:75", null], ["abc", null], ["12345", null], ["7:5", null],
  ];
  for (const [input, expected] of cases) expect(parseTimeInput(input)).toBe(expected);
});

it("nowHM geeft twee cijfers", () => {
  expect(nowHM(new Date(2026, 11, 12, 9, 5))).toBe("09:05");
});
