import { describe, expect, it } from "vitest";

import { applyPrik, countedStart, minutesSince, phaseOf, runningMinutes } from "@/lib/prik";
import type { EntryRow } from "@/lib/types";

const dag = (p: Partial<EntryRow> = {}): EntryRow => ({
  date: "2026-12-14",
  time_in: null,
  time_out: null,
  type: "",
  comment: "",
  bike: false,
  ...p,
});

describe("phaseOf", () => {
  it("is 'in' zonder dag of zonder in-uur", () => {
    expect(phaseOf(undefined)).toBe("in");
    expect(phaseOf(dag())).toBe("in");
  });
  it("is 'uit' met enkel een in-uur", () => {
    expect(phaseOf(dag({ time_in: "07:45:00" }))).toBe("uit");
  });
  it("is 'klaar' met in en uit", () => {
    expect(phaseOf(dag({ time_in: "07:45", time_out: "16:30" }))).toBe("klaar");
  });
});

describe("applyPrik", () => {
  it("inprikken vult enkel het in-uur", () => {
    const r = applyPrik("2026-12-14", undefined, "in", "07:50");
    expect(r).toEqual({
      date: "2026-12-14",
      time_in: "07:50",
      time_out: null,
      type: "",
      comment: "",
      bike: false,
    });
  });
  it("uitprikken houdt het in-uur en alle andere velden", () => {
    const e = dag({ time_in: "07:50:00", comment: "file", bike: true, type: "thuiswerk" });
    const r = applyPrik("2026-12-14", e, "uit", "16:35");
    expect(r.time_in).toBe("07:50");
    expect(r.time_out).toBe("16:35");
    expect(r.comment).toBe("file");
    expect(r.bike).toBe(true);
    expect(r.type).toBe("thuiswerk");
  });
  it("opnieuw uitprikken overschrijft enkel het uit-uur", () => {
    const e = dag({ time_in: "07:50", time_out: "16:00" });
    expect(applyPrik("2026-12-14", e, "uit", "16:40")).toMatchObject({
      time_in: "07:50",
      time_out: "16:40",
    });
  });
  it("ongedaan maken wist eerst het uit-uur, daarna het in-uur", () => {
    const klaar = dag({ time_in: "07:50", time_out: "16:00", comment: "x" });
    const stap1 = applyPrik("2026-12-14", klaar, "undo", "17:00");
    expect(stap1).toMatchObject({ time_in: "07:50", time_out: null, comment: "x" });
    const stap2 = applyPrik("2026-12-14", dag({ time_in: "07:50" }), "undo", "17:00");
    expect(stap2).toMatchObject({ time_in: null, time_out: null });
  });
});

describe("minutesSince", () => {
  it("telt de minuten sinds het in-uur", () => {
    expect(minutesSince("07:50:00", "09:20")).toBe(90);
  });
  it("geeft null zonder in-uur of als nu vroeger is", () => {
    expect(minutesSince(null, "09:20")).toBeNull();
    expect(minutesSince("10:00", "09:20")).toBeNull();
  });
});

describe("vroeg inprikken", () => {
  it("telt pas vanaf 07:00", () => {
    expect(countedStart("06:50")).toBe("07:00");
    expect(countedStart("04:15")).toBe("07:00");
    expect(countedStart("07:00")).toBe("07:00");
    expect(countedStart("07:08")).toBe("07:08");
  });
  it("inprikken om 06:50 bewaart 07:00", () => {
    expect(applyPrik("2026-12-14", undefined, "in", "06:50").time_in).toBe("07:00");
  });
  it("uitprikken geeft nooit een uur voor het in-uur", () => {
    const e = dag({ time_in: "07:00" });
    expect(applyPrik("2026-12-14", e, "uit", "06:58").time_out).toBe("07:00");
  });
});

describe("runningMinutes", () => {
  it("trekt voor 14:00 geen middagpauze af", () => {
    expect(runningMinutes("07:00", "12:30")).toBe(330);
    expect(runningMinutes("07:00", "13:59")).toBe(419);
  });
  it("om 14:00 zelf is er nog geen pauze af; erna wel (30 min)", () => {
    expect(runningMinutes("08:00", "14:00")).toBe(360);
    expect(runningMinutes("07:00", "14:01")).toBe(7 * 60 + 1 - 30);
    expect(runningMinutes("07:19", "14:55")).toBe(7 * 60 + 36 - 30);
  });
  it("geeft null zonder in-uur en nooit een negatief getal", () => {
    expect(runningMinutes(null, "15:00")).toBeNull();
    expect(runningMinutes("13:50", "14:10")).toBe(0);
  });
});
