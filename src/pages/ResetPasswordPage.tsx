import { useEffect, useState, type FormEvent } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { supabaseClient, updatePassword, verifyPassword } from "../lib/supabase.ts";

type Phase = "checking" | "ready" | "noSession" | "done";

/**
 * Where a password-reset link lands. Supabase puts the recovery session in the URL hash; the
 * client picks it up on load, so the person is signed in for exactly long enough to set a new
 * password. Someone who is already signed in can change the password here too, and then the
 * current password is required.
 */
export function ResetPasswordPage() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>("checking");
  const [fromRecoveryLink, setFromRecoveryLink] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  useEffect(() => {
    // The hash is consumed by the client, so read it before anything else looks at it.
    const hash = window.location.hash;
    const recovery = hash.includes("type=recovery");
    setFromRecoveryLink(recovery);

    let cancelled = false;
    void (async () => {
      const client = await supabaseClient();
      if (!client || cancelled) {
        if (!cancelled) setPhase("noSession");
        return;
      }
      const { data } = await client.auth.getSession();
      if (cancelled) return;
      if (data.session) {
        setEmail(data.session.user.email ?? null);
        setPhase("ready");
      } else {
        setPhase("noSession");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrorKey(null);
    if (next.length < 8) {
      setErrorKey("reset.tooShort");
      return;
    }
    if (next !== confirm) {
      setErrorKey("reset.mismatch");
      return;
    }
    setBusy(true);
    try {
      if (!fromRecoveryLink && email) await verifyPassword(email, current);
      await updatePassword(next);
      setPhase("done");
      setNext("");
      setConfirm("");
      setCurrent("");
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("invalid login credentials")) setErrorKey("security.wrong");
      else if (message.includes("different from the old")) setErrorKey("reset.samePassword");
      else if (message.includes("at least") || message.includes("too short")) setErrorKey("reset.tooShort");
      else if (message.includes("session")) setErrorKey("reset.noSession");
      else setErrorKey("reset.failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="content-page narrow-page">
      <PageHeading eyebrow={t("reset.eyebrow")} title={t("reset.title")} intro={t("reset.intro")} />

      {phase === "checking" && (
        <section className="account-panel">
          <p role="status">{t("reset.checking")}</p>
        </section>
      )}

      {phase === "noSession" && (
        <section className="account-panel">
          <h2>{t("reset.noSession")}</h2>
          <p>{t("forgot.intro")}</p>
          <div className="account-actions">
            <Link className="primary-button" to="/forgot-password">{t("reset.request")}</Link>
            <Link className="text-button" to="/account">{t("reset.signIn")}</Link>
          </div>
        </section>
      )}

      {phase === "done" && (
        <section className="account-panel">
          <h2>{t("reset.done")}</h2>
          <div className="account-actions">
            <Link className="primary-button" to="/account">{t("reset.signIn")}</Link>
          </div>
        </section>
      )}

      {phase === "ready" && (
        <section className="account-panel">
          {email && <p className="account-email" dir="ltr">{email}</p>}
          <form className="account-form" onSubmit={(event) => void submit(event)}>
            {!fromRecoveryLink && (
              <>
                <label htmlFor="reset-current">{t("security.current")}</label>
                <input
                  id="reset-current"
                  className="import-input"
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  required
                  value={current}
                  onChange={(event) => setCurrent(event.target.value)}
                />
              </>
            )}
            <label htmlFor="reset-next">{t("reset.new")}</label>
            <input
              id="reset-next"
              className="import-input"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              required
              minLength={8}
              value={next}
              onChange={(event) => setNext(event.target.value)}
            />
            <label htmlFor="reset-confirm">{t("reset.confirm")}</label>
            <input
              id="reset-confirm"
              className="import-input"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
            <div className="account-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? t("account.working") : t("reset.submit")}
              </button>
              <Link className="text-button" to="/account">{t("reset.signIn")}</Link>
            </div>
            {errorKey && <p className="coach-error" role="alert">{t(errorKey)}</p>}
          </form>
        </section>
      )}
    </section>
  );
}
