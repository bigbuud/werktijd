import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BirdScene } from "@/components/bird-scene";

const bird = (c: HTMLElement) => c.querySelector("[data-bird]") as SVGGElement;

describe("BirdScene", () => {
  it("ochtend zonder animatie: de vogel zit op de tak", () => {
    const { container } = render(<BirdScene mode="ochtend" />);
    expect(bird(container).getAttribute("opacity")).toBe("1.00");
    expect(bird(container).getAttribute("transform")).toContain("translate(255.00, 364.00)");
  });

  it("avond zonder animatie: de vogel is weg en de tak blijft", () => {
    const { container } = render(<BirdScene mode="avond" />);
    expect(bird(container).getAttribute("opacity")).toBe("0.00");
    expect(container.querySelector("[data-branch]")).not.toBeNull();
  });

  it("toont de tekst erbovenop", () => {
    const { getByText } = render(<BirdScene mode="avond">Klaar voor vandaag</BirdScene>);
    expect(getByText("Klaar voor vandaag")).toBeTruthy();
  });
});
