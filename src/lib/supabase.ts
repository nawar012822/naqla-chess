/**
 * Supabase accounts, saved games and coach reviews.
 *
 * The app works fully signed out and stays that way when the two build-time variables are missing:
 * nothing here runs, and the UI says accounts are not enabled instead of pretending.
 *
 * Configuration (Vercel project settings, and a local `.env.local` for development):
 *   VITE_SUPABASE_URL       https://<project-ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY  the publishable / anon key (safe in the browser, protected by RLS)
 *
 * The service role key and the database password are never used here and must never reach the browser.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { MoveCategory } from "./analysis.ts";

export type SupabaseConfig = { url: string; anonKey: string };

/** Read and validate the build-time configuration. Missing or malformed values mean "accounts off". */
export function readSupabaseConfig(env: Record<string, string | null | undefined>): SupabaseConfig | null {
  const url = (env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  if (!url || !anonKey) return null;
  if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) return null;
  return { url, anonKey };
}

let cachedClient: Promise<SupabaseClient | null> | null = null;

/** Lazily import the client so the signed-out build never downloads it. */
export function supabaseClient(env: Record<string, string | null | undefined> = import.meta.env as Record<string, string | null | undefined>): Promise<SupabaseClient | null> {
  const config = readSupabaseConfig(env);
  if (!config) return Promise.resolve(null);
  if (!cachedClient) {
    cachedClient = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(config.url, config.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      }),
    );
  }
  return cachedClient;
}

export function isConfigured(env: Record<string, string | null | undefined> = import.meta.env as Record<string, string | null | undefined>): boolean {
  return readSupabaseConfig(env) !== null;
}

export type ReviewSummary = {
  plies: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  truncated: boolean;
  /** Shallowest engine depth reached anywhere in the review. */
  depth?: number;
};

export type ReviewedMoveForSync = {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  bestMoveUci: string;
  lossCp: number;
  category: MoveCategory;
  /** Evaluation after the move, White perspective; null when the engine gave no score. */
  evalCp?: number | null;
  /** The engine's best score for the mover before the move, centipawns. */
  bestCp?: number | null;
};

export type GameForSync = {
  source: "local" | "chesscom" | "pgn" | "online";
  externalId?: string;
  pgn: string;
  whiteName?: string;
  blackName?: string;
  result?: "1-0" | "0-1" | "1/2-1/2" | "*";
  timeClass?: string;
  playedAt?: string;
};

export function gameRowFor(ownerId: string, game: GameForSync) {
  return {
    owner_id: ownerId,
    source: game.source,
    external_id: game.externalId ?? null,
    pgn: game.pgn,
    white_name: game.whiteName ?? null,
    black_name: game.blackName ?? null,
    result: game.result ?? null,
    time_class: game.timeClass ?? null,
    played_at: game.playedAt ?? null,
  };
}

export function reviewRowFor(ownerId: string, gameId: string, summary: ReviewSummary) {
  return {
    owner_id: ownerId,
    game_id: gameId,
    plies: summary.plies,
    blunders: summary.blunders,
    mistakes: summary.mistakes,
    inaccuracies: summary.inaccuracies,
    truncated: summary.truncated,
    depth: summary.depth ?? null,
  };
}

/**
 * Every move is stored with its evaluation: the flagged ones are what the list highlights, but the quiet
 * ones are what let a saved review draw its graph and count an accuracy figure with a real denominator.
 */
export function moveRowsFor(ownerId: string, reviewId: string, moves: ReviewedMoveForSync[]) {
  return moves
    .map((move) => ({
      owner_id: ownerId,
      review_id: reviewId,
      ply: move.ply,
      move_number: move.moveNumber,
      colour: move.color,
      san: move.san,
      best_uci: move.bestMoveUci || null,
      loss_cp: Math.max(0, Math.round(move.lossCp)),
      category: move.category,
      eval_cp: move.evalCp ?? null,
      best_cp: move.bestCp ?? null,
    }));
}

