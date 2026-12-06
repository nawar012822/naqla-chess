import type { AppNotification } from "./types.ts";

export type Store = { items: AppNotification[]; loading: boolean; failed: boolean; userId: string | null; fresh: AppNotification | null; loaded: boolean };

type ChannelLike = { on: (type: string, filter: Record<string, unknown>, cb: () => void) => ChannelLike; subscribe: () => unknown };
export type ClientLike = { channel: (topic: string) => ChannelLike; removeChannel: (channel: ChannelLike) => unknown };

export type StoreDeps = {
  list: (limit: number) => Promise<AppNotification[]>;
  getClient: () => Promise<ClientLike | null>;
  /** Timer and visibility hooks, injected so the store runs without a browser in tests. */
  every: (fn: () => void, ms: number) => () => void;
  onVisible: (fn: () => void) => () => void;
};

const empty = (): Store => ({ items: [], loading: false, failed: false, userId: null, fresh: null, loaded: false });

/**
 * The notification store. One instance serves every component. `start` is idempotent: calling it again
 * for the same person while a start is in flight or running does nothing, and a start that has been
 * replaced or stopped while it waited never creates its channel. Every channel gets its own topic,
 * because supabase-js caches channels by topic and refuses new handlers on one that is subscribed.
 */
export function createNotificationStore(deps: StoreDeps) {
  let state: Store = empty();
  const listeners = new Set<() => void>();
  let generation = 0;
  let teardown: (() => void) | null = null;

  function set(next: Partial<Store>) {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  }

  async function refresh() {
    const asked = generation;
    try {
      const items = await deps.list(50);
      if (asked !== generation) return;
      const known = new Set(state.items.map((n) => n.id));
      const arrived = state.loaded ? items.find((n) => !n.read_at && !known.has(n.id)) ?? null : null;
      set({ items, loading: false, failed: false, loaded: true, fresh: arrived ?? state.fresh });
    } catch {
      if (asked !== generation) return;
      set({ loading: false, failed: true });
    }
  }

  function release() {
    teardown?.();
    teardown = null;
  }

  async function start(userId: string) {
    if (state.userId === userId) return;
    release();
    const mine = ++generation;
    set({ userId, loading: true, failed: false, items: [], fresh: null, loaded: false });
    await refresh();
    if (mine !== generation) return;
    const client = await deps.getClient();
    if (!client || mine !== generation) return;
    const channel = client
      .channel(`notifications-${userId}-${mine}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => { void refresh(); });
    channel.subscribe();
    const stopTimer = deps.every(() => { void refresh(); }, 60_000);
    const stopVisible = deps.onVisible(() => { void refresh(); });
    teardown = () => {
      stopTimer();
      stopVisible();
      void client.removeChannel(channel);
    };
  }

  function stop() {
    generation += 1;
    release();
    set(empty());
  }

  return {
    get: () => state,
    set,
    refresh,
    start,
    stop,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
