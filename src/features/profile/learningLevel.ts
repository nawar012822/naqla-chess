/**
 * The player's learning level as the Academy track records it (spec 5.14: مستوى التعلم).
 *
 * public.profile_learning_level(user_id, lessons_done, learning_level) counts levels COMPLETED, so a
 * brand-new player is 0 there. The interface shows the level the player is ON, which is that number
 * plus one, capped at the last level: completed 0 reads "المستوى 1", completed 5 stays at the top.
 * No row means the view has nothing for this player; callers keep whatever they showed before.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type LearningLevelRow = { completed: number; lessons: number };

export async function loadLearningLevel(userId: string): Promise<LearningLevelRow | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from("profile_learning_level")
    .select("learning_level, lessons_done")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as { learning_level: number | null; lessons_done: number | null };
  return { completed: Number(row.learning_level ?? 0), lessons: Number(row.lessons_done ?? 0) };
}

/** Completed levels (0..n) to the level shown in the interface (1..maxLevel). */
export function shownLevel(completed: number, maxLevel: number): number {
  return Math.min(completed + 1, maxLevel);
}

/**
 * The same level for a visitor looking at a shared profile link. The database decides whether the
 * owner published it: a private profile, or one that hid its learning, returns no row, and the
 * caller then shows no level at all rather than inventing one.
 */
export async function loadPublicLearningLevel(handle: string): Promise<LearningLevelRow | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc("public_profile_learning_level", { handle_input: handle });
  if (error || !data) return null;
  const row = data as { learning_level?: number | null; lessons_done?: number | null };
  return { completed: Number(row.learning_level ?? 0), lessons: Number(row.lessons_done ?? 0) };
}
