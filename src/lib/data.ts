import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Settings } from "@/lib/calc";

export function useProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();
      if (error) throw error;
      return data;
    },
  });
}

export function useIsAdmin(userId: string) {
  return useQuery({
    queryKey: ["is-admin", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin");
      if (error) throw error;
      return data.length > 0;
    },
  });
}

export function useYearEntries(userId: string, year: number) {
  return useQuery({
    queryKey: ["entries", userId, year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entries")
        .select("*")
        .gte("date", `${year}-01-01`)
        .lte("date", `${year}-12-31`)
        .order("date");
      if (error) throw error;
      return data;
    },
  });
}

export function toSettings(p: {
  daily_minutes: number;
  leave_days: number;
  recup_days: number;
  carry_over_minutes: number;
  bike_km_one_way: number;
  bike_rate: number;
}): Settings {
  return {
    daily_minutes: Number(p.daily_minutes),
    leave_days: Number(p.leave_days),
    recup_days: Number(p.recup_days),
    carry_over_minutes: Number(p.carry_over_minutes),
    bike_km_one_way: Number(p.bike_km_one_way),
    bike_rate: Number(p.bike_rate),
  };
}
