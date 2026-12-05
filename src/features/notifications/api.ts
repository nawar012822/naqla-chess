import { supabaseClient } from "../../lib/supabase.ts";
import { categoryOf, defaultPrefs, type AppNotification, type NotificationKind, type NotificationPrefs } from "./types.ts";

const COLUMNS = "id, kind, category, params, link, read_at, created_at";

export async function listNotifications(limit = 50): Promise<AppNotification[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const { data, error } = await client.from("notifications").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []) as AppNotification[];
}

export async function markRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids).is("read_at", null);
  if (error) throw error;
}

export async function markAllRead(): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (error) throw error;
}

export async function removeNotification(id: string): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client.from("notifications").delete().eq("id", id);
  if (error) throw error;
}

export async function clearAll(): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client.from("notifications").delete().not("id", "is", null);
  if (error) throw error;
}

export async function loadPrefs(): Promise<NotificationPrefs> {
  const client = await supabaseClient();
  if (!client) return defaultPrefs;
  const { data, error } = await client.from("notification_prefs").select("social, tournament, learning, system, muted, learning_reminder_hour").maybeSingle();
  if (error) throw error;
  return data ? (data as NotificationPrefs) : defaultPrefs;
}

export async function savePrefs(userId: string, prefs: NotificationPrefs): Promise<void> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  const { error } = await client.from("notification_prefs").upsert({ user_id: userId, ...prefs }, { onConflict: "user_id" });
  if (error) throw error;
}

/**
 * The one call other features use to notify someone (or the signed-in person themselves).
 *
 *   await emitNotification(friendId, "friend_request", { name: myName }, "/community", `fr-${myId}`);
 *
 * `params` carries data only (name, tournament, lesson, reason); the wording lives in the i18n
 * catalog so it follows each reader's language. `dedupeKey` makes repeats harmless. The server
 * decides what is allowed (rate limits, staff-only kinds, the recipient's category switches), so a
 * refused or failed call never throws: it returns false.
 */
export async function emitNotification(
  target: string,
  kind: NotificationKind,
  params: Record<string, string | number | boolean | null> = {},
  link: string | null = null,
  dedupeKey: string | null = null,
): Promise<boolean> {
  if (!categoryOf[kind]) return false;
  try {
    const client = await supabaseClient();
    if (!client) return false;
    const { error } = await client.rpc("emit_notification", { target, k: kind, p: params, lnk: link, dedupe: dedupeKey });
    return !error;
  } catch {
    return false;
  }
}
