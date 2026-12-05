import { useState, type FormEvent } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { isConfigured, sendPasswordReset } from "../lib/supabase.ts";

/** Ask for the email that starts a password reset. Answers the same way for unknown addresses. */
export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrorKey(null);
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("rate limit") || message.includes("too many")) setErrorKey("forgot.rateLimited");
      else if (message.includes("invalid") && message.includes("email")) setErrorKey("forgot.invalidEmail");
      else if (message === "accounts-not-configured") setErrorKey("account.offBody");
      else setErrorKey("forgot.failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="content-page narrow-page">
      <PageHeading eyebrow={t("forgot.eyebrow")} title={t("forgot.title")} intro={t("forgot.intro")} />
      {!isConfigured() ? (
        <section className="account-panel">
          <h2>{t("account.offTitle")}</h2>
          <p>{t("account.offBody")}</p>
        </section>
      ) : (
        <section className="account-panel">
          <form className="account-form" onSubmit={(event) => void submit(event)}>
            <label htmlFor="forgot-email">{t("account.email")}</label>
            <input
              id="forgot-email"
              className="import-input"
              type="email"
              dir="ltr"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <div className="account-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? t("account.working") : t("forgot.submit")}
              </button>
              <Link className="text-button" to="/account">{t("forgot.back")}</Link>
            </div>
            {errorKey && <p className="coach-error" role="alert">{t(errorKey)}</p>}
            {sent && <p className="account-notice" role="status">{t("forgot.sent")}</p>}
          </form>
        </section>
      )}
    </section>
  );
}
