import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { pathForPlayer } from "../lib/routes.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { ChatRooms } from "../features/community/ChatRooms.tsx";
import { FriendsActivity } from "../components/community/FriendsActivity.tsx";
import { AuthorAvatar, MediaPicker, MediaView } from "../features/community/MediaBits.tsx";
import { FriendActionButton } from "../components/social/FriendActionButton.tsx";
import { loadAvatars, type UploadedImage } from "../features/community/media.ts";
import { takeCommunityDraft } from "../features/community/draft.ts";
import type { MyGame } from "../features/community/api.ts";
import type { MessageKey } from "../i18n/translate.ts";
import {
  addComment,
  createPost,
  deleteComment,
  deletePost,
  loadComments,
  loadFeed,
  loadMyGames,
  reportPost,
  setReaction,
  type Comment,
  type CommunityErrorCode,
  type FeedScope,
  type Post,
  type PostVisibility,
  type ReportReason,
} from "../features/community/api.ts";

const SCOPES: FeedScope[] = ["all", "friends", "mine"];
const VISIBILITIES: PostVisibility[] = ["public", "friends", "private"];
const REPORT_REASONS: ReportReason[] = ["abuse", "spam", "cheating", "privacy", "content", "other"];

const scopeKey: Record<FeedScope, MessageKey> = {
  all: "community.scopeAll",
  friends: "community.scopeFriends",
  mine: "community.scopeMine",
};

const visibilityKey: Record<PostVisibility, MessageKey> = {
  public: "community.visPublic",
  friends: "community.visFriends",
  private: "community.visPrivate",
};

const errorKey: Record<CommunityErrorCode, MessageKey> = {
  notSignedIn: "community.errNotSignedIn",
  suspended: "community.errSuspended",
  tooMany: "community.errTooMany",
  tooShort: "community.errTooShort",
  tooLong: "community.errTooLong",
  notVisible: "community.errNotVisible",
  forbidden: "community.errForbidden",
  ownGameOnly: "community.errOwnGame",
  failed: "community.errFailed",
};

