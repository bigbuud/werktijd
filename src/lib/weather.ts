export interface Weather {
  temperature: number;
  code: number;
  min: number;
  max: number;
  /** Kans op neerslag vandaag, in %. */
  rain: number | null;
  /** "HH:MM" */
  sunrise: string;
  sunset: string;
}

/** WMO-weercodes, in gewone woorden. */
export function describeWeather(code: number): { icon: string; text: string } {
  if (code === 0) return { icon: "☀️", text: "helder" };
  if (code <= 2) return { icon: "🌤️", text: "licht bewolkt" };
  if (code === 3) return { icon: "☁️", text: "bewolkt" };
  if (code <= 48) return { icon: "🌫️", text: "mist" };
  if (code <= 57) return { icon: "🌦️", text: "motregen" };
  if (code <= 67) return { icon: "🌧️", text: "regen" };
  if (code <= 77) return { icon: "🌨️", text: "sneeuw" };
  if (code <= 82) return { icon: "🌧️", text: "buien" };
  if (code <= 86) return { icon: "🌨️", text: "sneeuwbuien" };
  return { icon: "⛈️", text: "onweer" };
}

/** Leest het antwoord van Open-Meteo. Geeft null als er iets ontbreekt. */
export function parseWeather(body: unknown): Weather | null {
  const b = body as {
    current?: { temperature_2m?: unknown; weather_code?: unknown };
    daily?: Record<string, unknown[] | undefined>;
  };
  const d = b?.daily;
  const temperature = b?.current?.temperature_2m;
  const code = b?.current?.weather_code;
  const min = d?.["temperature_2m_min"]?.[0];
  const max = d?.["temperature_2m_max"]?.[0];
  const sunrise = d?.["sunrise"]?.[0];
  const sunset = d?.["sunset"]?.[0];
  if (
    typeof temperature !== "number" || typeof code !== "number" ||
    typeof min !== "number" || typeof max !== "number" ||
    typeof sunrise !== "string" || typeof sunset !== "string"
  )
    return null;
  const rain = d?.["precipitation_probability_max"]?.[0];
  return {
    temperature, code, min, max,
    rain: typeof rain === "number" ? rain : null,
    sunrise: sunrise.slice(11, 16),
    sunset: sunset.slice(11, 16),
  };
}
