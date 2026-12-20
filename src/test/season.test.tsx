import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WEEKEND_IMAGE, WeekendBanner } from "@/components/weekend-banner";
import { seasonOf } from "@/lib/dates";

describe("seasonOf", () => {
  it("is winter van december tot en met februari", () => {
    for (const month of [11, 0, 1])
      expect(seasonOf(new Date(2026, month, 15))).toBe("winter");
    expect(seasonOf(new Date(2027, 1, 28))).toBe("winter");
    expect(seasonOf(new Date(2026, 11, 1))).toBe("winter");
  });
  it("is zomer in de overige maanden", () => {
    for (const month of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      expect(seasonOf(new Date(2026, month, 15))).toBe("zomer");
    }
    expect(seasonOf(new Date(2026, 2, 1))).toBe("zomer");
    expect(seasonOf(new Date(2026, 10, 30))).toBe("zomer");
  });
});

describe("WeekendBanner", () => {
  it("toont het sneeuwlandschap in de winter en het strand in de zomer", () => {
    const winter = render(
      <WeekendBanner now={new Date(2026, 11, 20)}>x</WeekendBanner>,
    );
    expect(winter.container.querySelector("img")?.getAttribute("src")).toBe(
      WEEKEND_IMAGE.winter,
    );
    winter.unmount();
    const summer = render(
      <WeekendBanner now={new Date(2026, 6, 4)}>x</WeekendBanner>,
    );
    expect(summer.container.querySelector("img")?.getAttribute("src")).toBe(
      WEEKEND_IMAGE.zomer,
    );
  });
});
