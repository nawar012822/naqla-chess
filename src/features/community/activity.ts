/**
 * Friends activity (spec 5.11, متابعة نشاط الأصدقاء).
 *
 * The database decides who counts as a friend, whose profile is private, and which pairs are
 * blocked; this module only asks for a page of rows and names their fields.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type ActivityKind = "game" | "tournament" | "achievement";

export type ActivityRow = {
  kind: ActivityKind;
  actor_id: string;
  actor_name: string;
  at: string;
  game_id: string | null;
  result: string | null;
  opponent_name: string | null;
  time_category: string | null;
  rated: boolean | null;
  tournament_id: string | null;
  tournament_name: string | null;
  place: number | null;
  achievement: string | null;
};

export async function loadFriendsActivity(limit = 12, before?: string | null): Promise<ActivityRow[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc("friends_activity", { p_limit: limit, p_before: before ?? null });
  if (error) throw error;
  return (data ?? []) as ActivityRow[];
}
