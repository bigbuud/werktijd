import { useNavigate } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

export interface AuthState {
  loading: boolean;
  session: Session | null;
  /** true als de gebruiker met 2FA is ingelogd (aal2). */
  aal2: boolean;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    loading: true,
    session: null,
    aal2: false,
  });

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!active) return;
      if (!s.session) {
        setState({ loading: false, session: null, aal2: false });
        return;
      }
      const { data: a } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!active) return;
      setState({
        loading: false,
        session: s.session,
        aal2: a?.currentLevel === "aal2",
      });
    };
    void refresh();
    // Niet rechtstreeks supabase aanroepen binnen de callback: dat kan de auth-lock blokkeren.
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      setTimeout(() => void refresh(), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}

/** Stuurt door naar /login of /mfa tot de gebruiker volledig (met 2FA) is ingelogd. */
export function useRequireAal2(): AuthState & { ready: boolean } {
  const auth = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (auth.loading) return;
    if (!auth.session) void navigate({ to: "/login" });
    else if (!auth.aal2) void navigate({ to: "/mfa" });
  }, [auth.loading, auth.session, auth.aal2, navigate]);
  return { ...auth, ready: !auth.loading && !!auth.session && auth.aal2 };
}
