import { useEffect, useState } from "react";
import { Link, useRouter } from "../lib/router.tsx";
import { useI18n } from "../i18n/index.tsx";
import { currentUserId, supabaseClient } from "../lib/supabase.ts";

/**
 * Opening an invite link (spec 5.6): the code in the address is the whole invitation. The page
 * asks the server what the invite is for, and accepting is one call that creates the game and
 * makes this player black. The host is always white, and only one player can accept.
 */

type Preview = {
  status: "open" | "accepted" | "expired" | "cancelled" | "declined";
  category: string;
  initialMs: number;
  incrementMs: number;
  rated: boolean;
  hostName: string | null;
  isHost: boolean;
  gameId: string | null;
};

const CATEGORY_KEY = {
  bullet: "online.bullet",
  blitz: "online.blitz",
  rapid: "online.rapid",
  classical: "online.classical",
} as const;

function controlLabel(initialMs: number, incrementMs: number): string {
  const minutes = Math.round(initialMs / 60000);
  return incrementMs > 0 ? `${minutes}+${Math.round(incrementMs / 1000)}` : `${minutes}+0`;
}

export function OnlineInvitePage({ code }: { code: string }) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void currentUserId().then((id) => {
      setUserId(id);
      setReady(true);
    });
  }, []);

  async function call(action: string, extra: Record<string, unknown> = {}) {
    const client = await supabaseClient();
    const token = client ? (await client.auth.getSession()).data.session?.access_token : null;
    if (!token) return { ok: false, status: 401, body: { error: "not-signed-in" } };
    const response = await fetch("/api/move", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ action, ...extra }),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, status: response.status, body };
  }

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const result = await call("invite-preview", { code });
      if (cancelled) return;
      if (!result.ok) {
        setError(String(result.body.error ?? "invite-not-found"));
        return;
      }
      setPreview(result.body as unknown as Preview);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, code]);

  async function accept() {
    setBusy(true);
    setError("");
    const result = await call("invite-accept", { code });
    setBusy(false);
    if (!result.ok) {
      setError(String(result.body.error ?? "invite-failed"));
      return;
    }
    const gameId = result.body.gameId;
    if (typeof gameId === "string") navigate("/play/online/" + gameId);
  }

  return (
    <section className="content-page online-invite">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ONLINE</span>
        <h1>{t("online.inviteTitle")}</h1>
      </div>

      {ready && !userId && (
        <div className="online-lobby-panel">
          <p className="online-lobby-note">{t("online.inviteSignedOut")}</p>
          <p>
            <Link className="primary-button" to={"/account?next=" + encodeURIComponent("/play/online/invite/" + code)}>
              {t("online.inviteSignInCta")}
            </Link>
          </p>
        </div>
      )}

      {userId && !preview && !error && <p className="online-lobby-note">{t("online.inviteLoading")}</p>}

      {userId && preview && (
        <div className="online-lobby-panel">
          <p className="online-invite-line">
            <strong>{preview.hostName || t("online.opponentUnknown")}</strong>{" "}
            {t("online.inviteFrom")}
          </p>
          <p className="online-lobby-note">
            {t("online.timeControl")}: {controlLabel(preview.initialMs, preview.incrementMs)} ·{" "}
            {preview.rated ? t("online.rated") : t("online.casual")} · {t(CATEGORY_KEY[preview.category as keyof typeof CATEGORY_KEY] ?? "online.blitz")}
          </p>

          {preview.status === "open" && !preview.isHost && (
            <button type="button" className="primary-button online-find" onClick={() => void accept()} disabled={busy}>
              {busy ? t("online.inviteAccepting") : t("online.inviteAccept")}
            </button>
          )}

          {preview.status === "open" && preview.isHost && (
            <p className="online-lobby-note">{t("online.inviteIsYours")}</p>
          )}

          {preview.status === "accepted" && preview.gameId && (
            <p><Link className="primary-button" to={"/play/online/" + preview.gameId}>{t("online.inviteOpenGame")}</Link></p>
          )}

          {preview.status === "accepted" && !preview.gameId && (
            <p className="online-lobby-note">{t("online.inviteAlreadyTaken")}</p>
          )}

          {preview.status === "expired" && <p className="online-lobby-note">{t("online.inviteExpired")}</p>}
          {preview.status === "cancelled" && <p className="online-lobby-note">{t("online.inviteCancelled")}</p>}
        </div>
      )}

      {error && <p className="error-message" role="alert">{t("online.inviteFailed")}</p>}
    </section>
  );
}
