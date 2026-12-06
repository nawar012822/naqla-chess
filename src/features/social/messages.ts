/**
 * Direct messages between friends (spec 5.6 social graph, extended by the owner's request).
 *
 * Every rule lives in the database: only the two participants can read a thread, only friends can
 * open one, and a block in either direction stops both sides. This module only asks.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type DmThread = {
  thread_id: string;
  other_id: string;
  other_name: string | null;
  other_handle: string | null;
  last_body: string | null;
  last_at: string;
  unread: number;
};

export type DmMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

async function client() {
  const value = await supabaseClient();
  if (!value) throw new Error("accounts-not-configured");
  return value;
}

export async function currentUserId(): Promise<string> {
  const value = await client();
  const { data, error } = await value.auth.getUser();
  if (error) throw error;
  const id = data.user?.id;
  if (!id) throw new Error("sign in required");
  return id;
}

export async function loadThreads(): Promise<DmThread[]> {
  const value = await client();
  const { data, error } = await value.rpc("dm_threads_list");
  if (error) throw error;
  return (data ?? []) as DmThread[];
}

export async function openThread(otherId: string): Promise<string> {
  const value = await client();
  const { data, error } = await value.rpc("dm_open_thread", { p_other: otherId });
  if (error) throw error;
  return data as string;
}

export async function loadMessages(threadId: string, limit = 60): Promise<DmMessage[]> {
  const value = await client();
  const { data, error } = await value.rpc("dm_messages_list", { p_thread: threadId, p_limit: limit });
  if (error) throw error;
  return ((data ?? []) as DmMessage[]).slice().reverse();
}

export async function sendMessage(threadId: string, body: string): Promise<void> {
  const value = await client();
  const { error } = await value.rpc("dm_send", { p_thread: threadId, p_body: body });
  if (error) throw error;
}

export async function markThreadRead(threadId: string): Promise<void> {
  const value = await client();
  const { error } = await value.rpc("dm_mark_read", { p_thread: threadId });
  if (error) throw error;
}

export async function hideMessage(messageId: string): Promise<void> {
  const value = await client();
  const { error } = await value.rpc("dm_hide", { p_message: messageId });
  if (error) throw error;
}

/** Total unread across every conversation, for the header badge. */
export async function unreadTotal(): Promise<number> {
  const threads = await loadThreads();
  return threads.reduce((sum, thread) => sum + Number(thread.unread || 0), 0);
}

/**
 * Live delivery. A chat that needs a reload to show the other side is not a chat, so the page keeps
 * a realtime subscription to the open thread and to the thread list. Every subscription gets its own
 * topic suffix: supabase-js caches channels by topic and refuses handlers on a subscribed one, so a
 * re-subscribe after a page change must not reuse the old topic.
 */
let liveTopic = 0;

type Row = Record<string, unknown>;

export function subscribeToThread(threadId: string, onMessage: (message: DmMessage) => void): () => void {
  let closed = false;
  let cleanup: (() => void) | null = null;
  const topic = `dm-thread-${threadId}-${++liveTopic}`;
  void (async () => {
    const value = await client();
    if (closed) return;
    const channel = value
      .channel(topic)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "dm_messages", filter: `thread_id=eq.${threadId}` },
        (payload: { new?: Row }) => {
          const row = payload?.new as unknown as DmMessage | undefined;
          if (row?.id && row.sender_id) onMessage(row);
        },
      )
      .subscribe();
    cleanup = () => { void value.removeChannel(channel); };
    if (closed) cleanup();
  })();
  return () => { closed = true; cleanup?.(); };
}

export function subscribeToThreads(onChange: () => void): () => void {
  let closed = false;
  let cleanup: (() => void) | null = null;
  const topic = `dm-threads-${++liveTopic}`;
  void (async () => {
    const value = await client();
    if (closed) return;
    const channel = value
      .channel(topic)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_threads" }, () => onChange())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dm_messages" }, () => onChange())
      .subscribe();
    cleanup = () => { void value.removeChannel(channel); };
    if (closed) cleanup();
  })();
  return () => { closed = true; cleanup?.(); };
}
