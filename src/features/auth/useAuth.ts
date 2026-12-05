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
  /** False when the project has email confirmation on and the person has not opened the link. */
  emailConfirmed: boolean;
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
    emailConfirmed: false,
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
          ? {
              status: "signedIn",
              email: data.user.email ?? null,
              userId: data.user.id,
              emailConfirmed: Boolean(data.user.email_confirmed_at ?? data.user.confirmed_at),
            }
          : { status: "signedOut", email: null, userId: null, emailConfirmed: false },
      );
      const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
        // The first event repeats the session cached in the browser; getUser above is fresher,
        // and it is the one that knows whether the address has been confirmed since.
        if (event === "INITIAL_SESSION") return;
        setState(
          session?.user
            ? {
                status: "signedIn",
                email: session.user.email ?? null,
                userId: session.user.id,
                emailConfirmed: Boolean(session.user.email_confirmed_at ?? session.user.confirmed_at),
              }
            : { status: "signedOut", email: null, userId: null, emailConfirmed: false },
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
