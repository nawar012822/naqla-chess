/**
 * One small icon-only "add friend" control for other people's rows and profiles.
 *
 * The owner asked for no text label: a small person-plus icon, one tap sends the request. The
 * accessible name and tooltip carry the meaning for screen readers and long-press.
 *
 * States, all icon only:
 *   person-plus  -> tap to send a request
 *   check        -> request already sent
 *   person-check -> already friends (not interactive)
 *   check        -> they asked you first: tap accepts
 *
 * Nothing renders for your own rows, for a blocked player, or when signed out.
 *
 * Usage: <FriendActionButton authorId={post.author_id} />
 */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../features/auth/useAuth.ts";
import { useI18n } from "../../i18n/index.tsx";
import {
  loadBlockedIds, loadFriendRows, loadRequests, respondToRequest, sendFriendRequest,
} from "../../features/social/api.ts";

type Graph = {
  me: string;
  friends: Set<string>;
  outgoing: Map<string, string>;
  incoming: Map<string, string>;
  blocked: Set<string>;
};

let cache: Graph | null = null;
let inflight: Promise<Graph | null> | null = null;

async function loadGraph(me: string): Promise<Graph> {
  const [rows, requests, blocked] = await Promise.all([loadFriendRows(), loadRequests(), loadBlockedIds()]);
  const friends = new Set<string>();
  for (const row of rows) friends.add(row.user_a === me ? row.user_b : row.user_a);
  const outgoing = new Map<string, string>();
  const incoming = new Map<string, string>();
  for (const request of requests) {
    if (request.from_id === me) outgoing.set(request.to_id, request.id);
    else incoming.set(request.from_id, request.id);
  }
  return { me, friends, outgoing, incoming, blocked: new Set(blocked) };
}

/** One shared fetch for a whole list of rows, refreshed after any action. */
function useGraph(me: string | null) {
  const [graph, setGraph] = useState<Graph | null>(cache);

  const refresh = useCallback(async (force = false) => {
    if (!me) { setGraph(null); return; }
    if (cache && cache.me !== me) cache = null;
    if (!force && cache) { setGraph(cache); return; }
    try {
      if (!inflight) inflight = loadGraph(me);
      const next = await inflight;
      cache = next;
      setGraph(next);
    } catch {
      /* signed out or offline: the button stays hidden */
    } finally {
      inflight = null;
    }
  }, [me]);

  useEffect(() => { void refresh(); }, [refresh]);

  return { graph, refresh: () => void refresh(true) };
}

function PersonPlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M10 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 9.5c3.6 0 6.5 1.9 6.5 4.2V20h-13v-2.3c0-2.3 2.9-4.2 6.5-4.2z" fill="currentColor" />
      <path d="M18.5 4.5h1.6v3h3v1.6h-3v3h-1.6v-3h-3V7.5h3z" fill="currentColor" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M9.6 17.2 4.8 12.4l1.5-1.5 3.3 3.3 7.6-7.6 1.5 1.5z" fill="currentColor" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M8.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm0 8.4c3.1 0 5.7 1.7 6 3.9H2.5c.3-2.2 2.9-3.9 6-3.9z" fill="currentColor" />
      <path d="M16.2 5.6a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8zm0 6.9c2.7 0 5 1.4 5.3 3.4h-4.3a5.6 5.6 0 0 0-2-3.3z" fill="currentColor" />
    </svg>
  );
}

export function FriendActionButton({ authorId, className = "" }: { authorId: string | null | undefined; className?: string }) {
  const { t } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn" && Boolean(auth.userId);
  const { graph, refresh } = useGraph(signedIn ? auth.userId : null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!signedIn || !authorId || !graph) return null;
  if (authorId === graph.me || graph.blocked.has(authorId)) return null;

  const isFriend = graph.friends.has(authorId);
  const pending = done || graph.outgoing.has(authorId);
  const incomingId = graph.incoming.get(authorId);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
      setDone(true);
      refresh();
    } catch {
      /* the database refused: leave the icon as it was */
    } finally {
      setBusy(false);
    }
  }

  if (isFriend) {
    return (
      <span className={`friend-chip is-friend ${className}`.trim()} title={t("social.alreadyFriends")} aria-label={t("social.alreadyFriends")} role="img">
        <UsersIcon />
      </span>
    );
  }

  if (incomingId && !pending) {
    return (
      <button
        type="button"
        className={`friend-chip is-add ${className}`.trim()}
        disabled={busy}
        title={t("social.accept")}
        aria-label={t("social.accept")}
        onClick={() => void run(() => respondToRequest(incomingId, true))}
      >
        <CheckIcon />
      </button>
    );
  }

  if (pending) {
    return (
      <span className={`friend-chip is-done ${className}`.trim()} title={t("social.requestSent")} aria-label={t("social.requestSent")} role="img">
        <CheckIcon />
      </span>
    );
  }

  return (
    <button
      type="button"
      className={`friend-chip is-add ${className}`.trim()}
      disabled={busy}
      title={t("social.addFriend")}
      aria-label={t("social.addFriend")}
      onClick={() => void run(() => sendFriendRequest(authorId))}
    >
      <PersonPlusIcon />
    </button>
  );
}
