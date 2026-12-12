import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { cacheDel, cacheGet, cacheSet, looksOffline, markReachable, withTimeout } from "@/lib/offline";
import { getSessionFn } from "@/server/api.functions";
import type { SessionInfo } from "@/lib/types";

export const SESSION_KEY = ["session"] as const;

/** Noodoplossing: is er geen bewaarde sessie maar wel een bewaard profiel, bouw daar een sessie uit. */
function sessionFromProfile(): SessionInfo | null {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith("wt:c:profile:")) continue;
      const id = k.slice("wt:c:profile:".length);
      const p = cacheGet<{ email: string; displayName: string }>(`profile:${id}`);
      if (!p) continue;
      return {
        aal2: true,
        user: {
          id,
          email: p.email,
          displayName: p.displayName,
          role: "user",
          mustChangePassword: false,
          totpConfirmed: false,
        },
      };
    }
  } catch {
    /* geen toegang tot opslag */
  }
  return null;
}

export function useSession() {
  return useQuery<SessionInfo | null>({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      try {
        const s = await withTimeout(() => getSessionFn(), 6000);
        markReachable(true);
        // Een kopie van de ingelogde gebruiker, zodat de app ook zonder server opent.
        if (s?.aal2) cacheSet("session", s);
        else cacheDel("session");
        return s;
      } catch (e) {
        if (await looksOffline(e)) {
          markReachable(false);
          const c = cacheGet<SessionInfo>("session") ?? sessionFromProfile();
          if (c) return c;
        }
        throw e;
      }
    },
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