/** PostgREST says PGRST204 when a column in the payload does not exist in the table yet. */
function isMissingColumn(error: { code?: string; message?: string }): boolean {
  return error.code === "PGRST204" || /could not find the .* column/i.test(error.message ?? "");
}

async function requireClient(): Promise<SupabaseClient> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  return client;
}

export async function signUp(email: string, password: string, displayName?: string) {
  const client = await requireClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: displayName ? { data: { display_name: displayName } } : undefined,
  });
  if (error) throw error;
  return data;
}

export async function signIn(email: string, password: string) {
  const client = await requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/** Send the confirmation email again; used when the first one never arrived. */
export async function resendConfirmation(email: string) {
  const client = await requireClient();
  const { error } = await client.auth.resend({ type: "signup", email });
  if (error) throw error;
}

export async function signOut() {
  const client = await requireClient();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function currentUserId(): Promise<string | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  return data.user?.id ?? null;
}

/** Save a game and its review. The game is reused when the same external id was saved before. */
export async function saveReview(game: GameForSync, summary: ReviewSummary, moves: ReviewedMoveForSync[]) {
  const client = await requireClient();
  const { data: auth } = await client.auth.getUser();
  const ownerId = auth.user?.id;
  if (!ownerId) throw new Error("not-signed-in");

  const { data: savedGame, error: gameError } = await client
    .from("games")
    .upsert(gameRowFor(ownerId, game), { onConflict: "owner_id,source,external_id" })
    .select("id")
    .single();
  if (gameError) throw gameError;

  // One review per game: reviewing the same game again replaces the previous review.
  const reviewRow = reviewRowFor(ownerId, savedGame.id, summary);
  let { data: review, error: reviewError } = await client
    .from("reviews")
    .upsert(reviewRow, { onConflict: "game_id" })
    .select("id")
    .single();
  if (reviewError && isMissingColumn(reviewError)) {
    // The depth column arrives with the analysis migration; a client deployed before it must still save.
    const { depth: _unused, ...withoutDepth } = reviewRow;
    ({ data: review, error: reviewError } = await client
      .from("reviews")
      .upsert(withoutDepth, { onConflict: "game_id" })
      .select("id")
      .single());
  }
  if (reviewError) throw reviewError;
  if (!review) throw new Error("review-not-saved");

  const { error: clearError } = await client.from("review_moves").delete().eq("review_id", review.id);
  if (clearError) throw clearError;

  const rows = moveRowsFor(ownerId, review.id, moves);
  if (rows.length > 0) {
    const { error: moveError } = await client.from("review_moves").insert(rows);
    if (moveError && isMissingColumn(moveError)) {
      const { error: retryError } = await client
        .from("review_moves")
        .insert(rows.map(({ eval_cp: _evaluation, best_cp: _best, ...rest }) => rest));
      if (retryError) throw retryError;
    } else if (moveError) {
      throw moveError;
    }
  }
  return { gameId: savedGame.id as string, reviewId: review.id as string };
}

/**
 * Save a finished offline or computer game so /analysis?game=<id> can open it.
 *
 * The online bridge writes the row for an online game; offline play has no server event, so the board
 * writes its own row here. The id is returned for the review link, and a repeat save with the same
 * external id reuses the row instead of making a second one.
 */
export async function saveOfflineGame(game: GameForSync): Promise<string> {
  const client = await requireClient();
  const ownerId = await currentUserId();
  if (!ownerId) throw new Error("not-signed-in");
  const { data, error } = await client
    .from("games")
    .upsert(gameRowFor(ownerId, game), { onConflict: "owner_id,source,external_id" })
    .select("id")
    .single();
  if (error) throw error;
  const savedId = (data as { id?: string } | null)?.id;
  if (!savedId) throw new Error("game-not-saved");
  return savedId;
}

export type SavedReviewRow = {
  id: string;
  created_at: string;
  plies: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  truncated: boolean;
  depth: number | null;
  game_id: string;
  games: {
    pgn: string;
    white_name: string | null;
    black_name: string | null;
    result: string | null;
    time_class: string | null;
    played_at: string | null;
  } | null;
};

export async function listReviews(limit = 20): Promise<SavedReviewRow[]> {
  const client = await requireClient();
  const { data, error } = await client
    .from("reviews")
    .select("id, created_at, plies, blunders, mistakes, inaccuracies, truncated, depth, game_id, games(pgn, white_name, black_name, result, time_class, played_at)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as SavedReviewRow[];
}

export type StoredMoveRow = {
  ply: number;
  move_number: number;
  colour: "w" | "b";
  san: string;
  best_uci: string | null;
  loss_cp: number;
  category: MoveCategory;
  eval_cp: number | null;
  best_cp: number | null;
};

export type GameForReview = {
  id: string;
  pgn: string;
  white_name: string | null;
  black_name: string | null;
  result: string | null;
  time_class: string | null;
  played_at: string | null;
  source: string;
  external_id: string | null;
};

/**
 * The review row the bridge wrote for a finished online game, for this owner only. The online game
 * and the saved game are different rows in different tables: the saved one carries the online id as
 * external_id, so the page must translate before it can offer a review.
 */
export async function loadReviewIdForOnlineGame(onlineGameId: string): Promise<string | null> {
  const client = await requireClient();
  const ownerId = await currentUserId();
  if (!ownerId) return null;
  const { data, error } = await client
    .from("games")
    .select("id")
    .eq("external_id", onlineGameId)
    .eq("source", "online")
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  return (data as { id?: string } | null)?.id ?? null;
}

/** One saved game by id. Row-level security limits this to the signed-in owner's own games. */
export async function loadGameForReview(gameId: string): Promise<GameForReview | null> {
  const client = await requireClient();
  // The owner filter is the guard, not only the row policy: another player's id must read as missing.
  const ownerId = await currentUserId();
  if (!ownerId) return null;
  const { data, error } = await client
    .from("games")
    .select("id, pgn, white_name, black_name, result, time_class, played_at, source, external_id")
    .eq("id", gameId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as unknown as GameForReview | null;
}

/** The stored review for a game and its moves, or null when this game has not been reviewed yet. */
export async function loadReviewForGame(gameId: string): Promise<{ review: SavedReviewRow; moves: StoredMoveRow[] } | null> {
  const client = await requireClient();
  const ownerId = await currentUserId();
  if (!ownerId) return null;
  const { data, error } = await client
    .from("reviews")
    .select("id, created_at, plies, blunders, mistakes, inaccuracies, truncated, depth, game_id, games(pgn, white_name, black_name, result, time_class, played_at)")
    .eq("game_id", gameId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const review = data as unknown as SavedReviewRow;
  const { data: moves, error: moveError } = await client
    .from("review_moves")
    .select("ply, move_number, colour, san, best_uci, loss_cp, category, eval_cp, best_cp")
    .eq("review_id", review.id)
    .order("ply", { ascending: true });
  if (moveError) throw moveError;
  return { review, moves: (moves ?? []) as unknown as StoredMoveRow[] };
}

const PGN_RESULTS = new Set(["1-0", "0-1", "1/2-1/2", "*"]);

/** Chess.com game ids appear in the Link and Site headers of their exported PGNs. */
export function chessComGameIdFromHeaders(headers: Record<string, string | null | undefined>): string | undefined {
  const link = headers.Link ?? headers.Site ?? "";
  const match = /chess\.com\/game\/(?:live|daily|computer)\/(\d+)/i.exec(link);
  return match ? match[1] : undefined;
}

/** PGN dates are "2026.11.30" and "21:45:12" in UTCDate/UTCTime (or Date/Time). */
export function playedAtFromHeaders(headers: Record<string, string | null | undefined>): string | undefined {
  const date = headers.UTCDate ?? headers.Date;
  if (!date) return undefined;
  const time = headers.UTCTime ?? headers.Time;
  const iso = `${date.trim().replace(/\./g, "-")}${time ? `T${time.trim()}Z` : "T00:00:00Z"}`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

/**
 * Work out what to store for a review. An explicit origin (a game picked from the Chess.com
 * import) wins; otherwise the PGN headers decide, so a pasted PGN is not filed as a local game.
 */
export function gameForSave(origin: GameForSync | undefined, headers: Record<string, string | null | undefined>, pgn: string): GameForSync {
  const headerGameId = chessComGameIdFromHeaders(headers);
  const result = headers.Result && PGN_RESULTS.has(headers.Result.trim()) ? (headers.Result.trim() as GameForSync["result"]) : undefined;
  const fromHeaders: GameForSync = {
    source: headerGameId ? "chesscom" : headers.Site || headers.Event ? "pgn" : "local",
    externalId: headerGameId,
    pgn,
    whiteName: headers.White?.trim() || undefined,
    blackName: headers.Black?.trim() || undefined,
    result,
    timeClass: headers.TimeControl?.trim() || undefined,
    playedAt: playedAtFromHeaders(headers),
  };
  if (!origin) return fromHeaders;
  return {
    ...fromHeaders,
    ...origin,
    whiteName: origin.whiteName ?? fromHeaders.whiteName,
    blackName: origin.blackName ?? fromHeaders.blackName,
    result: origin.result ?? fromHeaders.result,
    timeClass: origin.timeClass ?? fromHeaders.timeClass,
    playedAt: origin.playedAt ?? fromHeaders.playedAt,
  };
}

/** The numeric game id from a Chess.com game url, which is what the PGN Link header carries. */
export function chessComGameIdFromUrl(url: string): string | undefined {
  const match = /chess\.com\/game\/(?:live|daily|computer)\/(\d+)/i.exec(url);
  return match ? match[1] : undefined;
}

export type BoardPreferences = { pieceSet: "classic" | "outline" | "solid"; boardStyle: "2d" | "3d" };

/** The saved piece and board choice for the signed-in person, or null when nobody is signed in. */
export async function loadBoardPreferences(): Promise<BoardPreferences | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data: auth } = await client.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return null;
  const { data, error } = await client
    .from("profiles")
    .select("piece_set, board_style")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return { pieceSet: data.piece_set as BoardPreferences["pieceSet"], boardStyle: data.board_style as BoardPreferences["boardStyle"] };
}

/** Keep the choice in the account so it follows the person to another device. Never throws. */
export async function saveBoardPreferences(preferences: BoardPreferences): Promise<boolean> {
  try {
    const client = await supabaseClient();
    if (!client) return false;
    const { data: auth } = await client.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) return false;
    const { error } = await client
      .from("profiles")
      .update({ piece_set: preferences.pieceSet, board_style: preferences.boardStyle })
      .eq("id", userId);
    return !error;
  } catch {
    return false;
  }
}

/* ==========================================================================
   Accounts batch 3: profile, privacy, achievements, sessions, deletion.
   Every call here runs as the signed-in person; the database decides what
   that person may read or write.
   ========================================================================== */

export type ProfileRow = {
  id: string;
  display_name: string | null;
  handle: string | null;
  bio: string | null;
  avatar_url: string | null;
  privacy: unknown;
  academy_progress: unknown;
  created_at: string;
};

const PROFILE_COLUMNS = "id, display_name, handle, bio, avatar_url, privacy, academy_progress, created_at";

/** Where Supabase should send people after a link in an email. */
function redirectTo(path: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return origin + path;
}

/** Send the "set a new password" email. The link lands on /reset-password. */
export async function sendPasswordReset(email: string) {
  const client = await requireClient();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: redirectTo("/reset-password"),
  });
  if (error) throw error;
}

