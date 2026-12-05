import { currentUserId, refreshAchievementsSoon, supabaseClient } from "../../lib/supabase.ts";

const KEY = "naqla-academy-v1";

export function readCompleted(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function writeCompleted(ids: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Progress stays in memory when storage is blocked.
  }
}

/** Signed in, the finished lessons also live in the account so they follow the person. */
export async function saveCompletedToAccount(ids: string[]): Promise<void> {
  try {
    const client = await supabaseClient();
    if (!client) return;
    const userId = await currentUserId();
    if (!userId) return;
    await client.from("profiles").update({ academy_progress: ids }).eq("id", userId);
    refreshAchievementsSoon();
  } catch {
    // A failed sync never blocks finishing a lesson on this device.
  }
}

export async function loadCompletedFromAccount(): Promise<string[] | null> {
  try {
    const client = await supabaseClient();
    if (!client) return null;
    const userId = await currentUserId();
    if (!userId) return null;
    const { data, error } = await client.from("profiles").select("academy_progress").eq("id", userId).maybeSingle();
    if (error || !data) return null;
    const value = (data as { academy_progress?: unknown }).academy_progress;
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : null;
  } catch {
    return null;
  }
}
