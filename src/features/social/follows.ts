/**
 * Following a player without friending them (spec 5.10).
 *
 * The database owns the rules: nobody can follow a blocked pair, and only counts are exposed.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type FollowState = { following: boolean; followers: number; followingCount: number };

export type FeedPost = {
  id: string;
  author_id: string;
  author_name: string;
  body: string;
  visibility: string;
  game_id: string | null;
  created_at: string;
  reactions: number;
  comments: number;
  my_reaction: boolean;
};

export async function loadFollowState(otherId: string): Promise<FollowState> {
  const client = await supabaseClient();
  if (!client) return { following: false, followers: 0, followingCount: 0 };
  const { data, error } = await client.rpc("follow_state", { p_other: otherId });
  if (error) throw error;
  const row = (data ?? [])[0] as { following: boolean; followers: number; following_count: number } | undefined;
  return {
    following: Boolean(row?.following),
    followers: Number(row?.followers ?? 0),
    followingCount: Number(row?.following_count ?? 0),
  };
}

export async function followPlayer(otherId: string): Promise<void> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  const { error } = await client.rpc("follow_player", { p_other: otherId });
  if (error) throw error;
}

export async function unfollowPlayer(otherId: string): Promise<void> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  const { error } = await client.rpc("unfollow_player", { p_other: otherId });
  if (error) throw error;
}

export async function loadFollowingFeed(limit = 20, before?: string | null): Promise<FeedPost[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc("following_feed", { p_limit: limit, p_before: before ?? null });
  if (error) throw error;
  return (data ?? []) as FeedPost[];
}
