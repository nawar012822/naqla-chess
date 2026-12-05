import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "../auth/useAuth.ts";
import { supabaseClient } from "../../lib/supabase.ts";
import { clearAll, listNotifications, markAllRead, markRead, removeNotification } from "./api.ts";
import type { AppNotification } from "./types.ts";

type Store = { items: AppNotification[]; loading: boolean; failed: boolean; userId: string | null };

let state: Store = { items: [], loading: false, failed: false, userId: null };
const listeners = new Set<() => void>();
let users = 0;
let teardown: (() => void) | null = null;

function set(next: Partial<Store>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

async function refresh() {
  try {
    const items = await listNotifications(50);
    set({ items, loading: false, failed: false });
  } catch {
    set({ loading: false, failed: true });
  }
}

async function start(userId: string) {
  set({ userId, loading: true, failed: false, items: [] });
  await refresh();
  const client = await supabaseClient();
  if (!client || state.userId !== userId) return;
  const channel = client
    .channel(`notifications-${userId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => { void refresh(); })
    .subscribe();
  const timer = window.setInterval(() => { void refresh(); }, 60_000);
  const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
  document.addEventListener("visibilitychange", onVisible);
  teardown = () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    void client.removeChannel(channel);
  };
}

function stop() {
  teardown?.();
  teardown = null;
  set({ items: [], loading: false, failed: false, userId: null });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useNotifications() {
  const auth = useAuth();
  const snapshot = useSyncExternalStore(subscribe, () => state);
  const userId = auth.status === "signedIn" ? auth.userId : null;

  useEffect(() => {
    users += 1;
    return () => {
      users -= 1;
      if (users === 0) stop();
    };
  }, []);

  useEffect(() => {
    if (userId && state.userId !== userId) {
      teardown?.();
      teardown = null;
      void start(userId);
    } else if (!userId && state.userId) {
      stop();
    }
  }, [userId]);

  const read = useCallback(async (ids: string[]) => {
    const now = new Date().toISOString();
    set({ items: state.items.map((n) => (ids.includes(n.id) && !n.read_at ? { ...n, read_at: now } : n)) });
    try { await markRead(ids); } catch { await refresh(); }
  }, []);
  const readAll = useCallback(async () => {
    const now = new Date().toISOString();
    set({ items: state.items.map((n) => (n.read_at ? n : { ...n, read_at: now })) });
    try { await markAllRead(); } catch { await refresh(); }
  }, []);
  const remove = useCallback(async (id: string) => {
    set({ items: state.items.filter((n) => n.id !== id) });
    try { await removeNotification(id); } catch { await refresh(); }
  }, []);
  const removeAll = useCallback(async () => {
    set({ items: [] });
    try { await clearAll(); } catch { await refresh(); }
  }, []);

  return {
    signedIn: Boolean(userId),
    userId,
    items: snapshot.items,
    unread: snapshot.items.filter((n) => !n.read_at).length,
    loading: snapshot.loading,
    failed: snapshot.failed,
    read, readAll, remove, removeAll, reload: refresh,
  };
}
