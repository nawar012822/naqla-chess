import { useState } from "react";
import { submitReport, type ReportReason } from "../features/admin/owner.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";

const REASONS: ReportReason[] = ["abuse", "cheating", "spam", "privacy", "content", "other"];

/**
 * A real report reaches the moderation queue in the database.
 * Signed out, the form says so instead of collecting text it cannot send.
 */
export function ReportForm() {
  const { t } = useI18n();
  const auth = useAuth();
  const [reason, setReason] = useState<ReportReason>("abuse");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  if (!auth.configured) return null;

  if (auth.status !== "signedIn") {
    return <p className="account-note">{t("report.signIn")}</p>;
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    setError(null);
    const result = await submitReport({ targetKind: "general", reason, details });
    if (result.ok) {
      setState("sent");
      setDetails("");
      return;
    }
    setState("idle");
    setError(
      result.reason === "rateLimited" ? t("report.rateLimited")
      : result.reason === "invalid" ? t("report.invalid")
      : t("report.failed"),
    );
  }

  if (state === "sent") {
    return (
      <p className="account-notice" role="status">{t("report.sent")}</p>
    );
  }

  return (
    <form className="report-form" onSubmit={(event) => void send(event)}>
      <label className="admin-field">
        <span>{t("report.reason")}</span>
        <select className="import-input" value={reason} onChange={(event) => setReason(event.target.value as ReportReason)}>
          {REASONS.map((option) => <option key={option} value={option}>{t(("report.reason." + option) as never)}</option>)}
        </select>
      </label>
      <label className="admin-field">
        <span>{t("report.details")}</span>
        <textarea
          className="import-input"
          rows={4}
          maxLength={2000}
          required
          value={details}
          placeholder={t("report.detailsHint")}
          onChange={(event) => setDetails(event.target.value)}
        />
      </label>
      <p className="account-note">{t("report.privacyNote")}</p>
      <button type="submit" className="primary-button" disabled={state === "sending"}>{state === "sending" ? t("report.sending") : t("report.send")}</button>
      {error && <p className="account-note report-error" role="alert">{error}</p>}
    </form>
  );
}
