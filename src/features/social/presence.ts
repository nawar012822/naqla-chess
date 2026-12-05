/**
 * Friend presence (spec 5.6: "show a friend's online status when available").
 *
 * A signed-in player beats once a minute while the tab is visible. Reading is limited to accepted
 * friends by the database function, so nobody can list who else is online.
 */
import { supabaseClient } from "../../lib/supabase.ts";

const HEARTBEAT_MS = 60_000;
const ONLINE_WINDOW_MS = 150_000;

export async function touchPresence(): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client.rpc("presence_touch");
  if (error) throw error;
}

/** Starts the heartbeat and returns the stop function. */
export function startPresenceHeartbeat(): () => void {
  let stopped = false;
  const beat = () => {
    if (stopped || document.visibilityState === "hidden") return;
    void touchPresence().catch(() => {});
  };
  beat();
  const id = window.setInterval(beat, HEARTBEAT_MS);
  document.addEventListener("visibilitychange", beat);
  return () => {
    stopped = true;
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", beat);
  };
}

export async function loadFriendsPresence(): Promise<Record<string, string>> {
  const client = await supabaseClient();
  if (!client) return {};
  const { data, error } = await client.rpc("friends_presence");
  if (error) throw error;
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as { user_id: string; last_seen_at: string }[]) map[row.user_id] = row.last_seen_at;
  return map;
}

export function isOnline(lastSeen: string | undefined, now: number = Date.now()): boolean {
  if (!lastSeen) return false;
  const seen = new Date(lastSeen).getTime();
  return Number.isFinite(seen) && now - seen < ONLINE_WINDOW_MS;
}
