/**
 * One small "add friend" control for other people's rows (community posts, comments, chat rooms).
 *
 * The row stays in charge of its layout: pass the author's id and the button renders itself or
 * nothing at all. It never appears for your own rows, for a friend, for a blocked player, or while
 * a request is already on its way. Rules still live in the database; this only asks.
 *
 * Usage inside a row that already marks its author:
 *   <FriendActionButton authorId={post.author_id} />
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

export function FriendActionButton({ authorId, className = "" }: { authorId: string | null | undefined; className?: string }) {
  const { t } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn" && Boolean(auth.userId);
  const { graph, refresh } = useGraph(signedIn ? auth.userId : null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!signedIn || !authorId || !graph) return null;
  if (authorId === graph.me) return null;
  if (graph.friends.has(authorId) || graph.blocked.has(authorId)) return null;

  const pending = graph.outgoing.has(authorId);
  const incomingId = graph.incoming.get(authorId);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
      setDone(true);
      refresh();
    } catch {
      /* the database refused: leave the button as it was */
    } finally {
      setBusy(false);
    }
  }

  if (done || pending) {
    return <span className={`friend-chip is-done ${className}`.trim()}>{t("social.requestSent")}</span>;
  }

  if (incomingId) {
    return (
      <button
        type="button"
        className={`friend-chip is-add ${className}`.trim()}
        disabled={busy}
        onClick={() => void run(() => respondToRequest(incomingId, true))}
      >
        {t("social.accept")}
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`friend-chip is-add ${className}`.trim()}
      disabled={busy}
      onClick={() => void run(() => sendFriendRequest(authorId))}
    >
      {t("social.addFriend")}
    </button>
  );
}
