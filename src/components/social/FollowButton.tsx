/**
 * Follow / unfollow a player, with the follower count. The count is public; the follower list is not.
 */
import { useEffect, useState } from "react";
import { useAuth } from "../../features/auth/useAuth.ts";
import { useI18n } from "../../i18n/index.tsx";
import { followPlayer, loadFollowState, unfollowPlayer, type FollowState } from "../../features/social/follows.ts";

export function FollowButton({ playerId, onChange }: { playerId: string; onChange?: (state: FollowState) => void }) {
  const { t } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn" && Boolean(auth.userId);
  const [state, setState] = useState<FollowState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadFollowState(playerId)
      .then((value) => { if (!cancelled) setState(value); })
      .catch(() => { if (!cancelled) setState(null); });
    return () => { cancelled = true; };
  }, [playerId]);

  if (!state) return null;

  async function toggle() {
    if (!state || busy || !signedIn) return;
    setBusy(true);
    try {
      if (state.following) await unfollowPlayer(playerId);
      else await followPlayer(playerId);
      const next = await loadFollowState(playerId);
      setState(next);
      onChange?.(next);
    } catch {
      /* refused: leave the button as it was */
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="follow-wrap">
      {signedIn ? (
        <button
          type="button"
          className={state.following ? "secondary-button follow-button is-on" : "secondary-button follow-button"}
          disabled={busy}
          aria-pressed={state.following}
          onClick={() => void toggle()}
        >
          {state.following ? t("social.unfollowAction") : t("social.followAction")}
        </button>
      ) : null}
      <span className="follow-count" title={t("social.followers")}>
        <b>{state.followers}</b> {t("social.followers")}
      </span>
    </span>
  );
}
