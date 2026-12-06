/**
 * Community feed (commissioning document 5.11): posts, comments, reactions, reporting.
 *
 * The rules live in the database (`community_feed`, `create_post`, `create_comment`, `like_post`,
 * `delete_post`, `delete_comment`, `submit_report`): visibility, friends-only, blocks, rate limits
 * and who may delete what. This module calls them and turns their errors into a code the page
 * translates.
 */
import { supabaseClient } from "../../lib/supabase.ts";
import { gameLabel } from "./game-label.ts";
import { topicOf, type Topic } from "./topics.ts";

export type PostVisibility = "public" | "friends" | "private";
export type FeedScope = "all" | "friends" | "mine";

export type Post = {
  id: string;
  author_id: string;
  author_name: string;
  author_handle: string | null;
  body: string;
  visibility: PostVisibility;
  game_id: string | null;
  created_at: string;
  reactions: number;
  comments: number;
  my_reaction: boolean;
  mine: boolean;
  can_manage: boolean;
  hidden: boolean;
  image_path: string | null;
  sticker: string | null;
  game_label: string | null;
  game_result: string | null;
  topic: Topic;
};

export type Comment = {
  id: string;
  author_id: string;
  author_name: string;
  body: string;
  created_at: string;
  mine: boolean;
  can_manage: boolean;
  image_path: string | null;
  sticker: string | null;
};

export type CommunityErrorCode =
  | "notSignedIn"
  | "suspended"
  | "tooMany"
  | "tooShort"
  | "tooLong"
  | "notVisible"
  | "forbidden"
  | "ownGameOnly"
  | "failed";

export function communityErrorCode(message: string): CommunityErrorCode {
  const text = message.toLowerCase();
  if (text.includes("sign in")) return "notSignedIn";
  if (text.includes("suspended")) return "suspended";
  if (text.includes("too many")) return "tooMany";
  if (text.includes("too short") || text.includes("empty")) return "tooShort";
  if (text.includes("too long")) return "tooLong";
  if (text.includes("not available to you")) return "notVisible";
  if (text.includes("only the author") || text.includes("permission denied")) return "forbidden";
  if (text.includes("your own game")) return "ownGameOnly";
  return "failed";
}

type Failure = { ok: false; code: CommunityErrorCode };
type RpcError = { message?: string } | null;
const fail = (error: RpcError): Failure => ({ ok: false, code: communityErrorCode(String(error?.message ?? "")) });

export async function loadFeed(scope: FeedScope, topic: Topic | null = null, before?: string | null): Promise<{ ok: true; posts: Post[]; topics: boolean } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  let { data, error } = await client.rpc("community_feed", { p_scope: scope, p_limit: 20, p_before: before ?? null, p_topic: topic });
  // A deploy can land the page before the topics migration. The feed then still works: it is
  // re-read without the topic argument, and the caller hides the chips instead of showing zeros.
  let topics = true;
  if (error && /p_topic|does not exist|schema cache/i.test(String(error.message ?? ""))) {
    topics = false;
    const retry = await client.rpc("community_feed", { p_scope: scope, p_limit: 20, p_before: before ?? null });
    data = retry.data;
    error = retry.error;
  }
  if (error) return fail(error);
  return { ok: true, topics, posts: ((data ?? []) as Post[]).map((post) => ({ ...post, reactions: Number(post.reactions ?? 0), comments: Number(post.comments ?? 0), topic: topicOf(post.topic) })) };
}

export type MyGame = { id: string; label: string; result: string | null; created_at: string };

/** One chip's number: how many discussions this viewer would see if they picked that topic. */
export type TopicCount = { topic: Topic; count: number };

/** The counts behind the chip row, straight from the database, refreshed after every post change. */
export async function loadTopics(): Promise<{ ok: true; topics: TopicCount[] } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("community_topics");
  if (error) return fail(error);
  const rows = (data ?? []) as { topic?: string; count?: number }[];
  return { ok: true, topics: rows.map((row) => ({ topic: topicOf(row.topic), count: Number(row.count ?? 0) })) };
}

/** The author's own finished games, newest first, for the "share a game" picker. */
export async function loadMyGames(): Promise<{ ok: true; games: MyGame[] } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data: auth } = await client.auth.getUser();
  const me = auth.user?.id;
  if (!me) return { ok: true, games: [] };
  const { data, error } = await client
    .from("games")
    .select("id, white_name, black_name, result, created_at")
    .eq("owner_id", me)
    .order("created_at", { ascending: false })
    .limit(12);
  if (error) return { ok: true, games: [] };
  return {
    ok: true,
    games: ((data ?? []) as { id: string; white_name: string | null; black_name: string | null; result: string | null; created_at: string }[]).map((game) => ({
      id: game.id,
      label: gameLabel(game.white_name, game.black_name),
      result: game.result,
      created_at: game.created_at,
    })),
  };
}

export async function createPost(
  body: string,
  visibility: PostVisibility | null,
  imagePath: string | null = null,
  sticker: string | null = null,
  gameId: string | null = null,
  topic: Topic = "general",
): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("create_post", {
    p_body: body,
    p_visibility: visibility,
    p_game_id: gameId,
    p_image_path: imagePath,
    p_sticker: sticker,
    p_topic: topic,
  });
  return error ? fail(error) : { ok: true };
}

export async function deletePost(id: string): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("delete_post", { p_post_id: id, p_reason: null });
  return error ? fail(error) : { ok: true };
}

export async function setReaction(postId: string, liked: boolean): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc(liked ? "unlike_post" : "like_post", { p_post_id: postId });
  return error ? fail(error) : { ok: true };
}

export async function loadComments(postId: string): Promise<{ ok: true; comments: Comment[] } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("post_comments_list", { p_post_id: postId });
  if (error) return fail(error);
  return { ok: true, comments: (data ?? []) as Comment[] };
}

export async function addComment(
  postId: string,
  body: string,
  imagePath: string | null = null,
  sticker: string | null = null,
): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("create_comment", { p_post_id: postId, p_body: body, p_image_path: imagePath, p_sticker: sticker });
  return error ? fail(error) : { ok: true };
}

export async function deleteComment(id: string): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("delete_comment", { p_comment_id: id, p_reason: null });
  return error ? fail(error) : { ok: true };
}

export type ReportReason = "abuse" | "cheating" | "spam" | "privacy" | "content" | "other";

export async function reportPost(post: Post, reason: ReportReason, details: string): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("submit_report", {
    p_target_kind: "post",
    p_target_id: post.id,
    p_target_label: post.body.slice(0, 80),
    p_reason: reason,
    p_details: details,
  });
  return error ? fail(error) : { ok: true };
}

/** Who may see what, in words the page shows under the composer. */
export function visibilityHintKey(visibility: PostVisibility) {
  return visibility === "public" ? "community.visPublicHint" : visibility === "friends" ? "community.visFriendsHint" : "community.visPrivateHint";
}
