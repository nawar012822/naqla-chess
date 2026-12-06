/**
 * Social graph: friend requests, friends, blocks, friend challenges, public profiles and the
 * leaderboards (spec 5.6 friend invites, 5.7 ranking, 5.11 community, 5.14 public profile).
 *
 * The database enforces the rules (consent, blocks, friends-only challenges); this module only
 * asks. The pure helpers at the top are tested without a browser.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseClient } from "../../lib/supabase.ts";
import type { MessageKey } from "../../i18n/translate.ts";

export type RatingCategory = "bullet" | "blitz" | "rapid" | "classical";
export type ChallengeCategory = RatingCategory | "custom";
export type ColorChoice = "white" | "black" | "random";
export type Visibility = "public" | "friends" | "private";
export type ChallengePolicy = "anyone" | "friends" | "nobody";
/** Who may start a direct message with me. The database enforces it through dm_can_talk, per direction. */
export type MessagePolicy = "anyone" | "friends" | "nobody";
export type ChallengeStatus = "pending" | "accepted" | "declined" | "canceled" | "expired";
export type RequestStatus = "pending" | "accepted" | "declined" | "canceled";

/** Time controls a player can offer a friend. Every value is inside the online-play table's range. */
export const TIME_PRESETS: { category: RatingCategory; initialMs: number; incrementMs: number }[] = [
  { category: "bullet", initialMs: 60_000, incrementMs: 0 },
  { category: "bullet", initialMs: 120_000, incrementMs: 1_000 },
  { category: "blitz", initialMs: 180_000, incrementMs: 0 },
  { category: "blitz", initialMs: 300_000, incrementMs: 0 },
  { category: "blitz", initialMs: 300_000, incrementMs: 2_000 },
  { category: "rapid", initialMs: 600_000, incrementMs: 0 },
  { category: "rapid", initialMs: 900_000, incrementMs: 10_000 },
  { category: "classical", initialMs: 1_800_000, incrementMs: 0 },
];

/** "5+2" or "3" - the short clock label every chess site uses. */
export function timeControlLabel(initialMs: number, incrementMs: number): string {
  const minutes = Math.round(initialMs / 60_000);
  const seconds = Math.round(incrementMs / 1_000);
  return seconds > 0 ? `${minutes}+${seconds}` : `${minutes}`;
}

/** Keep a clock label such as 5+2 reading left to right inside Arabic text. */
export function isolateLtr(text: string): string {
  return `\u2068${text}\u2069`;
}

/** The pair key the friendships table stores: smaller uuid first. */
export function pairFor(a: string, b: string): { user_a: string; user_b: string } {
  return a < b ? { user_a: a, user_b: b } : { user_a: b, user_b: a };
}

export function friendRequestRow(fromId: string, toId: string, message?: string) {
  return { from_id: fromId, to_id: toId, message: message?.trim() ? message.trim() : null };
}

export type ChallengeInput = {
  challengerId: string;
  opponentId: string;
  category: ChallengeCategory;
  initialMs: number;
  incrementMs: number;
  rated: boolean;
  colorChoice: ColorChoice;
  message?: string;
};

export function challengeRowFor(input: ChallengeInput) {
  return {
    challenger_id: input.challengerId,
    opponent_id: input.opponentId,
    time_category: input.category,
    initial_ms: Math.round(input.initialMs),
    increment_ms: Math.round(input.incrementMs),
    rated: input.rated,
    color_choice: input.colorChoice,
    message: input.message?.trim() ? input.message.trim() : null,
  };
}

export function privacyRow(userId: string, settings: Partial<PrivacySettings>) {
  return {
    user_id: userId,
    allow_challenges: settings.allowChallenges ?? "friends",
    allow_messages: settings.allowMessages ?? "friends",
  };
}

/** A pending challenge whose window has passed is shown as expired, not as still waiting. */
export function challengeIsExpired(challenge: { status: ChallengeStatus; expires_at: string }, now: number = Date.now()): boolean {
  return challenge.status === "pending" && new Date(challenge.expires_at).getTime() <= now;
}

export function challengeShownStatus(
  challenge: { status: ChallengeStatus; expires_at: string },
  now: number = Date.now(),
): ChallengeStatus {
  return challengeIsExpired(challenge, now) ? "expired" : challenge.status;
}

export function sortLeaderboard<T extends { rating: number | string; games: number | string; display_name?: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const byRating = Number(b.rating) - Number(a.rating);
    if (byRating !== 0) return byRating;
    const byGames = Number(b.games) - Number(a.games);
    if (byGames !== 0) return byGames;
    return String(a.display_name ?? "").localeCompare(String(b.display_name ?? ""));
  });
}

export type RatingBand = "all" | "u1200" | "m1200" | "p1600";

