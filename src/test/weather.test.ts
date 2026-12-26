import { describe, expect, it } from "vitest";
import { skyFor } from "@/lib/sky";
import { parseWeather } from "@/lib/weather";

describe("lucht en weer", () => {
  it("kleurt de lucht volgens het uur", () => {
    const at = (h: number, m = 0) => skyFor(new Date(2026, 5, 1, h, m), "05:30", "22:00").phase;
    expect([at(3), at(5, 40), at(12), at(21, 30), at(23)]).toEqual([
      "nacht", "ochtendgloren", "dag", "avondrood", "nacht",
    ]);
  });
  it("leest het weerbericht en weigert een onvolledig antwoord", () => {
    const body = {
      current: { temperature_2m: 6.4, weather_code: 3 },
      daily: {
        temperature_2m_min: [2], temperature_2m_max: [8], precipitation_probability_max: [20],
        sunrise: ["2026-12-28T08:43"], sunset: ["2026-12-28T16:44"],
      },
    };
    expect(parseWeather(body)).toMatchObject({ temperature: 6.4, rain: 20, sunrise: "08:43" });
    expect(parseWeather({ error: true })).toBeNull();
  });
});
