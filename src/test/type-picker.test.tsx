import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TypePicker } from "@/components/type-picker";

const groups = [
  { label: "Verlof en recup", types: ["verlof", "verlof 1/2", "recup"] },
  { label: "Gezin", types: ["zorgverlof", "zorgverlof 1/2"] },
];

// Radix opent menu's op pointerdown/keyboard; jsdom mist enkele pointer-API's.
Object.assign(window.HTMLElement.prototype, {
  hasPointerCapture: () => false,
  setPointerCapture: () => {},
  releasePointerCapture: () => {},
  scrollIntoView: () => {},
});

function open(trigger: HTMLElement) {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

describe("TypePicker", () => {
  it("toont het huidige type, of een streepje voor een gewone dag", () => {
    const { rerender } = render(<TypePicker value="" groups={groups} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Type" }).textContent).toContain("—");
    rerender(<TypePicker value="verlof 1/2" groups={groups} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Type" }).textContent).toContain("verlof 1/2");
  });

  it("toont de thema's en opent bij een thema het submenu met de types", () => {
    const onChange = vi.fn();
    render(<TypePicker value="" groups={groups} onChange={onChange} />);
    open(screen.getByRole("button", { name: "Type" }));
    expect(screen.getByText("Gewone werkdag")).toBeTruthy();
    const gezin = screen.getByText("Gezin");
    expect(screen.queryByText("zorgverlof 1/2")).toBeNull();
    gezin.focus();
    fireEvent.keyDown(gezin, { key: "ArrowRight" });
    fireEvent.click(screen.getByText("zorgverlof 1/2"));
    expect(onChange).toHaveBeenCalledWith("zorgverlof 1/2");
  });

  it("kiest 'Gewone werkdag' als leeg type", () => {
    const onChange = vi.fn();
    render(<TypePicker value="verlof" groups={groups} onChange={onChange} />);
    open(screen.getByRole("button", { name: "Type" }));
    fireEvent.click(screen.getByText("Gewone werkdag"));
    expect(onChange).toHaveBeenCalledWith("");
  });
});

describe("TypePicker op een gsm", () => {
  it("bladert door in hetzelfde menu en kan terug", () => {
    const original = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    try {
      const onChange = vi.fn();
      render(<TypePicker value="" groups={groups} onChange={onChange} />);
      open(screen.getByRole("button", { name: "Type" }));
      fireEvent.click(screen.getByText("Gezin"));
      // Het thema is open: de types staan in hetzelfde menu, de lijst met thema's is weg.
      expect(screen.getByText("zorgverlof 1/2")).toBeTruthy();
      expect(screen.queryByText("Verlof en recup")).toBeNull();
      fireEvent.click(screen.getByText("Gezin")); // de kop is de terugknop
      expect(screen.getByText("Verlof en recup")).toBeTruthy();
      fireEvent.click(screen.getByText("Gezin"));
      fireEvent.click(screen.getByText("zorgverlof"));
      expect(onChange).toHaveBeenCalledWith("zorgverlof");
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: original });
    }
  });
});