/** Set a new password for the signed-in person, including a recovery session from an email link. */
export async function updatePassword(password: string) {
  const client = await requireClient();
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
}

/** Check the current password before changing it or deleting the account. */
export async function verifyPassword(email: string, password: string) {
  const client = await requireClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Sign out every other device; this session stays. */
export async function signOutOtherSessions() {
  const client = await requireClient();
  const { error } = await client.auth.signOut({ scope: "others" });
  if (error) throw error;
}

/** The current session's own details, for the "where am I signed in" line. */
export async function currentSessionInfo(): Promise<{ startedAt: string | null; expiresAt: string | null } | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  const session = data.session;
  if (!session) return null;
  const started = session.user?.last_sign_in_at ?? null;
  const expires = session.expires_at ? new Date(session.expires_at * 1000).toISOString() : null;
  return { startedAt: started, expiresAt: expires };
}

/** Delete the signed-in account. The email must match what the database has. */
export async function deleteOwnAccount(confirmEmail: string) {
  const client = await requireClient();
  const { error } = await client.rpc("delete_own_account", { confirm_email: confirmEmail.trim() });
  if (error) throw error;
  // The auth row is gone, so the server refuses a logout for it. Clear the browser's copy of the
  // session and return to the sign-in page: the account it belonged to no longer exists.
  try {
    await client.auth.signOut({ scope: "local" });
  } catch {
    // expected: there is no session left to end on the server
  }
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("sb-") && key.endsWith("-auth-token")) window.localStorage.removeItem(key);
    }
  } catch {
    // storage can be blocked; the reload below still lands on the signed-out page
  }
  window.location.assign("/account");
}

