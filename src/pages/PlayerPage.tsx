import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { Avatar } from "../components/Avatar.tsx";
import { ChallengeDialog } from "../components/social/ChallengeDialog.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import { Link, useRouter } from "../lib/router.tsx";
import { PublicProfileBlocks } from "../components/PublicProfileBlocks.tsx";
import { BadgesBlock } from "../components/profile/BadgesBlock.tsx";
import { loadPublicProfile, loadPublicProfileById } from "../lib/supabase.ts";
import {
  blockPlayer,
  cancelRequest,
  formatRating,
  loadFriendState,
  loadPlayerRatings,
  loadHandleForPlayer,
  loadProfile,
  removeFriend,
  reportPlayer,
  respondToRequest,
  sendFriendRequest,
  socialMessageKey,
  unblockPlayer,
  type FriendState,
  type OwnerPublicProfile,
  type PlayerRating,
  type PublicProfile,
} from "../features/social/api.ts";
import { FollowButton } from "../components/social/FollowButton.tsx";
import { gamesCountText } from "../features/profile/counts.ts";
import type { MessageKey } from "../i18n/translate.ts";

const CATEGORY_KEY = {
  bullet: "social.categoryBullet",
  blitz: "social.categoryBlitz",
  rapid: "social.categoryRapid",
  classical: "social.categoryClassical",
} as const;

const REASONS = ["abuse", "cheating", "spam", "privacy", "other"] as const;

function errorKeyFor(error: unknown): MessageKey {
  const text = error instanceof Error ? error.message : String(error);
  if (text === "accounts-not-configured") return "social.errGeneric";
  return socialMessageKey(text);
}