function timeAgo(locale: string, iso: string): string {
  const then = new Date(iso).getTime();
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  const rtf = new Intl.RelativeTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", { numeric: "auto" });
  if (minutes < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}

/** The community feed: real posts from real accounts, with the rules enforced by the database. */
export function CommunityPage() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const [view, setView] = useState<"chat" | "posts" | "activity">("chat");
  const [scope, setScope] = useState<FeedScope>("all");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState<CommunityErrorCode | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<PostVisibility>("public");
  const [busy, setBusy] = useState(false);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentText, setCommentText] = useState("");
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>("abuse");
  const [reportDetails, setReportDetails] = useState("");
  const [reload, setReload] = useState(0);
  const [composerImage, setComposerImage] = useState<UploadedImage | null>(null);
  const [composerSticker, setComposerSticker] = useState<string | null>(null);
  const [commentImage, setCommentImage] = useState<UploadedImage | null>(null);
  const [commentSticker, setCommentSticker] = useState<string | null>(null);
  const [myGames, setMyGames] = useState<MyGame[]>([]);
  const [gameId, setGameId] = useState<string | null>(null);
  const [gamePickerOpen, setGamePickerOpen] = useState(false);
  const [avatars, setAvatars] = useState<Record<string, string>>({});

  const signedIn = auth.status === "signedIn";
  const selectedGame = gameId ? myGames.find((game) => game.id === gameId)?.label ?? null : null;

  // A draft handed over by another page (a saved analysis, for example) opens the posts tab.
  useEffect(() => {
    if (!signedIn) return;
    const draft = takeCommunityDraft();
    if (!draft) return;
    setBody(draft.text);
    // The draft names the game it is about, so the selector starts on that game instead of "no game".
    if (draft.gameId) setGameId(draft.gameId);
    setView("posts");
  }, [signedIn]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await loadFeed(scope);
      if (cancelled) return;
      if (result.ok) {
        setPosts(result.posts);
        setError(null);
      } else {
        setPosts([]);
        setError(result.code);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, reload, signedIn]);

  const refresh = useCallback(() => setReload((value) => value + 1), []);

  useEffect(() => {
    if (!signedIn || !posts || posts.length === 0) return;
    void (async () => setAvatars(await loadAvatars(posts.map((post) => post.author_id))))();
  }, [posts, signedIn]);

  useEffect(() => {
    if (!signedIn) {
      setMyGames([]);
      return;
    }
    void (async () => {
      const result = await loadMyGames();
      if (result.ok) setMyGames(result.games);
    })();
  }, [signedIn]);

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    const result = await createPost(body.trim(), visibility, composerImage?.path ?? null, composerSticker, gameId);
    setBusy(false);
    if (result.ok) {
      setBody("");
      setComposerImage(null);
      setComposerSticker(null);
      setGameId(null);
      setNotice(t("community.posted"));
      refresh();
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function remove(post: Post) {
    if (!window.confirm(t("community.deleteConfirm"))) return;
    const result = await deletePost(post.id);
    setNotice(result.ok ? t("community.deleted") : t(errorKey[result.code]));
    if (result.ok) refresh();
  }

  async function react(post: Post) {
    if (!signedIn) {
      setNotice(t("community.errNotSignedIn"));
      return;
    }
    const result = await setReaction(post.id, post.my_reaction);
    if (!result.ok) setNotice(t(errorKey[result.code]));
    refresh();
  }

  async function toggleComments(post: Post) {
    if (openComments === post.id) {
      setOpenComments(null);
      return;
    }
    setOpenComments(post.id);
    setCommentText("");
    setCommentImage(null);
    setCommentSticker(null);
    const result = await loadComments(post.id);
    if (result.ok) setComments((current) => ({ ...current, [post.id]: result.comments }));
  }

  async function submitComment(event: React.FormEvent, post: Post) {
    event.preventDefault();
    const text = commentText.trim();
    if (!text && !commentImage && !commentSticker) return;
    setBusy(true);
    const result = await addComment(post.id, text, commentImage?.path ?? null, commentSticker);
    setBusy(false);
    if (result.ok) {
      setCommentText("");
      setCommentImage(null);
      setCommentSticker(null);
      const refreshed = await loadComments(post.id);
      if (refreshed.ok) setComments((current) => ({ ...current, [post.id]: refreshed.comments }));
      refresh();
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function removeComment(post: Post, comment: Comment) {
    const result = await deleteComment(comment.id);
    if (result.ok) {
      const refreshed = await loadComments(post.id);
      if (refreshed.ok) setComments((current) => ({ ...current, [post.id]: refreshed.comments }));
      refresh();
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function sendReport(event: React.FormEvent, post: Post) {
    event.preventDefault();
    setBusy(true);
    const result = await reportPost(post, reportReason, reportDetails.trim());
    setBusy(false);
    if (result.ok) {
      setReporting(null);
      setReportDetails("");
      setNotice(t("community.reported"));
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  return (
    <section className="content-page community-page">
      <PageHeading eyebrow={t("community.eyebrow")} title={t("community.title")} intro={t("community.intro")} />

      <div className="community-switch" role="tablist" aria-label={t("community.title")}>
        <button
          type="button"
          role="tab"
          aria-selected={view === "chat"}
          className={view === "chat" ? "is-active" : ""}
          onClick={() => setView("chat")}
        >
          {t("community.viewChat")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "posts"}
          className={view === "posts" ? "is-active" : ""}
          onClick={() => setView("posts")}
        >
          {t("community.viewPosts")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "activity"}
          className={view === "activity" ? "is-active" : ""}
          onClick={() => setView("activity")}
        >
          {t("community.viewActivity")}
        </button>
      </div>

      {view === "activity" && <FriendsActivity />}

      {view === "chat" && <ChatRooms />}

      {view === "posts" && (
        <>
      {signedIn ? (
        <form className="composer" onSubmit={(event) => void publish(event)}>
          <textarea
            className="import-input composer-text"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={t("community.composerPlaceholder")}
            maxLength={2000}
            rows={3}
            aria-label={t("community.composerPlaceholder")}
          />
          <MediaPicker
            image={composerImage}
            sticker={composerSticker}
            onChange={({ image, sticker }) => {
              setComposerImage(image);
              setComposerSticker(sticker);
            }}
            onError={setNotice}
          />
          <div className="composer-row">
            <label className="composer-visibility">
              <span>{t("community.visibilityLabel")}</span>
              <select className="import-input" value={visibility} onChange={(event) => setVisibility(event.target.value as PostVisibility)}>
                {VISIBILITIES.map((item) => (
                  <option key={item} value={item}>{t(visibilityKey[item])}</option>
                ))}
              </select>
            </label>
            {myGames.length > 0 && (
              <div className="composer-visibility composer-game">
                <span id="composer-game-label">{t("community.shareGame")}</span>
                {/* The chosen game is our own element, not the native select: a long Latin name inside an
                    Arabic row has to keep its own direction and ellipsis at the end instead of being clipped
                    from the start, which is what a select does here. */}
                <button
                  type="button"
                  className="game-chip"
                  aria-haspopup="listbox"
                  aria-expanded={gamePickerOpen}
                  aria-labelledby="composer-game-label"
                  onClick={() => setGamePickerOpen((open) => !open)}
                >
                  {selectedGame ? (
                    <bdi dir="ltr" className="game-chip-name">{selectedGame}</bdi>
                  ) : (
                    <span className="game-chip-empty">{t("community.noGame")}</span>
                  )}
                </button>
                {gamePickerOpen && (
                  <ul className="game-chip-menu" role="listbox" aria-label={t("community.shareGame")}>
                    <li role="option" aria-selected={!gameId}>
                      <button type="button" onClick={() => { setGameId(null); setGamePickerOpen(false); }}>
                        {t("community.noGame")}
                      </button>
                    </li>
                    {myGames.map((game) => (
                      <li key={game.id} role="option" aria-selected={gameId === game.id}>
                        <button type="button" onClick={() => { setGameId(game.id); setGamePickerOpen(false); }}>
                          <bdi dir="ltr" className="game-chip-name">{game.label}</bdi>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <button type="submit" className="primary-button" disabled={busy || (body.trim().length < 3 && !composerImage && !composerSticker && !gameId)}>
              {t("community.post")}
            </button>
          </div>
          <p className="composer-hint">{t(visibility === "public" ? "community.visPublicHint" : visibility === "friends" ? "community.visFriendsHint" : "community.visPrivateHint")}</p>
        </form>
      ) : (
        <p className="community-signin">
          {t("community.signInToPost")} <Link to="/account">{t("community.signInLink")}</Link>
        </p>
      )}

      <div className="tournament-tabs community-tabs" role="tablist" aria-label={t("community.title")}>
        {SCOPES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={scope === item}
            className={`tournament-tab${scope === item ? " is-active" : ""}`}
            onClick={() => setScope(item)}
          >
            {t(scopeKey[item])}
          </button>
        ))}
      </div>

      {notice && <p className="account-notice" role="status">{notice}</p>}
      {error && <p className="import-error" role="alert">{t(errorKey[error])}</p>}
      {posts === null && <p className="account-note">{t("community.loading")}</p>}
      {posts !== null && posts.length === 0 && !error && <p className="tournament-empty">{t("community.empty")}</p>}

      <ul className="post-list">
        {(posts ?? []).map((post) => (
          <li className="post-card" key={post.id}>
            <div className="post-head">
              <span className="post-who">
                <AuthorAvatar name={post.author_name} url={avatars[post.author_id]} />
                <Link className="post-author" to={pathForPlayer(post.author_id)} data-author-id={post.author_id}>{post.author_name}</Link>
                <FriendActionButton authorId={post.author_id} />
              </span>
              <span className="post-meta">
                <span className={`post-vis vis-${post.visibility}`}>{t(visibilityKey[post.visibility])}</span>
                <time dateTime={post.created_at}>{timeAgo(locale, post.created_at)}</time>
              </span>
            </div>
            {post.body && <p className="post-body">{post.body}</p>}
            <MediaView imagePath={post.image_path} sticker={post.sticker} />
            {post.game_id && (
              <p className="post-game">
                <span>{t("community.sharedGame")}</span>
                <b dir="auto">{post.game_label ?? "?"}</b>
                {post.game_result && <i className="post-game-result" dir="ltr">{post.game_result}</i>}
              </p>
            )}
            <div className="post-actions">
              <button type="button" className={`post-action${post.my_reaction ? " is-on" : ""}`} onClick={() => void react(post)} aria-pressed={post.my_reaction}>
                ♥ {post.reactions}
              </button>
              <button type="button" className="post-action" onClick={() => void toggleComments(post)} aria-expanded={openComments === post.id}>
                {t("community.comments")} {post.comments}
              </button>
              {post.mine && (
                <button type="button" className="post-action danger" onClick={() => void remove(post)}>{t("community.delete")}</button>
              )}
              {!post.mine && signedIn && (
                <button type="button" className="post-action" onClick={() => setReporting(reporting === post.id ? null : post.id)}>{t("community.report")}</button>
              )}
            </div>

            {openComments === post.id && (
              <div className="post-comments">
                {(comments[post.id] ?? []).length === 0 ? (
                  <p className="account-note">{t("community.noComments")}</p>
                ) : (
                  <ul className="comment-list">
                    {(comments[post.id] ?? []).map((comment) => (
                      <li key={comment.id}>
                        <AuthorAvatar name={comment.author_name} url={avatars[comment.author_id]} small />
                        <b data-author-id={comment.author_id}>{comment.author_name}</b>
                        <FriendActionButton authorId={comment.author_id} />
                        <span>
                          {comment.body}
                          <MediaView imagePath={comment.image_path} sticker={comment.sticker} compact />
                        </span>
                        {comment.can_manage && (
                          <button type="button" className="comment-delete" onClick={() => void removeComment(post, comment)} aria-label={t("community.delete")}>×</button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {signedIn && (
                  <form className="comment-form" onSubmit={(event) => void submitComment(event, post)}>
                    <MediaPicker
                      image={commentImage}
                      sticker={commentSticker}
                      onChange={({ image, sticker }) => {
                        setCommentImage(image);
                        setCommentSticker(sticker);
                      }}
                      onError={setNotice}
                    />
                    <input
                      className="import-input"
                      value={commentText}
                      onChange={(event) => setCommentText(event.target.value)}
                      placeholder={t("community.commentPlaceholder")}
                      maxLength={800}
                      aria-label={t("community.commentPlaceholder")}
                    />
                    <button type="submit" className="secondary-button" disabled={busy || (!commentText.trim() && !commentImage && !commentSticker)}>{t("community.send")}</button>
                  </form>
                )}
              </div>
            )}

            {reporting === post.id && (
              <form className="report-form" onSubmit={(event) => void sendReport(event, post)}>
                <label>
                  <span>{t("community.reportReason")}</span>
                  <select className="import-input" value={reportReason} onChange={(event) => setReportReason(event.target.value as ReportReason)}>
                    {REPORT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>{t(("community.reason." + reason) as MessageKey)}</option>
                    ))}
                  </select>
                </label>
                <input
                  className="import-input"
                  value={reportDetails}
                  onChange={(event) => setReportDetails(event.target.value)}
                  placeholder={t("community.reportDetails")}
                  maxLength={2000}
                  aria-label={t("community.reportDetails")}
                />
                <button type="submit" className="secondary-button" disabled={busy || reportDetails.trim().length < 3}>{t("community.reportSend")}</button>
              </form>
            )}
          </li>
        ))}
      </ul>
        </>
      )}

      <section className="tournament-rules">
        <h2>{t("community.rulesTitle")}</h2>
        <ul className="check-list">
          <li>{t("community.rule1")}</li>
        </ul>
      </section>
    </section>
  );
}
