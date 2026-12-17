import { useQuery } from "@tanstack/react-query";

import type { Settings } from "@/lib/calc";
import type { ProfileData } from "@/lib/types";
import {
  cacheGet,
  cacheSet,
  looksOffline,
  markReachable,
  mergeQueue,
  withTimeout,
} from "@/lib/offline";
import { getEntriesFn, getProfileFn } from "@/server/api.functions";

/** Haalt gegevens op; lukt dat niet door een verbindingsprobleem, dan de laatst bewaarde kopie. */
export async function loadWithCache<T>(
  key: string,
  load: () => Promise<T>,
  valid: (v: unknown) => boolean = () => true,
): Promise<T> {
  try {
    const v = await withTimeout(load, 6000);
    // Een foutpagina van een tussenserver (Cloudflare, proxy) is geen antwoord van de app.
    if (v === null || typeof v !== "object" || !valid(v)) throw new TypeError("Onverwacht antwoord van de server");
    markReachable(true);
    cacheSet(key, v);
    return v;
  } catch (e) {
    if (await looksOffline(e)) {
      markReachable(false);
      const c = cacheGet<T>(key);
      if (c !== null) return c;
    }
    throw e;
  }
}

export function useProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: () => loadWithCache(
        `profile:${userId}`,
        () => getProfileFn(),
        (v) => typeof (v as ProfileData).dailyMinutes === "number",
      ),
  });
}

/** Query voor de dagen van één jaar; gedeeld zodat het overzicht en de dagenpagina dezelfde kopie gebruiken. */
export function yearEntriesQuery(userId: string, year: number) {
  return {
    queryKey: ["entries", userId, year] as const,
    queryFn: async () =>
      mergeQueue(
        await loadWithCache(
          `entries:${userId}:${year}`,
          () => getEntriesFn({ data: { year } }),
          (v) => Array.isArray(v),
        ),
        userId,
        year,
      ),
  };
}

export function useYearEntries(userId: string, year: number) {
  return useQuery(yearEntriesQuery(userId, year));
}

export function toSettings(p: ProfileData): Settings {
  return {
    daily_minutes: p.dailyMinutes,
    leave_days: p.leaveDays,
    recup_days: p.recupDays,
    carry_over_minutes: p.carryOverMinutes,
    bike_km_one_way: p.bikeKmOneWay,
    bike_rate: p.bikeRate,
  };
}
