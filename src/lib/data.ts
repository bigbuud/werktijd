import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";

import type { Settings } from "@/lib/calc";
import { effectiveRows } from "@/lib/holidays";
import type { EntryRow, ProfileData, ScheduleRule } from "@/lib/types";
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

/** De regels van het profiel; ook een oudere bewaarde kopie zonder regels geeft gewoon een lege lijst. */
export function rulesOf(p: ProfileData | undefined): ScheduleRule[] {
  return p?.scheduleRules ?? [];
}

/** Maakt van de bewaarde dagen de dagen zoals ze gelden: aangevuld met wat de deeltijdse regels invullen. */
export function useRuleSelect(userId: string, year: number) {
  const profile = useProfile(userId);
  const rules = profile.data?.scheduleRules;
  return useCallback(
    (rows: EntryRow[]) => effectiveRows(rows, rules ?? [], year),
    [rules, year],
  );
}

export function useYearEntries(userId: string, year: number) {
  const select = useRuleSelect(userId, year);
  return useQuery({ ...yearEntriesQuery(userId, year), select });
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