/** Standings filter by player level (spec 5.7): a rating band, applied to loaded rows. */
export function filterByBand<T>(rows: T[], band: RatingBand): T[] {
  if (band === "all") return rows;
  return rows.filter((row) => {
    const value = Number((row as { rating?: number | string }).rating);
    if (!Number.isFinite(value)) return true;
    if (band === "u1200") return value < 1200;
    if (band === "m1200") return value >= 1200 && value < 1600;
    return value >= 1600;
  });
}

export function sortProgress<T extends { delta: number | string; games: number | string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const byDelta = Number(b.delta) - Number(a.delta);
    if (byDelta !== 0) return byDelta;
    return Number(b.games) - Number(a.games);
  });
}

/** Ratings arrive as numeric strings from PostgreSQL; keep one decimal and drop a trailing .0 */
export function formatRating(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "—";
  return Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(1);
}

export function formatDelta(value: number | string | null | undefined): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return "—";
  const rounded = Math.round(numeric);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

/** Database and trigger messages, in the words a player can act on. */
export function socialMessageKey(message: string): MessageKey {
  const text = message.toLowerCase();
  if (text.includes("blocked")) return "social.errBlocked";
  if (text.includes("friends only")) return "social.errFriendsOnly";
  if (text.includes("does not take challenges")) return "social.errNoChallenges";
  if (text.includes("already friends")) return "social.errAlreadyFriends";
  if (text.includes("already asked you")) return "social.errTheyAsked";
  if (text.includes("too many pending")) return "social.errTooManyRequests";
  if (text.includes("daily request limit")) return "social.errDailyLimit";
  if (text.includes("too many challenges")) return "social.errTooManyChallenges";
  if (text.includes("suspended")) return "social.errSuspended";
  if (text.includes("not your challenge")) return "social.errNotYours";
  if (text.includes("not accepted yet")) return "social.errNotAccepted";
  if (text.includes("game not found")) return "social.errGameMissing";
  if (text.includes("duplicate key") || text.includes("already exists")) return "social.errDuplicate";
  return "social.errGeneric";
}

// ---------------------------------------------------------------------------
// shapes
// ---------------------------------------------------------------------------
/** One shape for every player the social flow shows. Privacy lives in the accounts batch (profiles.privacy). */
export type PublicProfile = {
  id: string;
  display_name: string | null;
  handle: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string;
  is_public: boolean;
  allow_challenges: ChallengePolicy;
  friend_count: number;
};

export const PROFILE_COLUMNS = "id, display_name, handle, bio, avatar_url, created_at, is_public, allow_challenges, friend_count";

export type FriendRow = { user_a: string; user_b: string; created_at: string };
export type RequestRow = {
  id: string;
  from_id: string;
  to_id: string;
  message: string | null;
  status: RequestStatus;
  created_at: string;
};
export type ChallengeRow = {
  id: string;
  challenger_id: string;
  opponent_id: string;
  time_category: ChallengeCategory;
  initial_ms: number;
  increment_ms: number;
  rated: boolean;
  color_choice: ColorChoice;
  message: string | null;
  status: ChallengeStatus;
  game_id: string | null;
  created_at: string;
  expires_at: string;
};
/** Only the social setting is ours; profile visibility and the public page belong to the accounts batch. */
export type PrivacySettings = {
  allowChallenges: ChallengePolicy;
  /** Directional: it limits who may message me, never who I may message. */
  allowMessages: MessagePolicy;
};
export type LeaderboardRow = {
  user_id: string;
  display_name: string | null;
  category: RatingCategory;
  rating: number | string;
  games: number | string;
  updated_at?: string;
};
export type ProgressRow = {
  user_id: string;
  display_name: string | null;
  category: RatingCategory;
  delta: number | string;
  games: number | string;
  last_game_at?: string;
};
export type PlayerRating = { category: RatingCategory; rating: number | string; games: number };

async function requireClient(): Promise<SupabaseClient> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  return client;
}

async function currentUserId(client: SupabaseClient): Promise<string> {
  const { data } = await client.auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error("not-signed-in");
  return id;
}

/** Profiles for a set of ids, from the public view (never from the private table). */
export async function loadProfiles(ids: string[]): Promise<Record<string, PublicProfile>> {
  if (ids.length === 0) return {};
  const client = await requireClient();
  const { data, error } = await client
    .from("public_profiles")
    .select(PROFILE_COLUMNS)
    .in("id", ids);
  if (error) throw error;
  const map: Record<string, PublicProfile> = {};
  for (const row of (data ?? []) as PublicProfile[]) map[row.id] = row;
  return map;
}