export async function loadMyProfile(): Promise<ProfileRow | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data: auth } = await client.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return null;
  const { data, error } = await client.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
  if (error || !data) return null;
  return data as unknown as ProfileRow;
}

export type ProfilePatch = {
  display_name?: string;
  handle?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  privacy?: Record<string, boolean>;
};

/** Save the owner's own profile row. Returns the database's copy so the UI never guesses. */
export async function saveMyProfile(patch: ProfilePatch): Promise<ProfileRow | null> {
  const client = await requireClient();
  const { data: auth } = await client.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error("not-signed-in");
  const { data, error } = await client
    .from("profiles")
    .update(patch)
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as ProfileRow) ?? null;
}

/** Whether another account already uses this handle. Answered by the database, not the browser. */
export async function handleTaken(handle: string): Promise<boolean> {
  const client = await supabaseClient();
  if (!client) return false;
  const { data, error } = await client.rpc("handle_taken", { candidate: handle });
  if (error) return false;
  return data === true;
}

export type AvatarResult = { url: string };

/**
 * Upload the picture to the avatars bucket under the person's own folder, then store the
 * public address on the profile. One file per person: a new picture replaces the old one.
 */
export async function uploadAvatar(picture: Blob): Promise<AvatarResult> {
  const client = await requireClient();
  const { data: auth } = await client.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error("not-signed-in");
  // The cropper already squared the picture and sized it, so one name and one type are enough.
  const path = `${userId}/avatar-${Date.now()}.jpg`;
  const { error } = await client.storage.from("avatars").upload(path, picture, {
    upsert: true,
    contentType: picture.type || "image/jpeg",
  });
  if (error) throw error;
  await deleteAvatarFiles(userId, path);
  const { data } = client.storage.from("avatars").getPublicUrl(path);
  const url = data.publicUrl;
  await saveMyProfile({ avatar_url: url });
  return { url };
}

