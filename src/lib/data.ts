import { useQuery } from "@tanstack/react-query";

import type { Settings } from "@/lib/calc";
import type { ProfileData } from "@/lib/types";
import { getEntriesFn, getProfileFn } from "@/server/api.functions";

export function useProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: () => getProfileFn(),
  });
}

export function useYearEntries(userId: string, year: number) {
  return useQuery({
    queryKey: ["entries", userId, year],
    queryFn: () => getEntriesFn({ data: { year } }),
  });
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
