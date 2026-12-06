import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { DevelopmentNotice } from "../components/PlannedList.tsx";
import { ChallengeDialog } from "../components/social/ChallengeDialog.tsx";
import { LeaderboardPanel } from "../components/social/LeaderboardPanel.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import type { UiLocale } from "../i18n/index.tsx";
import { Avatar } from "../components/Avatar.tsx";
import { Link, useRouter } from "../lib/router.tsx";
import { matchRoute } from "../lib/routes.ts";
import { isConfigured } from "../lib/supabase.ts";
import {
  acceptChallengeAndCreateGame,
  cancelChallenge,
  cancelRequest,
  challengeShownStatus,
  loadBlockedIds,
  loadChallenges,
  loadFriendRows,
  loadPrivacy,
  loadProfiles,
  loadRequests,
  otherSide,
  removeFriend,
  respondToChallenge,
  respondToRequest,
  savePrivacy,
  searchPlayers,
  sendFriendRequest,
  socialMessageKey,
  isolateLtr,
  timeControlLabel,
  unblockPlayer,
  type ChallengeRow,
  type PrivacySettings,
  type PublicProfile,
  type RequestRow,
} from "../features/social/api.ts";
import { isOnline, loadFriendsPresence } from "../features/social/presence.ts";
import { FollowingFeed } from "../components/social/FollowingFeed.tsx";
import type { MessageKey } from "../i18n/translate.ts";
import { SessionSkeleton } from "../components/SessionSkeleton.tsx";

type Tab = "friends" | "requests" | "challenges" | "board" | "search" | "following" | "privacy";

const CATEGORY_KEY = {
  bullet: "social.categoryBullet",
  blitz: "social.categoryBlitz",
  rapid: "social.categoryRapid",
  classical: "social.categoryClassical",
  custom: "social.categoryCustom",
} as const;

function errorKeyFor(error: unknown): MessageKey {
  const text = error instanceof Error ? error.message : String(error);
  if (text === "accounts-not-configured") return "social.errGeneric";
  if (text.includes("accept_challenge") || text.includes("Could not find the function")) return "social.errGameLayer";
  return socialMessageKey(text);
}

/** A friend's date in the reader's own language: the month name comes from the interface locale. */
function shortDate(locale: UiLocale, iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatDate(locale, date);
}