/** Clear the person's folder, keeping the file they just uploaded (if any). */
async function deleteAvatarFiles(userId: string, keep?: string): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { data: files } = await client.storage.from("avatars").list(userId, { limit: 100 });
  const stale = (files ?? [])
    .map((file) => `${userId}/${file.name}`)
    .filter((path) => path !== keep);
  if (stale.length > 0) await client.storage.from("avatars").remove(stale);
}

/** Take the picture off the profile and delete the file, so nothing is left in the bucket. */
export async function removeAvatar(): Promise<void> {
  const client = await requireClient();
  const { data: auth } = await client.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error("not-signed-in");
  await deleteAvatarFiles(userId);
  await saveMyProfile({ avatar_url: null });
}

/**
 * Pictures for a list of people at once. The database decides who may be shown: a public profile,
 * or the person asking about themselves. Everyone else simply comes back missing.
 */
export async function loadPublicAvatars(ids: string[]): Promise<Record<string, string>> {
  const client = await supabaseClient();
  if (!client || ids.length === 0) return {};
  const { data } = await client.rpc("public_avatars", { ids });
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as { user_id: string; avatar_url: string }[]) {
    if (row?.user_id && row?.avatar_url) map[row.user_id] = row.avatar_url;
  }
  return map;
}

export type EarnedAchievement = { code: string; earned_at: string };

