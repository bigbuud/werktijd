import { describe, expect, it } from "vitest";
import { extraFor } from "@/components/katjes";

describe("seizoenskatjes", () => {
  it("kiest de juiste aankleding", () => {
    expect(extraFor(new Date(2026, 11, 25))).toBe("kerstmuts");
    expect(extraFor(new Date(2027, 2, 29))).toBe("paasei"); // paasmaandag
    expect(extraFor(new Date(2027, 2, 30))).toBeNull();
    expect(extraFor(new Date(2027, 6, 1))).toBe("zonnehoed");
    expect(extraFor(new Date(2027, 9, 1))).toBeNull();
    expect(extraFor(new Date(2027, 2, 22))).toBe("paasei"); // maandag voor Pasen
    expect(extraFor(new Date(2027, 2, 21))).toBeNull();
    expect(extraFor(new Date(2027, 0, 15))).toBeNull();
  });
});
