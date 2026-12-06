import { supabaseClient } from "../../lib/supabase.ts";

/**
 * The account's sound choice (spec 5.7). Kept in `user_settings` so it follows the person to any
 * device, with the device's own copy in `experience` as the thing every page reads at play time.
 */
export async function loadSoundPreference(userId: string): Promise<boolean | null> {
  try {
    const client = await supabaseClient();
    if (!client) return null;
    const { data, error } = await client.from("user_settings").select("sounds").eq("user_id", userId).maybeSingle();
    if (error) return null;
    return data ? Boolean((data as { sounds: boolean }).sounds) : null;
  } catch {
    return null;
  }
}

export async function saveSoundPreference(userId: string, sounds: boolean): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client
    .from("user_settings")
    .upsert({ user_id: userId, sounds, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw error;
}