export function FriendsPage() {
  const { t, uiLocale } = useI18n();
  const auth = useAuth();
  const { navigate, search } = useRouter();
  // A rematch sends the player here with ?tab=challenges so they land on the waiting card.
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(search).get("tab") === "challenges" ? "challenges" : "friends"));
  const [friends, setFriends] = useState<{ id: string; since: string }[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [presence, setPresence] = useState<Record<string, string>>({});
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogFor, setDialogFor] = useState<PublicProfile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const userId = auth.userId;
  const signedIn = auth.status === "signedIn" && Boolean(userId);

  const loadAll = useCallback(async () => {
    if (!userId) return;
    setState("loading");
    try {
      const [friendRows, requestRows, challengeRows, blockedIds, presence] = await Promise.all([
        loadFriendRows(),
        loadRequests(),
        loadChallenges(),
        loadBlockedIds(),
        loadFriendsPresence().catch(() => ({})),
      ]);
      const ids = new Set<string>();
      friendRows.forEach((row) => ids.add(otherSide(row, userId)));
      requestRows.forEach((row) => ids.add(row.from_id === userId ? row.to_id : row.from_id));
      challengeRows.forEach((row) => ids.add(row.challenger_id === userId ? row.opponent_id : row.challenger_id));
      blockedIds.forEach((id) => ids.add(id));
      const loaded = await loadProfiles([...ids]);
      setProfiles(loaded);
      setFriends(friendRows.map((row) => ({ id: otherSide(row, userId), since: row.created_at })));
      setRequests(requestRows);
      setChallenges(challengeRows);
      setBlocked(blockedIds);
      setPresence(presence);
      setState("ready");
    } catch (error) {
      setErrorKey(errorKeyFor(error));
      setState("error");
    }
  }, [userId]);

  useEffect(() => {
    if (signedIn) void loadAll();
  }, [signedIn, loadAll]);

  const incoming = useMemo(() => requests.filter((row) => row.to_id === userId), [requests, userId]);
  const outgoing = useMemo(() => requests.filter((row) => row.from_id === userId), [requests, userId]);
  const now = Date.now();
  const incomingChallenges = useMemo(
    () => challenges.filter((row) => row.opponent_id === userId && challengeShownStatus(row, now) === "pending"),
    [challenges, userId, now],
  );
  const outgoingChallenges = useMemo(
    () => challenges.filter((row) => row.challenger_id === userId && challengeShownStatus(row, now) === "pending"),
    [challenges, userId, now],
  );

  const nameFor = (id: string) => profiles[id]?.display_name?.trim() || t("social.unnamed");
  const avatarFor = (id: string) => profiles[id]?.avatar_url ?? null;

  async function run(id: string, action: () => Promise<void>, success?: string) {
    setBusyId(id);
    setErrorKey(null);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
      await loadAll();
    } catch (error) {
      setErrorKey(errorKeyFor(error));
    } finally {
      setBusyId(null);
    }
  }

  async function acceptChallenge(challenge: ChallengeRow) {
    setBusyId(challenge.id);
    setErrorKey(null);
    try {
      const gameId = await acceptChallengeAndCreateGame(challenge.id);
      if (gameId) {
        // The live board is the online-play layer's page. Until it exists, say so instead of
        // dropping the player on a 404.
        if (matchRoute(`/play/online/${gameId}`).route.id !== "notFound") {
          navigate(`/play/online/${gameId}`);
          return;
        }
        setNotice(t("social.gameReady"));
        return;
      }
      setErrorKey("social.errGameLayer");
    } catch (error) {
      setErrorKey(errorKeyFor(error));
    } finally {
      setBusyId(null);
      await loadAll();
    }
  }

  if (!isConfigured()) {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("social.eyebrow")} title={t("social.title")} intro={t("social.intro")} />
        <DevelopmentNotice
          title={t("social.offTitle")}
          body={t("social.intro")}
          badge={t("common.inDevelopment")}
          items={[t("social.planned1"), t("social.planned2"), t("social.planned3")]}
        />
      </section>
    );
  }

  return (
    <section className="content-page social-page">
      <PageHeading eyebrow={t("social.eyebrow")} title={t("social.title")} intro={t("social.intro")} />

      {auth.status === "loading" ? (
        <SessionSkeleton />
      ) : !signedIn ? (
        <div className="social-empty">
          <strong>{t("social.signInTitle")}</strong>
          <p>{t("social.signInBody")}</p>
          <Link className="primary-button" to="/account">{t("social.signInCta")}</Link>
        </div>
      ) : (
        <>
          <div className="social-tabs" role="tablist" aria-label={t("social.title")}>
            {([
              ["friends", "social.tabFriends", friends.length],
              ["requests", "social.tabRequests", incoming.length],
              ["challenges", "social.tabChallenges", incomingChallenges.length],
              ["board", "social.tabBoard", 0],
              ["search", "social.tabSearch", 0],
              ["following", "social.tabFollowing", 0],
              ["privacy", "social.tabPrivacy", 0],
            ] as [Tab, MessageKey, number][]).map(([id, key, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? "social-tab active" : "social-tab"}
                onClick={() => setTab(id)}
              >
                {t(key)}
                {count > 0 ? <span className="tab-count">{count}</span> : null}
              </button>
            ))}
          </div>

          {tab === "following" ? <FollowingFeed /> : null}
          {errorKey ? <p className="error-message" role="alert">{t(errorKey)}</p> : null}
          {notice ? <p className="social-ok" role="status">{notice}</p> : null}

          {tab === "friends" ? (
            <div className="social-panel">
              {state === "loading" ? <p className="social-muted" role="status">{t("social.loading")}</p> : null}
              {state === "ready" && friends.length === 0 ? (
                <div className="social-empty">
                  <strong>{t("social.emptyFriends")}</strong>
                  <p>{t("social.emptyFriendsBody")}</p>
                  <button type="button" className="secondary-button" onClick={() => setTab("search")}>{t("social.tabSearch")}</button>
                </div>
              ) : null}
              <ul className="player-list">
                {friends.map((friend) => (
                  <li key={friend.id} className="player-row">
                    <Avatar url={avatarFor(friend.id)} name={nameFor(friend.id)} className="player-avatar" />
                    <div className="player-main">
                      <Link className="player-name" to={`/players/${friend.id}`}>{nameFor(friend.id)}</Link>
                      <span className="player-meta">
                        {isOnline(presence[friend.id]) ? (
                          <>
                            <span className="presence-dot" aria-hidden="true" />
                            {t("social.onlineNow")}
                          </>
                        ) : (
                          t("social.friendSince", { date: shortDate(uiLocale, friend.since) })
                        )}
                      </span>
                    </div>
                    <div className="player-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={busyId === friend.id}
                        onClick={() =>
                          setDialogFor(
                            profiles[friend.id] ?? {
                              id: friend.id,
                              display_name: nameFor(friend.id),
                              created_at: "",
                              visibility: "public",
                              show_ratings: true,
                              show_games: true,
                              allow_challenges: "friends",
                              friend_count: 0,
                            },
                          )
                        }
                      >
                        {t("social.challenge")}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busyId === friend.id}
                        onClick={() => {
                          if (!window.confirm(t("social.removeConfirm", { name: nameFor(friend.id) }))) return;
                          void run(friend.id, () => removeFriend(friend.id), t("social.removed"));
                        }}
                      >
                        {t("social.remove")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {blocked.length > 0 ? (
                <div className="social-blocked">
                  <strong>{t("social.blockedTitle")}</strong>
                  <ul className="player-list">
                    {blocked.map((id) => (
                      <li key={id} className="player-row">
                        <Avatar url={avatarFor(id)} name={nameFor(id)} className="player-avatar muted" />
                        <div className="player-main">
                          <span className="player-name">{nameFor(id)}</span>
                          <span className="player-meta">{t("social.blockedNote")}</span>
                        </div>
                        <div className="player-actions">
                          <button type="button" className="text-button" disabled={busyId === id} onClick={() => void run(id, () => unblockPlayer(id), t("social.unblocked"))}>
                            {t("social.unblock")}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "requests" ? (
            <div className="social-panel">
              <h2 className="social-section-title">{t("social.incoming")}</h2>
              {incoming.length === 0 ? <p className="social-muted">{t("social.emptyIncoming")}</p> : null}
              <ul className="player-list">
                {incoming.map((request) => (
                  <li key={request.id} className="player-row">
                    <Avatar url={avatarFor(request.from_id)} name={nameFor(request.from_id)} className="player-avatar" />
                    <div className="player-main">
                      <Link className="player-name" to={`/players/${request.from_id}`}>{nameFor(request.from_id)}</Link>
                      {request.message ? <span className="player-meta">“{request.message}”</span> : null}
                    </div>
                    <div className="player-actions">
                      <button type="button" className="primary-button" disabled={busyId === request.id} onClick={() => void run(request.id, () => respondToRequest(request.id, true), t("social.accepted"))}>
                        {t("social.accept")}
                      </button>
                      <button type="button" className="text-button" disabled={busyId === request.id} onClick={() => void run(request.id, () => respondToRequest(request.id, false), t("social.declined"))}>
                        {t("social.decline")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <h2 className="social-section-title">{t("social.outgoing")}</h2>
              {outgoing.length === 0 ? <p className="social-muted">{t("social.emptyOutgoing")}</p> : null}
              <ul className="player-list">
                {outgoing.map((request) => (
                  <li key={request.id} className="player-row">
                    <Avatar url={avatarFor(request.to_id)} name={nameFor(request.to_id)} className="player-avatar" />
                    <div className="player-main">
                      <Link className="player-name" to={`/players/${request.to_id}`}>{nameFor(request.to_id)}</Link>
                      <span className="player-meta">{t("social.waitingReply")}</span>
                    </div>
                    <div className="player-actions">
                      <button type="button" className="text-button" disabled={busyId === request.id} onClick={() => void run(request.id, () => cancelRequest(request.id), t("social.canceled"))}>
                        {t("social.cancel")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {tab === "challenges" ? (
            <div className="social-panel">
              <h2 className="social-section-title">{t("social.challengesIn")}</h2>
              {incomingChallenges.length === 0 ? <p className="social-muted">{t("social.emptyChallenges")}</p> : null}
              <ul className="player-list">
                {incomingChallenges.map((challenge) => (
                  <li key={challenge.id} className="player-row">
                    <Avatar url={avatarFor(challenge.challenger_id)} name={nameFor(challenge.challenger_id)} className="player-avatar" />
                    <div className="player-main">
                      <Link className="player-name" to={`/players/${challenge.challenger_id}`}>{nameFor(challenge.challenger_id)}</Link>
                      <span className="player-meta">
                        {t(CATEGORY_KEY[challenge.time_category])} · {isolateLtr(timeControlLabel(challenge.initial_ms, challenge.increment_ms))} · {challenge.rated ? t("social.rated") : t("social.casual")}
                      </span>
                      {challenge.message ? <span className="player-meta">“{challenge.message}”</span> : null}
                    </div>
                    <div className="player-actions">
                      <button type="button" className="primary-button" disabled={busyId === challenge.id} onClick={() => void acceptChallenge(challenge)}>
                        {t("social.playNow")}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busyId === challenge.id}
                        onClick={() => void run(challenge.id, async () => { await respondToChallenge(challenge.id, false); }, t("social.declined"))}
                      >
                        {t("social.decline")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <h2 className="social-section-title">{t("social.challengesOut")}</h2>
              {outgoingChallenges.length === 0 ? <p className="social-muted">{t("social.emptyChallengesOut")}</p> : null}
              <ul className="player-list">
                {outgoingChallenges.map((challenge) => (
                  <li key={challenge.id} className="player-row">
                    <Avatar url={avatarFor(challenge.opponent_id)} name={nameFor(challenge.opponent_id)} className="player-avatar" />
                    <div className="player-main">
                      <Link className="player-name" to={`/players/${challenge.opponent_id}`}>{nameFor(challenge.opponent_id)}</Link>
                      <span className="player-meta">
                        {t(CATEGORY_KEY[challenge.time_category])} · {isolateLtr(timeControlLabel(challenge.initial_ms, challenge.increment_ms))} · {t("social.waitingOpponent")}
                      </span>
                    </div>
                    <div className="player-actions">
                      <button type="button" className="text-button" disabled={busyId === challenge.id} onClick={() => void run(challenge.id, () => cancelChallenge(challenge.id), t("social.canceled"))}>
                        {t("social.cancel")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {tab === "board" ? <LeaderboardPanel signedIn={signedIn} userId={userId} /> : null}

          {tab === "search" ? (
            <SearchPanel onOpenProfile={(profile) => navigate(`/players/${profile.id}`)} onChallenge={(profile) => setDialogFor(profile)} />
          ) : null}

          {tab === "privacy" ? <PrivacyPanel /> : null}
        </>
      )}

      {dialogFor && userId ? (
        <ChallengeDialog
          opponent={dialogFor}
          challengerId={userId}
          onClose={() => setDialogFor(null)}
          onSent={() => {
            setDialogFor(null);
            setNotice(t("social.challengeSent"));
            void loadAll();
          }}
        />
      ) : null}
    </section>
  );
}

function SearchPanel({ onOpenProfile, onChallenge }: { onOpenProfile: (profile: PublicProfile) => void; onChallenge: (profile: PublicProfile) => void }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicProfile[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [sentTo, setSentTo] = useState<string[]>([]);

  async function search() {
    setBusy(true);
    setErrorKey(null);
    try {
      setResults(await searchPlayers(query));
    } catch (error) {
      setErrorKey(errorKeyFor(error));
    } finally {
      setBusy(false);
    }
  }

  async function add(profile: PublicProfile) {
    setBusy(true);
    setErrorKey(null);
    try {
      await sendFriendRequest(profile.id);
      setSentTo((current) => [...current, profile.id]);
    } catch (error) {
      setErrorKey(errorKeyFor(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="social-panel">
      <form
        className="social-search"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("social.searchPlaceholder")}
          aria-label={t("social.searchPlaceholder")}
        />
        <button type="submit" className="primary-button" disabled={busy}>{t("social.searchAction")}</button>
      </form>
      {errorKey ? <p className="error-message" role="alert">{t(errorKey)}</p> : null}
      {results === null ? <p className="social-muted">{t("social.searchHint")}</p> : null}
      {results !== null && results.length === 0 ? <p className="social-muted">{t("social.searchEmpty")}</p> : null}
      <ul className="player-list">
        {(results ?? []).map((profile) => (
          <li key={profile.id} className="player-row">
            <Avatar url={profile.avatar_url} name={profile.display_name} className="player-avatar" />
            <div className="player-main">
              <button type="button" className="player-name as-link" onClick={() => onOpenProfile(profile)}>
                {profile.display_name?.trim() || t("social.unnamed")}
              </button>
              <span className="player-meta">{t("social.friendCount", { count: profile.friend_count })}</span>
            </div>
            <div className="player-actions">
              {sentTo.includes(profile.id) ? (
                <span className="player-meta">{t("social.requestSent")}</span>
              ) : (
                <>
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => void add(profile)}>{t("social.addFriend")}</button>
                  <button type="button" className="text-button" onClick={() => onChallenge(profile)}>{t("social.challenge")}</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PrivacyPanel() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<PrivacySettings | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [saved, setSaved] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadPrivacy()
      .then((value) => {
        if (!cancelled) {
          setSettings(value);
          setState("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    if (!settings) return;
    setErrorKey(null);
    setSaved(false);
    try {
      await savePrivacy(settings);
      setSaved(true);
    } catch (error) {
      setErrorKey(errorKeyFor(error));
    }
  }

  if (state === "loading" || !settings) {
    return <p className="social-muted" role="status">{t("social.loading")}</p>;
  }
  if (state === "error") {
    return <p className="error-message" role="alert">{t("social.errGeneric")}</p>;
  }

  return (
    <div className="social-panel social-privacy">
      <p className="social-muted">{t("social.privacyIntro")}</p>

      <label className="field">
        <span>{t("social.allowChallenges")}</span>
        <select value={settings.allowChallenges} onChange={(event) => setSettings({ ...settings, allowChallenges: event.target.value as PrivacySettings["allowChallenges"] })}>
          <option value="friends">{t("social.challengesFriends")}</option>
          <option value="anyone">{t("social.challengesAnyone")}</option>
          <option value="nobody">{t("social.challengesNobody")}</option>
        </select>
      </label>

      <label className="field">
        <span>{t("social.allowMessages")}</span>
        <select value={settings.allowMessages} onChange={(event) => setSettings({ ...settings, allowMessages: event.target.value as PrivacySettings["allowMessages"] })}>
          <option value="anyone">{t("social.messagesAnyone")}</option>
          <option value="friends">{t("social.messagesFriends")}</option>
          <option value="nobody">{t("social.messagesNobody")}</option>
        </select>
      </label>
      <p className="field-hint">{t("social.messagesDirection")}</p>


      {errorKey ? <p className="error-message" role="alert">{t(errorKey)}</p> : null}
      {saved ? <p className="social-ok" role="status">{t("social.privacySaved")}</p> : null}
      <button type="button" className="primary-button" onClick={() => void save()}>{t("common.save")}</button>
    </div>
  );
}
