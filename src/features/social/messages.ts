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
