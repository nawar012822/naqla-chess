import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "../auth/useAuth.ts";
import { supabaseClient } from "../../lib/supabase.ts";
import { clearAll, listNotifications, markAllRead, markRead, removeNotification } from "./api.ts";
import { createNotificationStore, type ClientLike } from "./store.ts";

const store = createNotificationStore({
  list: listNotifications,
  getClient: async () => (await supabaseClient()) as unknown as ClientLike | null,
  every: (fn, ms) => {
    const timer = window.setInterval(fn, ms);
    return () => window.clearInterval(timer);
  },
  onVisible: (fn) => {
    const handler = () => { if (document.visibilityState === "visible") fn(); };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  },
});
const { set, refresh, start, stop, subscribe } = store;
let users = 0;

export function useNotifications() {
  const auth = useAuth();
  const snapshot = useSyncExternalStore(subscribe, store.get);
  const userId = auth.status === "signedIn" ? auth.userId : null;

  useEffect(() => {
    users += 1;
    return () => {
      users -= 1;
      if (users === 0) stop();
    };
  }, []);

  useEffect(() => {
    if (userId) {
      void start(userId);
    } else if (store.get().userId) {
      stop();
    }
  }, [userId]);

  const read = useCallback(async (ids: string[]) => {
    const now = new Date().toISOString();
    set({ items: store.get().items.map((n) => (ids.includes(n.id) && !n.read_at ? { ...n, read_at: now } : n)) });
    try { await markRead(ids); } catch { await refresh(); }
  }, []);
  const readAll = useCallback(async () => {
    const now = new Date().toISOString();
    set({ items: store.get().items.map((n) => (n.read_at ? n : { ...n, read_at: now })) });
    try { await markAllRead(); } catch { await refresh(); }
  }, []);
  const remove = useCallback(async (id: string) => {
    set({ items: store.get().items.filter((n) => n.id !== id) });
    try { await removeNotification(id); } catch { await refresh(); }
  }, []);
  const removeAll = useCallback(async () => {
    set({ items: [] });
    try { await clearAll(); } catch { await refresh(); }
  }, []);

  const dismissFresh = useCallback(() => set({ fresh: null }), []);

  return {
    fresh: snapshot.fresh,
    dismissFresh,
    signedIn: Boolean(userId),
    userId,
    items: snapshot.items,
    unread: snapshot.items.filter((n) => !n.read_at).length,
    loading: snapshot.loading,
    failed: snapshot.failed,
    read, readAll, remove, removeAll, reload: refresh,
  };
}
