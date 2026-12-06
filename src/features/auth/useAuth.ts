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
  signUp: (email: string, password: string, displayName?: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resend: (email: string) => Promise<void>;
};

/**
 * True when the auth check never reached the server, as opposed to the server rejecting the
 * session. A rejection carries an HTTP status (400/401/403), so the person is signed out; a
 * missing status or a 5xx means we could not ask, and the stored session stands.
 */
function isNetworkFailure(error: { name?: string; status?: number } | null): boolean {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return true;
  return typeof error.status !== "number" || error.status === 0 || error.status >= 500;
}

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
      const { data, error } = await client.auth.getUser();
      if (cancelled) return;
      let user = data.user ?? null;
      if (!user && isNetworkFailure(error)) {
        // The auth server could not be reached (offline, flaky network). The session is still in
        // this browser, so keep the person signed in rather than showing them a sign-in form.
        const { data: stored } = await client.auth.getSession();
        user = stored.session?.user ?? null;
      }
      if (cancelled) return;
      setState(
        user
          ? {
              status: "signedIn",
              email: user.email ?? null,
              userId: user.id,
              emailConfirmed: Boolean(user.email_confirmed_at ?? user.confirmed_at),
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

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    const result = await signUpRequest(email, password, displayName);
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
