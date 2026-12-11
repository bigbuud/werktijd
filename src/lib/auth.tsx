import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { getSessionFn } from "@/server/api.functions";
import type { SessionInfo } from "@/lib/types";

export const SESSION_KEY = ["session"] as const;

export function useSession() {
  return useQuery<SessionInfo | null>({
    queryKey: SESSION_KEY,
    queryFn: () => getSessionFn(),
    staleTime: 60_000,
  });
}

/** Stuurt door naar /login of /mfa tot de gebruiker volledig (met 2FA) is ingelogd. */
export function useRequireAal2() {
  const q = useSession();
  const navigate = useNavigate();
  const info = q.data;
  useEffect(() => {
    if (q.isLoading) return;
    if (!info) void navigate({ to: "/login" });
    else if (!info.aal2) void navigate({ to: "/mfa" });
  }, [q.isLoading, info, navigate]);
  return {
    ready: !q.isLoading && !!info && info.aal2,
    user: info?.user ?? null,
  };
}
