/**
 * Share a game or an analysis into the community feed, from whichever page owns the item.
 *
 * Usage:
 *   <ShareToCommunity kind="game" id={gameId} />
 *   <ShareToCommunity kind="analysis" id={reviewId} title="..." url="/analysis?..." />
 */
import { useState } from "react";
import { useAuth } from "../../features/auth/useAuth.ts";
import { useI18n } from "../../i18n/index.tsx";
import { shareAnalysisToCommunity, shareGameToCommunity } from "../../features/social/share.ts";

type Props =
  | { kind: "game"; id: string; label?: string; className?: string }
  | { kind: "analysis"; id: string; title: string; url: string; label?: string; className?: string };

export function ShareToCommunity(props: Props) {
  const { t } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn" && Boolean(auth.userId);
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!signedIn) return null;

  async function send() {
    setBusy(true);
    setFailed(false);
    try {
      if (props.kind === "game") await shareGameToCommunity(props.id, body);
      else await shareAnalysisToCommunity(props.title, props.url, body);
      setDone(true);
      setOpen(false);
      setBody("");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="social-ok" role="status">{t("social.shareDone")}</p>;

  return (
    <div className={`share-box ${props.className ?? ""}`.trim()}>
      <button type="button" className="secondary-button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {props.label ?? t("social.shareAction")}
      </button>
      {open ? (
        <form className="share-sheet" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <label className="field">
            <span>{t("social.shareBodyLabel")}</span>
            <textarea rows={2} maxLength={500} value={body} onChange={(event) => setBody(event.target.value)} placeholder={t("social.shareBodyHint")} />
          </label>
          {failed ? <p className="error-message" role="alert">{t("social.shareFailed")}</p> : null}
          <div className="social-sheet-actions">
            <button type="button" className="secondary-button" onClick={() => setOpen(false)}>{t("common.cancel")}</button>
            <button type="submit" className="primary-button" disabled={busy}>{t("social.shareSend")}</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
