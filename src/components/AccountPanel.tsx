import { useState, type FormEvent } from "react";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

/** Supabase returns English messages; map the ones a person can act on to real sentences. */
export function authMessageKey(message: string): MessageKey {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) return "account.wrongCredentials";
  if (text.includes("already registered") || text.includes("already been registered")) return "account.alreadyRegistered";
  if (text.includes("password should be at least") || text.includes("password is too short")) return "account.weakPassword";
  if (text.includes("email not confirmed")) return "account.needsConfirm";
  if (text.includes("invalid format") || text.includes("unable to validate email")) return "account.badEmail";
  if (text.includes("email rate limit") || text.includes("over_email_send_rate_limit")) return "account.emailRateLimited";
  if (text.includes("error sending") || text.includes("sending confirmation") || text.includes("smtp")) return "account.emailFailed";
  if (text.includes("rate limit") || text.includes("too many")) return "account.rateLimited";
  return "account.error";
}

export function AccountPanel() {
  const { t } = useI18n();
  const auth = useAuth();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [noticeKey, setNoticeKey] = useState<MessageKey | null>(null);
  const [resent, setResent] = useState<"none" | "sent" | "failed">("none");
  const [awaitingConfirm, setAwaitingConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");

  /** Where the person was headed before they were sent here, when it is a path on this site. */
  function returnTo(): string {
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    return next.startsWith("/") && !next.startsWith("//") ? next : "";
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrorKey(null);
    setNoticeKey(null);
    setBusy(true);
    try {
      if (mode === "signUp") {
        const result = await auth.signUp(email.trim(), password, displayName.trim());
        if (result.needsEmailConfirmation) {
          setNoticeKey("account.checkEmail");
          setAwaitingConfirm(email.trim());
        } else {
          setNoticeKey("account.created");
          if (returnTo()) { window.location.assign(returnTo()); return; }
        }
        setPassword("");
      } else {
        await auth.signIn(email.trim(), password);
        setPassword("");
        if (returnTo()) { window.location.assign(returnTo()); return; }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message === "accounts-not-configured") setErrorKey("account.offBody");
      else setErrorKey(authMessageKey(message));
    } finally {
      setBusy(false);
    }
  }

  if (auth.status === "unconfigured") {
    return (
      <section className="account-panel" aria-live="polite">
        <span className="card-kicker">{t("kicker.account")}</span>
        <h2>{t("account.offTitle")}</h2>
        <p>{t("account.offBody")}</p>
        <p className="account-note">{t("account.localNote")}</p>
      </section>
    );
  }

  if (auth.status === "loading") {
    return (
      <section className="account-panel" aria-live="polite">
        <span className="card-kicker">{t("kicker.account")}</span>
        <p role="status">{t("account.loading")}</p>
      </section>
    );
  }

  if (auth.status === "signedIn") {
    return (
      <section className="account-panel">
        <span className="card-kicker">{t("kicker.account")}</span>
        <h2>{t("account.signedInTitle")}</h2>
        <p className="account-email" dir="ltr">{auth.email}</p>
        <p className={auth.emailConfirmed ? "account-notice" : "account-warning"} role="status">
          {auth.emailConfirmed ? t("account.verifiedNote") : t("account.unverifiedNote")}
        </p>
        <p className="account-note">{t("account.savedNote")}</p>
        <div className="account-actions">
          <Link className="secondary-button" to="/profile">{t("account.profileLink")}</Link>
          <Link className="secondary-button" to="/settings">{t("account.securityLink")}</Link>
        </div>
        <button
          type="button"
          className="secondary-button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void auth.signOut().finally(() => setBusy(false));
          }}
        >
          {t("account.signOut")}
        </button>
      </section>
    );
  }

  return (
    <section className="account-panel">
      <span className="card-kicker">{t("kicker.account")}</span>
      <h2>{mode === "signIn" ? t("account.signInTitle") : t("account.signUpTitle")}</h2>
      <p>{t("account.intro")}</p>
      <form className="account-form" onSubmit={(event) => void submit(event)}>
        <label htmlFor="account-email">{t("account.email")}</label>
        <input
          id="account-email"
          className="import-input"
          type="email"
          dir="ltr"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {mode === "signUp" && (
          <>
            <label htmlFor="account-name">{t("account.name")}</label>
            <input
              id="account-name"
              className="import-input"
              type="text"
              autoComplete="nickname"
              maxLength={40}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </>
        )}
        <label htmlFor="account-password">{t("account.password")}</label>
        <input
          id="account-password"
          className="import-input"
          type="password"
          dir="ltr"
          autoComplete={mode === "signUp" ? "new-password" : "current-password"}
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {mode === "signIn" && (
          <p className="account-forgot">
            <Link className="text-button" to="/forgot-password">{t("account.forgot")}</Link>
          </p>
        )}
        <div className="account-actions">
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? t("account.working") : mode === "signIn" ? t("account.signIn") : t("account.signUp")}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setMode(mode === "signIn" ? "signUp" : "signIn");
              setErrorKey(null);
              setNoticeKey(null);
            }}
          >
            {mode === "signIn" ? t("account.switchToSignUp") : t("account.switchToSignIn")}
          </button>
        </div>
        {errorKey && <p className="coach-error" role="alert">{t(errorKey)}</p>}
        {errorKey === "account.wrongCredentials" && mode === "signIn" && (
          <button
            type="button"
            className="secondary-button account-follow-up"
            onClick={() => {
              setMode("signUp");
              setErrorKey(null);
            }}
          >
            {t("account.createInstead")}
          </button>
        )}
        {noticeKey && <p className="account-notice" role="status">{t(noticeKey)}</p>}
        {awaitingConfirm && (
          <div className="account-follow-up-block">
            <p className="account-note">{t("account.confirmHelp")}</p>
            <button
              type="button"
              className="secondary-button account-follow-up"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setResent("none");
                void auth
                  .resend(awaitingConfirm)
                  .then(() => setResent("sent"))
                  .catch(() => setResent("failed"))
                  .finally(() => setBusy(false));
              }}
            >
              {t("account.resend")}
            </button>
            {resent === "sent" && <p className="account-notice" role="status">{t("account.resent")}</p>}
            {resent === "failed" && <p className="coach-error" role="alert">{t("account.resendFailed")}</p>}
          </div>
        )}
      </form>
      <p className="account-note">{t("account.localNote")}</p>
    </section>
  );
}
