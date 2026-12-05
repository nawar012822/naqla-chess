import { useEffect, useState, type FormEvent } from "react";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import {
  currentSessionInfo,
  deleteOwnAccount,
  signOutOtherSessions,
  updatePassword,
  verifyPassword,
} from "../lib/supabase.ts";
import { formatDate } from "../i18n/translate.ts";

/**
 * Password change, the session this device holds, and account deletion. All three talk to the
 * account system directly; nothing here is simulated.
 */
export function SecurityPanel({ email }: { email: string | null }) {
  const { t, locale } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [noticeKey, setNoticeKey] = useState<MessageKey | null>(null);
  const [sessionStarted, setSessionStarted] = useState<string | null>(null);
  const [othersBusy, setOthersBusy] = useState(false);
  const [othersMessage, setOthersMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<MessageKey | null>(null);

  useEffect(() => {
    void currentSessionInfo().then((info) => setSessionStarted(info?.startedAt ?? null));
  }, []);

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setErrorKey(null);
    setNoticeKey(null);
    if (next.length < 8) {
      setErrorKey("security.tooShort");
      return;
    }
    if (next !== confirm) {
      setErrorKey("security.mismatch");
      return;
    }
    if (!email) {
      setErrorKey("security.signInNeeded");
      return;
    }
    setBusy(true);
    try {
      await verifyPassword(email, current);
      await updatePassword(next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setNoticeKey("security.changed");
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("invalid login credentials")) setErrorKey("security.wrong");
      else if (message.includes("different from the old")) setErrorKey("security.samePassword");
      else if (message.includes("at least") || message.includes("too short")) setErrorKey("security.tooShort");
      else setErrorKey("security.failed");
    } finally {
      setBusy(false);
    }
  }

  async function signOutOthers() {
    setOthersBusy(true);
    setOthersMessage(null);
    try {
      await signOutOtherSessions();
      setOthersMessage({ kind: "ok", text: t("security.signedOutOthers") });
    } catch {
      setOthersMessage({ kind: "error", text: t("security.signOutFailed") });
    } finally {
      setOthersBusy(false);
    }
  }

  async function removeAccount(event: FormEvent) {
    event.preventDefault();
    setDeleteError(null);
    if (!email || deleteEmail.trim().toLowerCase() !== email.toLowerCase()) {
      setDeleteError("security.deleteMismatch");
      return;
    }
    setDeleting(true);
    try {
      await deleteOwnAccount(deleteEmail);
      // The auth row is gone; the app's auth listener turns the page into signed out.
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      setDeleteError(message.includes("mismatch") ? "security.deleteMismatch" : "security.deleteFailed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="security-stack">
      <section className="settings-card security-card" aria-labelledby="security-password">
        <h2 id="security-password" className="security-heading">{t("security.passwordTitle")}</h2>
        <form className="account-form" onSubmit={(event) => void changePassword(event)}>
          <label htmlFor="security-current">{t("security.current")}</label>
          <input
            id="security-current"
            className="import-input"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
          <label htmlFor="security-new">{t("security.new")}</label>
          <input
            id="security-new"
            className="import-input"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            minLength={8}
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
          <label htmlFor="security-confirm">{t("security.confirm")}</label>
          <input
            id="security-confirm"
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
              {busy ? t("account.working") : t("security.change")}
            </button>
          </div>
          {errorKey && <p className="coach-error" role="alert">{t(errorKey)}</p>}
          {noticeKey && <p className="account-notice" role="status">{t(noticeKey)}</p>}
        </form>
      </section>

      <section className="settings-card security-card" aria-labelledby="security-sessions">
        <h2 id="security-sessions" className="security-heading">{t("security.sessionsTitle")}</h2>
        <p className="panel-intro">{t("security.sessionsBody")}</p>
        {sessionStarted && (
          <p className="field-hint">{t("security.sessionSince", { date: formatDate(locale, new Date(sessionStarted)) })}</p>
        )}
        <div className="account-actions">
          <button type="button" className="secondary-button" disabled={othersBusy} onClick={() => void signOutOthers()}>
            {othersBusy ? t("account.working") : t("security.signOutOthers")}
          </button>
        </div>
        {othersMessage && (
          <p className={othersMessage.kind === "ok" ? "account-notice" : "coach-error"} role="status">{othersMessage.text}</p>
        )}
      </section>

      <section className="settings-card security-card danger-card" aria-labelledby="security-danger">
        <h2 id="security-danger" className="security-heading">{t("security.dangerTitle")}</h2>
        <p className="panel-intro">{t("security.dangerBody")}</p>
        <p className="field-hint">{t("security.policy")}</p>
        {!deleteOpen ? (
          <div className="account-actions">
            <button type="button" className="danger-button" onClick={() => setDeleteOpen(true)}>
              {t("security.delete")}
            </button>
          </div>
        ) : (
          <form className="account-form" onSubmit={(event) => void removeAccount(event)}>
            <label htmlFor="security-delete-email">{t("security.deleteConfirmLabel")}</label>
            <input
              id="security-delete-email"
              className="import-input"
              dir="ltr"
              autoComplete="off"
              value={deleteEmail}
              onChange={(event) => setDeleteEmail(event.target.value)}
            />
            <div className="account-actions">
              <button type="submit" className="danger-button" disabled={deleting}>
                {deleting ? t("account.working") : t("security.deleteConfirm")}
              </button>
              <button type="button" className="text-button" onClick={() => setDeleteOpen(false)}>
                {t("security.deleteCancel")}
              </button>
            </div>
            {deleteError && <p className="coach-error" role="alert">{t(deleteError)}</p>}
          </form>
        )}
      </section>
    </div>
  );
}
