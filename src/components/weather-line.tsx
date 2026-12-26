import { useQuery } from "@tanstack/react-query";

import { describeWeather } from "@/lib/weather";
import { weatherFn } from "@/server/api.functions";

export function useWeather() {
  return useQuery({
    queryKey: ["weather"],
    queryFn: () => weatherFn(),
    staleTime: 10 * 60_000,
    refetchInterval: 15 * 60_000,
  }).data;
}

/** Huidige temperatuur en de verwachting voor vandaag. Zonder weerbericht staat er niets. */
export function WeatherLine() {
  const w = useWeather();
  if (!w) return null;
  const { icon, text } = describeWeather(w.code);
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      <span className="font-semibold text-foreground">
        <span aria-hidden="true">{icon} </span>
        {Math.round(w.temperature)}° {text}
      </span>{" "}
      in Tervuren
      <span className="block">
        Vandaag {Math.round(w.min)}° tot {Math.round(w.max)}°
        {w.rain !== null ? ` · ${w.rain}% kans op neerslag` : ""}
      </span>
      <a
        href="https://open-meteo.com/"
        target="_blank"
        rel="noreferrer"
        className="text-[10px] opacity-60 hover:underline"
      >
        Weer: Open-Meteo
      </a>
    </p>
  );
}