export async function loadProfile(id: string): Promise<PublicProfile | null> {
  const client = await requireClient();
  const { data, error } = await client
    .from("public_profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as PublicProfile | null) ?? null;
}

/** What the owner lets visitors see. The database decides: a private profile returns null. */
export type OwnerPublicProfile = {
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  joined_at: string | null;
  stats: { games: number; reviews: number } | null;
  learning: { lessons: number; quiz_passed: boolean } | null;
  achievements: { code: string; earned_at: string }[] | null;
};

export async function loadOwnerPublicProfile(handle: string): Promise<OwnerPublicProfile | null> {
  const client = await requireClient();
  const { data, error } = await client.rpc("public_profile", { handle_input: handle });
  if (error) throw error;
  return (data as OwnerPublicProfile | null) ?? null;
}

/** The handle is all the social page takes from the directory; the rest comes from public_profile. */
export async function loadHandleForPlayer(id: string): Promise<string | null> {
  const client = await requireClient();
  const { data, error } = await client.from("public_profiles").select("handle").eq("id", id).maybeSingle();
  if (error) throw error;
  return ((data as { handle: string | null } | null)?.handle ?? null) || null;
}

export async function searchPlayers(query: string, limit = 20): Promise<PublicProfile[]> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const clean = query.trim().replace(/[%,()]/g, " ").trim();
  let builder = client
    .from("public_profiles")
    .select(PROFILE_COLUMNS)
    .neq("id", me)
    .order("display_name", { ascending: true })
    .limit(limit);
  if (clean) builder = builder.ilike("display_name", `%${clean}%`);
  const { data, error } = await builder;
  if (error) throw error;
  return (data ?? []) as PublicProfile[];
}

export async function loadFriendRows(): Promise<FriendRow[]> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { data, error } = await client
    .from("friendships")
    .select("user_a, user_b, created_at")
    .or(`user_a.eq.${me},user_b.eq.${me}`);
  if (error) throw error;
  return (data ?? []) as FriendRow[];
}

export function otherSide(row: { user_a: string; user_b: string }, me: string): string {
  return row.user_a === me ? row.user_b : row.user_a;
}

export async function loadRequests(): Promise<RequestRow[]> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { data, error } = await client
    .from("friend_requests")
    .select("id, from_id, to_id, message, status, created_at")
    .eq("status", "pending")
    .or(`from_id.eq.${me},to_id.eq.${me}`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as RequestRow[];
}

export async function sendFriendRequest(toId: string, message?: string): Promise<void> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { error } = await client.from("friend_requests").insert(friendRequestRow(me, toId, message));
  if (error) throw error;
}

export async function respondToRequest(requestId: string, accept: boolean): Promise<void> {
  const client = await requireClient();
  const { error } = await client
    .from("friend_requests")
    .update({ status: accept ? "accepted" : "declined" })
    .eq("id", requestId);
  if (error) throw error;
}

export async function cancelRequest(requestId: string): Promise<void> {
  const client = await requireClient();
  const { error } = await client.from("friend_requests").update({ status: "canceled" }).eq("id", requestId);
  if (error) throw error;
}

export async function removeFriend(otherId: string): Promise<void> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const pair = pairFor(me, otherId);
  const { error } = await client.from("friendships").delete().eq("user_a", pair.user_a).eq("user_b", pair.user_b);
  if (error) throw error;
}

export async function loadBlockedIds(): Promise<string[]> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { data, error } = await client.from("user_blocks").select("blocked_id").eq("blocker_id", me);
  if (error) throw error;
  return ((data ?? []) as { blocked_id: string }[]).map((row) => row.blocked_id);
}

export async function blockPlayer(otherId: string): Promise<void> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { error } = await client.from("user_blocks").insert({ blocker_id: me, blocked_id: otherId });
  if (error) throw error;
}

export async function unblockPlayer(otherId: string): Promise<void> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { error } = await client.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", otherId);
  if (error) throw error;
}

export async function loadChallenges(): Promise<ChallengeRow[]> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { data, error } = await client
    .from("game_challenges")
    .select("id, challenger_id, opponent_id, time_category, initial_ms, increment_ms, rated, color_choice, message, status, game_id, created_at, expires_at")
    .or(`challenger_id.eq.${me},opponent_id.eq.${me}`)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as ChallengeRow[];
}

export async function createChallenge(input: ChallengeInput): Promise<ChallengeRow> {
  const client = await requireClient();
  const { data, error } = await client
    .from("game_challenges")
    .insert(challengeRowFor(input))
    .select("id, challenger_id, opponent_id, time_category, initial_ms, increment_ms, rated, color_choice, message, status, game_id, created_at, expires_at")
    .single();
  if (error) throw error;
  return data as ChallengeRow;
}

export async function respondToChallenge(challengeId: string, accept: boolean): Promise<void> {
  const client = await requireClient();
  const { error } = await client
    .from("game_challenges")
    .update({ status: accept ? "accepted" : "declined" })
    .eq("id", challengeId);
  if (error) throw error;
}

