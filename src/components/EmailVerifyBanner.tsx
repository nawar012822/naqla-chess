import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { useAuth } from "../features/auth/useAuth.ts";

/**
 * A thin line under the header while the address is unconfirmed. It only exists when the project
 * has email confirmation on, and it can be dismissed for the visit so it never blocks the board.
 */
export function EmailVerifyBanner() {
  const { t } = useI18n();
  const auth = useAuth();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [dismissed, setDismissed] = useState(false);

  if (auth.status !== "signedIn" || auth.emailConfirmed || dismissed || !auth.email) return null;

  return (
    <div className="verify-banner" role="status">
      <span className="verify-icon" aria-hidden="true">✉</span>
      <p>{t("verify.banner", { email: auth.email })}</p>
      <div className="verify-actions">
        <button
          type="button"
          className="text-button"
          disabled={state === "sending"}
          onClick={() => {
            setState("sending");
            void auth
              .resend(auth.email ?? "")
              .then(() => setState("sent"))
              .catch(() => setState("failed"));
          }}
        >
          {state === "sent" ? t("verify.sent") : state === "failed" ? t("verify.failed") : t("verify.resend")}
        </button>
        <button type="button" className="text-button verify-dismiss" onClick={() => setDismissed(true)}>
          {t("verify.later")}
        </button>
      </div>
    </div>
  );
}
