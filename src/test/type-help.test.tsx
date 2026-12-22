import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TypeHelp } from "@/components/type-help";

describe("TypeHelp", () => {
  it("toont de uitleg pas na een tik op het vraagteken", () => {
    render(<TypeHelp />);
    expect(screen.queryByText(/dwingende redenen/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /soc\.verlof of zorgverlof/i }),
    );
    expect(screen.getByText(/dwingende redenen/)).toBeTruthy();
    expect(screen.getByText(/specifiek, meestal betaald verlof/)).toBeTruthy();
  });
});
