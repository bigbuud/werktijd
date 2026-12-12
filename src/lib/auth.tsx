import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { cacheDel, cacheGet, cacheSet, looksOffline, markReachable, serverReachable, withTimeout } from "@/lib/offline";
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
      // Een bewaarde kopie van de ingelogde gebruiker, zodat de app ook zonder server opent.
      const offlineCopy = () => cacheGet<SessionInfo>("session") ?? sessionFromProfile();
      try {
        const s = await withTimeout(() => getSessionFn(), 6000);
        // Alles behalve een echte sessie of null (bv. een foutpagina van een tussenserver) is geen antwoord van de app.
        if (s !== null && !(typeof s === "object" && s && "user" in s && "aal2" in s)) {
          throw new TypeError("Onverwacht antwoord van de server");
        }
        // "Niet ingelogd" geloven we pas als de server echt bereikbaar is: een tussenserver (Cloudflare,
        // reverse proxy) kan ook een leeg of vreemd antwoord geven terwijl de app zelf uit staat.
        if (!s && !(await serverReachable())) {
          markReachable(false);
          const c = offlineCopy();
          if (c) return c;
        }
        markReachable(true);
        if (s?.aal2) cacheSet("session", s);
        else if (s === null) cacheDel("session");
        return s;
      } catch (e) {
        const off = await looksOffline(e);
        if (off) markReachable(false);
        // Liever de bewaarde gebruiker tonen dan onterecht naar het loginscherm sturen.
        const c = offlineCopy();
        if (c) return c;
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