/** Ask the database to grant whatever the stored events already prove; returns new codes. */
export async function refreshAchievements(): Promise<string[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc("refresh_my_achievements");
  if (error) return [];
  return Array.isArray(data) ? data.filter((code): code is string => typeof code === "string") : [];
}

let achievementTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Ask for a refresh a moment after something that can earn an achievement (a solved puzzle, a
 * finished game, a lesson). Calls close together collapse into one request, a failure is silent,
 * and signed-out visitors cost nothing. The database still decides what is granted.
 */
export function refreshAchievementsSoon(delayMs = 1500): void {
  if (achievementTimer !== null) clearTimeout(achievementTimer);
  achievementTimer = setTimeout(() => {
    achievementTimer = null;
    void refreshAchievements().catch(() => undefined);
  }, delayMs);
}

export async function loadEarnedAchievements(): Promise<EarnedAchievement[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const { data, error } = await client.from("user_achievements").select("code, earned_at").order("earned_at", { ascending: false });
  if (error) return [];
  return (data ?? []) as unknown as EarnedAchievement[];
}

/** The owner's real counts for the profile page. */
export async function loadActivitySummary(): Promise<unknown> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc("my_activity_summary");
  if (error) return null;
  return data;
}

export type PublicProfile = {
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  joined_at: string | null;
  learning: { lessons: number; quiz_passed: boolean } | null;
  stats: { games: number; reviews: number } | null;
  ratings?: { category: string; rating: number; games: number }[];
  tournaments?: {
    name: string;
    format: string | null;
    time_control: string | null;
    starts_at: string | null;
    status: string | null;
    entry_status: string | null;
  }[];
  achievements: { code: string; earned_at: string }[];
  games: {
    id: string;
    pgn: string;
    white_name: string | null;
    black_name: string | null;
    result: string | null;
    time_class: string | null;
    played_at: string | null;
  }[];
};

/** What a visitor may see of a profile, already filtered by the owner's privacy switches. */
export async function loadPublicProfile(handle: string): Promise<PublicProfile | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc("public_profile", { handle_input: handle });
  if (error || !data) return null;
  return data as unknown as PublicProfile;
}

/**
 * The same payload by id, for a player page opened from the leaderboard or a friend list.
 * A public profile without a handle is still public: the privacy switches decide, not the handle.
 * Null when the owner has not made the profile public.
 */
export async function loadPublicProfileById(userId: string): Promise<PublicProfile | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc("public_profile_of", { p_user: userId });
  if (error || !data) return null;
  return data as unknown as PublicProfile;
}

/** The staff badge for a profile reached by handle. Null when the owner has not made it public. */
export async function loadPublicBadges(handle: string): Promise<{ handle: string; roles: string[] } | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc("public_profile_badges", { handle_input: handle });
  if (error || !data) return null;
  return data as unknown as { handle: string; roles: string[] };
}

export type SavedReviewStatsRow = {
  created_at: string;
  plies: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
};

/** The newest saved reviews, for the performance panel. Returns an empty list, never throws. */
export async function loadReviewStats(limit = 20): Promise<SavedReviewStatsRow[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from("reviews")
    .select("created_at, plies, blunders, mistakes, inaccuracies")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return data as unknown as SavedReviewStatsRow[];
}
