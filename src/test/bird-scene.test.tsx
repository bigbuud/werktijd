import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BirdScene } from "@/components/bird-scene";
import { yearSeasonOf } from "@/lib/dates";

const bird = (c: HTMLElement) => c.querySelector("[data-bird]") as SVGGElement;

describe("BirdScene", () => {
  it("ochtend zonder animatie: de vogel zit op de tak", () => {
    const { container } = render(<BirdScene mode="ochtend" />);
    expect(bird(container).getAttribute("opacity")).toBe("1.00");
    expect(bird(container).getAttribute("transform")).toContain(
      "translate(255.00, 364.00)",
    );
  });

  it("avond zonder animatie: de vogel is weg en de tak blijft", () => {
    const { container } = render(<BirdScene mode="avond" />);
    expect(bird(container).getAttribute("opacity")).toBe("0.00");
    expect(container.querySelector("[data-branch]")).not.toBeNull();
  });

  it("toont de tekst erbovenop", () => {
    const { getByText } = render(
      <BirdScene mode="avond">Klaar voor vandaag</BirdScene>,
    );
    expect(getByText("Klaar voor vandaag")).toBeTruthy();
  });
});

describe("BirdScene seizoenen", () => {
  const seasonAt = (d: Date) =>
    render(<BirdScene mode="ochtend" now={d} />).container.querySelector(
      "[data-season]",
    );

  it("kiest het seizoen volgens de maand", () => {
    expect(yearSeasonOf(new Date(2026, 11, 1))).toBe("winter");
    expect(yearSeasonOf(new Date(2027, 1, 28))).toBe("winter");
    expect(yearSeasonOf(new Date(2027, 2, 1))).toBe("lente");
    expect(yearSeasonOf(new Date(2027, 4, 31))).toBe("lente");
    expect(yearSeasonOf(new Date(2027, 5, 1))).toBe("zomer");
    expect(yearSeasonOf(new Date(2027, 7, 31))).toBe("zomer");
    expect(yearSeasonOf(new Date(2027, 8, 1))).toBe("herfst");
    expect(yearSeasonOf(new Date(2027, 10, 30))).toBe("herfst");
  });

  it("leeg: de tak staat er, de vogel nog niet", () => {
    const { container } = render(
      <BirdScene mode="leeg" now={new Date(2027, 3, 10)} />,
    );
    expect(container.querySelector("[data-branch]")).not.toBeNull();
    expect(bird(container).getAttribute("opacity")).toBe("0.00");
    expect(container.querySelector("svg")?.getAttribute("aria-label")).toBe(
      "Een lege tak",
    );
  });

  it("winter: sneeuw op de tak en vallende vlokken, geen blaadjes", () => {
    const { container } = render(
      <BirdScene mode="leeg" now={new Date(2026, 11, 22)} />,
    );
    expect(container.querySelector("[data-decor='sneeuw']")).not.toBeNull();
    expect(container.querySelector("[data-decor='vlokken']")).not.toBeNull();
    expect(container.querySelector("[data-decor='blad']")).toBeNull();
  });

  it("lente: extra verse blaadjes aan de tak", () => {
    const { container } = render(
      <BirdScene mode="leeg" now={new Date(2027, 3, 10)} />,
    );
    expect(
      container.querySelectorAll("[data-decor='blad'] path").length,
    ).toBeGreaterThan(8);
  });

  it("zomer: vlieger overdag, niet 's avonds", () => {
    const day = render(
      <BirdScene mode="leeg" now={new Date(2027, 6, 10)} />,
    ).container;
    expect(day.querySelector("[data-decor='vlieger']")).not.toBeNull();
    const night = render(
      <BirdScene mode="avond" now={new Date(2027, 6, 10)} />,
    ).container;
    expect(night.querySelector("[data-decor='vlieger']")).toBeNull();
  });

  it("herfst: vallende bladeren", () => {
    const { container } = render(
      <BirdScene mode="ochtend" now={new Date(2027, 9, 10)} />,
    );
    expect(container.querySelector("[data-decor='vallend']")).not.toBeNull();
    expect(seasonAt(new Date(2027, 9, 10))?.getAttribute("data-season")).toBe(
      "herfst",
    );
  });
});
