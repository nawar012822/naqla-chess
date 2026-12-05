import { useCallback, useEffect, useState } from "react";
import {
  isConfigured,
  signIn as signInRequest,
  signOut as signOutRequest,
  signUp as signUpRequest,
  resendConfirmation,
  supabaseClient,
} from "../../lib/supabase.ts";

export type AuthStatus = "unconfigured" | "loading" | "signedOut" | "signedIn";

export type AuthState = {
  status: AuthStatus;
  email: string | null;
  userId: string | null;
};

export type AuthValue = AuthState & {
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resend: (email: string) => Promise<void>;
};

/**
 * Session state for the whole app. When the project is not configured this stays "unconfigured"
 * and never touches the network, so the signed-out build behaves exactly like the old one.
 */
export function useAuth(): AuthValue {
  const configured = isConfigured();
  const [state, setState] = useState<AuthState>(() => ({
    status: configured ? "loading" : "unconfigured",
    email: null,
    userId: null,
  }));

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    void (async () => {
      const client = await supabaseClient();
      if (!client || cancelled) return;
      const { data } = await client.auth.getUser();
      if (cancelled) return;
      setState(
        data.user
          ? { status: "signedIn", email: data.user.email ?? null, userId: data.user.id }
          : { status: "signedOut", email: null, userId: null },
      );
      const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
        setState(
          session?.user
            ? { status: "signedIn", email: session.user.email ?? null, userId: session.user.id }
            : { status: "signedOut", email: null, userId: null },
        );
      });
      unsubscribe = () => subscription.subscription.unsubscribe();
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [configured]);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInRequest(email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const result = await signUpRequest(email, password);
    // With email confirmation on, Supabase returns a user but no session.
    return { needsEmailConfirmation: !result.session };
  }, []);

  const signOut = useCallback(async () => {
    await signOutRequest();
  }, []);

  const resend = useCallback(async (email: string) => {
    await resendConfirmation(email);
  }, []);

  return { ...state, configured, signIn, signUp, signOut, resend };
}