/** A player's public page (5.14): what they chose to show, and the actions a visitor can take. */
export function PlayerPage({ playerId }: { playerId: string }) {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const { navigate } = useRouter();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [ratings, setRatings] = useState<PlayerRating[]>([]);
  const [ownerProfile, setOwnerProfile] = useState<OwnerPublicProfile | null>(null);
  // The published blocks (achievements, tournaments, games) come from the same call the shared
  // link uses, so the player page and /player?u=<handle> cannot drift apart.
  const [published, setPublished] = useState<Awaited<ReturnType<typeof loadPublicProfile>>>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [friendState, setFriendState] = useState<FriendState | null>(null);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [requestRefused, setRequestRefused] = useState(false);
  const [showChallenge, setShowChallenge] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("abuse");
  const [details, setDetails] = useState("");

  const userId = auth.userId;
  const signedIn = auth.status === "signedIn" && Boolean(userId);
  const isMe = Boolean(userId && userId === playerId);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const found = await loadProfile(playerId);
      if (!found) {
        setState("missing");
        return;
      }
      setProfile(found);
      setState("ready");
      const handle = await loadHandleForPlayer(playerId).catch(() => null);
      // The privacy switches decide whether this page is public, not whether a handle exists.
      // A leaderboard row opens here by id, so a public profile with no handle still renders.
      const shared = handle
        ? await loadPublicProfile(handle).catch(() => null)
        : await loadPublicProfileById(playerId).catch(() => null);
      setOwnerProfile(shared ? (shared as unknown as OwnerPublicProfile) : null);
      setPublished(shared);
      if (signedIn) {
        if (!isMe) setFriendState(await loadFriendState(playerId));
        // The owner sees their own ratings here too: /players/<own id> used to say "no rating yet"
        // while /profile showed the number.
        if (isMe || shared) {
          setRatings(await loadPlayerRatings(playerId).catch(() => []));
        }
      }
    } catch (error) {
      setErrorKey(errorKeyFor(error));
      setState("error");
    }
  }, [playerId, signedIn, isMe]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
      await load();
    } catch (error) {
      setErrorKey(errorKeyFor(error));
    } finally {
      setBusy(false);
    }
  }

  const name = profile?.display_name?.trim() || t("social.unnamed");

  if (state === "loading") {
    return (
      <section className="content-page">
        <p className="social-muted" role="status">{t("social.loading")}</p>
      </section>
    );
  }

  if (state === "missing" || state === "error") {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("social.eyebrow")} title={t("social.playerMissing")} intro={t("social.playerMissingBody")} />
        <Link className="secondary-button" to="/friends">{t("social.backToFriends")}</Link>
      </section>
    );
  }

  if (!profile) return null;

  const privateProfile = !ownerProfile && !isMe;

  return (
    <section className="content-page player-page">
      <div className="player-hero">
        <Avatar url={ownerProfile?.avatar_url} name={name} className="player-avatar large" />
        <div>
          <h1>{name}</h1>
          <p className="social-muted">
            {privateProfile
              ? t("social.profilePrivate")
              : t("social.playerJoined", {
                  date: formatDate(locale, new Date(ownerProfile?.joined_at ?? profile.created_at)),
                })}
          </p>
          {published?.bio ? <p className="profile-bio">{published.bio}</p> : null}
          <p className="social-muted">{t("social.friendCount", { count: profile.friend_count })}</p>
        </div>
      </div>

      {errorKey ? <p className="error-message" role="alert">{t(errorKey)}</p> : null}
      {notice ? <p className="social-ok" role="status">{notice}</p> : null}

      {privateProfile ? (
        <div className="social-empty">
          <strong>{t("social.privateProfile")}</strong>
          <p>{t("social.privateProfileBody")}</p>
        </div>
      ) : (
        <>
          {published ? (
            <>
              <PublicProfileBlocks profile={published} />
              <BadgesBlock userId={playerId} />
            </>
          ) : (
            <>
              <h2 className="social-section-title">{t("social.playerRatings")}</h2>
              {ratings.length === 0 ? (
                <p className="social-muted">{t("social.playerNoRatings")}</p>
              ) : (
                <ul className="rating-grid">
                  {ratings.map((rating) => (
                    <li key={rating.category}>
                      <span>{t(CATEGORY_KEY[rating.category])}</span>
                      <strong>{formatRating(rating.rating)}</strong>
                      <small>{gamesCountText(t, locale, rating.games)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}

      {!isMe ? (
        <div className="player-follow-row">
          <FollowButton playerId={playerId} />
        </div>
      ) : null}

      {signedIn && !isMe ? (
        <div className="player-social-actions">
          {friendState?.friends ? (
            <>
              <button type="button" className="primary-button" disabled={busy} onClick={() => setShowChallenge(true)}>
                {t("social.challenge")}
              </button>
              <Link className="secondary-button" to={`/messages?with=${playerId}`}>
                {t("social.dmOpen")}
              </Link>
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm(t("social.removeConfirm", { name }))) return;
                  void act(() => removeFriend(playerId), t("social.removed"));
                }}
              >
                {t("social.remove")}
              </button>
            </>
          ) : friendState?.incomingRequestId ? (
            <>
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() => void act(async () => { await respondToRequest(friendState.incomingRequestId!, true); }, t("social.accepted"))}
              >
                {t("social.accept")}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => void act(async () => { await respondToRequest(friendState.incomingRequestId!, false); }, t("social.declined"))}
              >
                {t("social.decline")}
              </button>
            </>
          ) : friendState?.outgoingRequestId ? (
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => void act(async () => { await cancelRequest(friendState.outgoingRequestId!); }, t("social.canceled"))}
            >
              {t("social.requestPending")}
            </button>
          ) : requestRefused ? (
            <p className="social-muted">{t("social.requestUnavailable")}</p>
          ) : (
            <div className="social-add-form">
              <input
                type="text"
                value={message}
                maxLength={200}
                placeholder={t("social.requestMessageHint")}
                aria-label={t("social.requestMessage")}
                onChange={(event) => setMessage(event.target.value)}
              />
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() => void act(async () => {
                  try {
                    await sendFriendRequest(playerId, message);
                    setMessage("");
                  } catch (error) {
                    // A block on their side is not ours to reveal: the control just goes away.
                    setRequestRefused(true);
                    throw error;
                  }
                }, t("social.requestSent"))}
              >
                {t("social.addFriend")}
              </button>
            </div>
          )}

          {friendState?.blocked ? (
            <button type="button" className="text-button" disabled={busy} onClick={() => void act(() => unblockPlayer(playerId), t("social.unblocked"))}>
              {t("social.unblock")}
            </button>
          ) : (
            <button
              type="button"
              className="text-button danger"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(t("social.blockConfirm", { name }))) return;
                void act(() => blockPlayer(playerId), t("social.blocked"));
              }}
            >
              {t("social.block")}
            </button>
          )}

          <button type="button" className="text-button" onClick={() => setReportOpen((open) => !open)}>
            {t("social.report")}
          </button>
        </div>
      ) : null}

      {isMe ? (
        <p className="social-muted">
          {t("social.thisIsYou")} <Link to="/friends">{t("social.manageFriends")}</Link>
        </p>
      ) : null}

      {reportOpen ? (
        <form
          className="social-panel report-form"
          onSubmit={(event) => {
            event.preventDefault();
            void act(async () => {
              await reportPlayer(playerId, name, reason, details);
              setDetails("");
              setReportOpen(false);
            }, t("social.reportSent"));
          }}
        >
          <label className="field">
            <span>{t("social.reportReason")}</span>
            <select value={reason} onChange={(event) => setReason(event.target.value as (typeof REASONS)[number])}>
              {REASONS.map((value) => (
                <option key={value} value={value}>
                  {t(`social.reason_${value}` as MessageKey)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("social.reportDetails")}</span>
            <textarea value={details} required maxLength={2000} rows={3} onChange={(event) => setDetails(event.target.value)} />
          </label>
          <div className="social-sheet-actions">
            <button type="button" className="secondary-button" onClick={() => setReportOpen(false)}>{t("common.cancel")}</button>
            <button type="submit" className="primary-button" disabled={busy}>{t("social.reportSend")}</button>
          </div>
        </form>
      ) : null}

      {showChallenge && userId ? (
        <ChallengeDialog
          opponent={profile}
          challengerId={userId}
          onClose={() => setShowChallenge(false)}
          onSent={() => {
            setShowChallenge(false);
            setNotice(t("social.challengeSent"));
            navigate("/friends");
          }}
        />
      ) : null}
    </section>
  );
}