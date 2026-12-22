import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.fn(async (_a: unknown) => ({ ok: true }));
const del = vi.fn(async (_a: unknown) => ({ ok: true }));
vi.mock("@/server/api.functions", () => ({
  saveScheduleRuleFn: (a: unknown) => save(a),
  deleteScheduleRuleFn: (a: unknown) => del(a),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ScheduleRulesSection } from "@/components/schedule-rules-section";
import type { ScheduleRule } from "@/lib/types";
import { toast } from "sonner";

const existing: ScheduleRule = {
  id: "11111111-1111-4111-8111-111111111111",
  kind: "deeltijdswerken",
  part: "dag",
  weekdays: [3],
  date_from: "2027-01-01",
  date_to: "2027-06-30",
};

function setup(rules: ScheduleRule[] = []) {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <ScheduleRulesSection userId="u1" rules={rules} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  save.mockClear();
  del.mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("ScheduleRulesSection", () => {
  it("toont bestaande regels als zin", () => {
    setup([existing]);
    expect(
      screen.getByText("Deeltijds werken (ouderschapsverlof)"),
    ).toBeTruthy();
    expect(
      screen.getByText("Elke woensdag · hele dag · van 1/1/2027 tot 30/6/2027"),
    ).toBeTruthy();
  });

  it("bewaart een nieuwe regel met gekozen dagen en periode", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Regel toevoegen" }));
    fireEvent.click(screen.getByRole("button", { name: /^wo/i }));
    fireEvent.change(screen.getByLabelText("Deel van de dag"), {
      target: { value: "voormiddag" },
    });
    fireEvent.change(screen.getByLabelText("Van"), {
      target: { value: "2027-02-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Bewaren" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith({
      data: {
        kind: "deeltijdse prestaties",
        part: "voormiddag",
        weekdays: [3],
        date_from: "2027-02-01",
        date_to: null,
      },
    });
  });

  it("vraagt om minstens één dag en een begindatum", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Regel toevoegen" }));
    fireEvent.click(screen.getByRole("button", { name: "Bewaren" }));
    expect(toast.error).toHaveBeenCalledWith(
      "Kies minstens één dag van de week",
    );
    expect(save).not.toHaveBeenCalled();
  });

  it("weigert een regel die overlapt met een bestaande", () => {
    setup([existing]);
    fireEvent.click(screen.getByRole("button", { name: "Regel toevoegen" }));
    fireEvent.click(screen.getByRole("button", { name: /^wo/i }));
    fireEvent.change(screen.getByLabelText("Van"), {
      target: { value: "2027-03-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Bewaren" }));
    expect(vi.mocked(toast.error).mock.calls[0]?.[0]).toMatch(
      /Overlapt met een andere regel/,
    );
    expect(save).not.toHaveBeenCalled();
  });

  it("verwijdert een regel na bevestiging", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    setup([existing]);
    fireEvent.click(screen.getByRole("button", { name: "Verwijder" }));
    await waitFor(() =>
      expect(del).toHaveBeenCalledWith({ data: { id: existing.id } }),
    );
  });
});