export async function cancelChallenge(challengeId: string): Promise<void> {
  const client = await requireClient();
  const { error } = await client.from("game_challenges").update({ status: "canceled" }).eq("id", challengeId);
  if (error) throw error;
}

/**
 * Accepting a challenge creates the game in the online-play layer (their accept_challenge RPC),
 * which also marks the challenge accepted and stores the game id. Returns the game id to route to.
 */
export async function acceptChallengeAndCreateGame(challengeId: string): Promise<string | null> {
  const client = await requireClient();
  const { data, error } = await client.rpc("accept_challenge", { p_challenge_id: challengeId });
  if (error) throw error;
  return typeof data === "string" ? data : null;
}

export async function loadPrivacy(): Promise<PrivacySettings> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { data, error } = await client
    .from("profile_privacy")
    .select("allow_challenges, allow_messages")
    .eq("user_id", me)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { allowChallenges: "friends", allowMessages: "friends" };
  const row = data as { allow_challenges: ChallengePolicy | null; allow_messages: MessagePolicy | null };
  return { allowChallenges: row.allow_challenges ?? "friends", allowMessages: row.allow_messages ?? "friends" };
}

export async function savePrivacy(settings: PrivacySettings): Promise<void> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const { error } = await client.from("profile_privacy").upsert(privacyRow(me, settings), { onConflict: "user_id" });
  if (error) throw error;
}

/** One player on the board and nothing else: say so in words rather than leaving a lone row unexplained. */
export function showsSinglePlayerNote(rowCount: number, visibleCount: number): boolean {
  return rowCount === 1 && visibleCount === 1;
}

export type LeaderboardPeriod = "now" | "week" | "month";

export async function loadLeaderboard(options: {
  category: RatingCategory;
  period: LeaderboardPeriod;
  friendIds?: string[];
  limit?: number;
}): Promise<{ rows: LeaderboardRow[] | ProgressRow[]; kind: "rating" | "progress" }> {
  const client = await requireClient();
  const limit = options.limit ?? 50;
  if (options.period === "now") {
    let builder = client
      .from("leaderboard")
      .select("user_id, display_name, category, rating, games, updated_at")
      .eq("category", options.category)
      .order("rating", { ascending: false })
      .limit(limit);
    if (options.friendIds) builder = builder.in("user_id", options.friendIds);
    const { data, error } = await builder;
    if (error) throw error;
    return { rows: sortLeaderboard((data ?? []) as LeaderboardRow[]), kind: "rating" };
  }
  const view = options.period === "week" ? "rating_progress_weekly" : "rating_progress_monthly";
  let builder = client
    .from(view)
    .select("user_id, display_name, category, delta, games, last_game_at")
    .eq("category", options.category)
    .order("delta", { ascending: false })
    .limit(limit);
  if (options.friendIds) builder = builder.in("user_id", options.friendIds);
  const { data, error } = await builder;
  if (error) throw error;
  return { rows: sortProgress((data ?? []) as ProgressRow[]), kind: "progress" };
}

export async function loadPlayerRatings(userId: string): Promise<PlayerRating[]> {
  const client = await requireClient();
  const { data, error } = await client
    .from("user_ratings")
    .select("category, rating, games")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? []) as PlayerRating[];
}

export type FriendState = {
  friends: boolean;
  incomingRequestId: string | null;
  outgoingRequestId: string | null;
  blocked: boolean;
};

export async function loadFriendState(targetId: string): Promise<FriendState> {
  const client = await requireClient();
  const me = await currentUserId(client);
  const [friends, requests, blocked] = await Promise.all([loadFriendRows(), loadRequests(), loadBlockedIds()]);
  const pair = pairFor(me, targetId);
  return {
    friends: friends.some((row) => row.user_a === pair.user_a && row.user_b === pair.user_b),
    incomingRequestId: requests.find((row) => row.from_id === targetId && row.to_id === me)?.id ?? null,
    outgoingRequestId: requests.find((row) => row.from_id === me && row.to_id === targetId)?.id ?? null,
    blocked: blocked.includes(targetId),
  };
}

export async function reportMessage(messageId: string, label: string, reason: string, details: string): Promise<void> {
  const client = await requireClient();
  const { error } = await client.rpc("submit_report", {
    p_target_kind: "message",
    p_target_id: messageId,
    p_target_label: label.slice(0, 200),
    p_reason: reason,
    p_details: details,
  });
  if (error) throw error;
}

export async function reportPlayer(targetId: string, label: string, reason: string, details: string): Promise<void> {
  const client = await requireClient();
  const { error } = await client.rpc("submit_report", {
    p_target_kind: "profile",
    p_target_id: targetId,
    p_target_label: label.slice(0, 200),
    p_reason: reason,
    p_details: details,
  });
  if (error) throw error;
}
