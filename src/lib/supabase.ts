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
};

export type ReviewedMoveForSync = {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  bestMoveUci: string;
  lossCp: number;
  category: MoveCategory;
};

export type GameForSync = {
  source: "local" | "chesscom" | "pgn";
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
  };
}

/** Only the moves worth keeping: a "good" move teaches nothing when the list is read later. */
export function moveRowsFor(ownerId: string, reviewId: string, moves: ReviewedMoveForSync[]) {
  return moves
    .filter((move) => move.category !== "good")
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
    }));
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
  const { data: review, error: reviewError } = await client
    .from("reviews")
    .upsert(reviewRowFor(ownerId, savedGame.id, summary), { onConflict: "game_id" })
    .select("id")
    .single();
  if (reviewError) throw reviewError;

  const { error: clearError } = await client.from("review_moves").delete().eq("review_id", review.id);
  if (clearError) throw clearError;

  const rows = moveRowsFor(ownerId, review.id, moves);
  if (rows.length > 0) {
    const { error: moveError } = await client.from("review_moves").insert(rows);
    if (moveError) throw moveError;
  }
  return { gameId: savedGame.id as string, reviewId: review.id as string };
}

export type SavedReviewRow = {
  id: string;
  created_at: string;
  plies: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  truncated: boolean;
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
    .select("id, created_at, plies, blunders, mistakes, inaccuracies, truncated, games(pgn, white_name, black_name, result, time_class, played_at)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as SavedReviewRow[];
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
