import { parseWeather, type Weather } from "../lib/weather";

// De server haalt het weer op, zodat de toestellen van gebruikers nooit zelf contact hebben met de weerdienst.
const URL =
  "https://api.open-meteo.com/v1/forecast?latitude=50.82&longitude=4.51" +
  "&current=temperature_2m,weather_code" +
  "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset" +
  "&timezone=Europe%2FBrussels&forecast_days=1";

let cache: { at: number; value: Weather | null } | undefined;

/** Weer in Tervuren, een kwartier bewaard (een mislukte poging één minuut). */
export async function tervurenWeather(): Promise<Weather | null> {
  if (cache && Date.now() - cache.at < (cache.value ? 15 : 1) * 60_000) return cache.value;
  let value: Weather | null = null;
  try {
    const res = await fetch(URL, { signal: AbortSignal.timeout(4000) });
    if (res.ok) value = parseWeather(await res.json());
  } catch (err) {
    console.error("weer: ophalen mislukt:", err instanceof Error ? err.message : err);
  }
  cache = { at: Date.now(), value };
  return value;
}
