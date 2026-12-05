import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { submitMove, type GameStore, type StoredGame } from "./submit-move.ts";
import { updateRating, cappedRating, type Rating, type Outcome } from "./glicko.ts";
import type { Color, GameResult, GameStatus, ResultReason } from "./rules.ts";

/**
 * The HTTP body of the game endpoint, shared by every host that runs it (Vercel functions and
 * Cloudflare Pages functions). It is deliberately host-agnostic: the caller passes the method,
 * the Authorization header, the parsed body and the environment, and gets a status plus JSON.
 *
 * Authority chain for a write:
 *   1. this endpoint verifies the caller's Supabase access token and reads the game as that user;
 *   2. the chess rules run here, in the tested TypeScript engine;
 *   3. the database function re-checks identity, turn, ply and the clock inside a row lock and
 *      writes the move. The browser cannot reach step 3 without the shared secret, which only
 *      this server-side code has (spec 7.3).
 */

export type ServerEnv = {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  MOVE_SECRET?: string;
};

export type ServerRequest = {
  method: string;
  authorization: string | null;
  body: unknown;
  env: ServerEnv;
};

export type ServerResponse = { status: number; body: Record<string, unknown> };

type GameRow = {
  id: string;
  white_id: string | null;
  black_id: string | null;
  status: GameStatus;
  result: GameResult | null;
  result_reason: ResultReason | null;
  fen: string;
  turn: Color;
  white_ms: number;
  black_ms: number;
  increment_ms: number;
  ply: number;
  last_move_at: string | null;
  rated: boolean;
  time_category: string;
};

const GAME_COLUMNS = "id, white_id, black_id, status, result, result_reason, fen, turn, white_ms, black_ms, increment_ms, ply, last_move_at, rated, time_category";

function toGame(row: GameRow): StoredGame {
  return {
    id: row.id,
    whiteId: row.white_id,
    blackId: row.black_id,
    status: row.status,
    result: row.result,
    resultReason: row.result_reason,
    fen: row.fen,
    turn: row.turn,
    whiteMs: row.white_ms,
    blackMs: row.black_ms,
    incrementMs: row.increment_ms,
    ply: row.ply,
    lastMoveAt: row.last_move_at ? Date.parse(row.last_move_at) : null,
  };
}

/** Postgres refusals from the write functions, mapped to HTTP. */
const STATUS_FOR_RPC_ERROR: Record<string, number> = {
  "game-not-found": 404,
  "not-a-player": 403,
  "not-active": 409,
  "not-your-turn": 409,
  "out-of-order": 409,
  "flag-fell": 409,
  "no-offer": 409,
  "own-offer": 409,
  "not-flagged": 409,
  "bad-time-control": 400,
  "bad-category": 400,
  "invite-not-found": 404,
  "invite-not-open": 409,
  "invite-expired": 409,
  "own-invite": 409,
  unauthorized: 500,
};

function rpcFailure(error: { message?: string } | null): ServerResponse {
  const message = String(error?.message ?? "write-failed");
  const key = Object.keys(STATUS_FOR_RPC_ERROR).find((name) => message.includes(name));
  return { status: key ? STATUS_FOR_RPC_ERROR[key] : 500, body: { error: key ?? "write-failed" } };
}

/** Ratings for both players, computed with the tested Glicko-2 code and applied in the same write. */
async function ratingsFor(client: SupabaseClient, game: GameRow, result: GameResult, secret: string): Promise<Record<string, unknown> | null> {
  if (!game.rated || !game.white_id || !game.black_id) return null;

  const { data, error } = await client.rpc("online_read_ratings", {
    p_secret: secret,
    p_user_ids: [game.white_id, game.black_id],
    p_category: game.time_category,
  });
  if (error) throw error;

  const stored = new Map<string, Rating>();
  const gamesPlayed = new Map<string, number>();
  for (const row of (data ?? []) as { userId: string; rating: number; deviation: number; volatility: number; games: number }[]) {
    stored.set(row.userId, { rating: Number(row.rating), deviation: Number(row.deviation), volatility: Number(row.volatility) });
    gamesPlayed.set(row.userId, Number(row.games ?? 0));
  }
  const fallback: Rating = { rating: 1200, deviation: 350, volatility: 0.06 };
  const white = stored.get(game.white_id) ?? fallback;
  const black = stored.get(game.black_id) ?? fallback;

  const whiteOutcome: Outcome = result === "white" ? "win" : result === "draw" ? "draw" : "loss";
  const blackOutcome: Outcome = result === "black" ? "win" : result === "draw" ? "draw" : "loss";
  const whiteAfter = updateRating(white, black, whiteOutcome);
  const blackAfter = updateRating(black, white, blackOutcome);

  return {
    category: game.time_category,
    rows: [
      { userId: game.white_id, before: white.rating, after: cappedRating(white.rating, whiteAfter.rating, gamesPlayed.get(game.white_id) ?? 0), devBefore: white.deviation, devAfter: Math.round(whiteAfter.deviation * 10) / 10, volatility: whiteAfter.volatility, result: whiteOutcome },
      { userId: game.black_id, before: black.rating, after: cappedRating(black.rating, blackAfter.rating, gamesPlayed.get(game.black_id) ?? 0), devBefore: black.deviation, devAfter: Math.round(blackAfter.deviation * 10) / 10, volatility: blackAfter.volatility, result: blackOutcome },
    ],
  };
}

export async function handleGameRequest(request: ServerRequest): Promise<ServerResponse> {
  if (request.method !== "POST") return { status: 405, body: { error: "method-not-allowed" } };

  const url = (request.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (request.env.SUPABASE_ANON_KEY ?? "").trim();
  const secret = (request.env.MOVE_SECRET ?? "").trim();
  if (!url || !anonKey || !secret) return { status: 500, body: { error: "server-not-configured" } };

  const header = String(request.authorization ?? "");
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return { status: 401, body: { error: "not-signed-in" } };

  const asUser = createClient(url, anonKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await asUser.auth.getUser(token);
  if (userError || !userData?.user) return { status: 401, body: { error: "not-signed-in" } };
  const userId = userData.user.id;

  const body = (typeof request.body === "string" ? safeJson(request.body) : request.body) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "move";
  const gameId = typeof body?.gameId === "string" ? body.gameId : "";
  const queueAction = action === "queue-join" || action === "queue-status" || action === "queue-leave";
  const inviteAction = action === "invite-create" || action === "invite-preview" || action === "invite-accept";
  if (!queueAction && !inviteAction && !gameId) return { status: 400, body: { error: "missing-fields" } };

  async function loadRow(): Promise<GameRow | null> {
    const { data, error } = await asUser.from("online_games").select(GAME_COLUMNS).eq("id", gameId).maybeSingle();
    if (error) throw error;
    return (data as GameRow | null) ?? null;
  }

  try {
    if (queueAction) {
      if (action === "queue-join") {
        const { data, error } = await asUser.rpc("online_queue_join", {
          p_secret: secret,
          p_category: String(body?.category ?? "blitz"),
          p_initial_ms: Number(body?.initialMs ?? 300000),
          p_increment_ms: Number(body?.incrementMs ?? 0),
          p_rated: body?.rated === true,
        });
        if (error) return rpcFailure(error);
        return { status: 200, body: data as Record<string, unknown> };
      }
      if (action === "queue-leave") {
        const { data, error } = await asUser.rpc("online_queue_leave", { p_secret: secret });
        if (error) return rpcFailure(error);
        return { status: 200, body: data as Record<string, unknown> };
      }
      const { data, error } = await asUser.rpc("online_queue_status", { p_secret: secret });
      if (error) return rpcFailure(error);
      return { status: 200, body: data as Record<string, unknown> };
    }

    if (inviteAction) {
      const code = typeof body?.code === "string" ? body.code : "";
      if (action === "invite-create") {
        const { data, error } = await asUser.rpc("online_create_invite", {
          p_secret: secret,
          p_category: String(body?.category ?? "blitz"),
          p_initial_ms: Number(body?.initialMs ?? 300000),
          p_increment_ms: Number(body?.incrementMs ?? 0),
          p_rated: body?.rated === true,
        });
        if (error) return rpcFailure(error);
        return { status: 200, body: data as Record<string, unknown> };
      }
      if (!code) return { status: 400, body: { error: "missing-fields" } };
      if (action === "invite-preview") {
        const { data, error } = await asUser.rpc("online_invite_preview", { p_secret: secret, p_code: code });
        if (error) return rpcFailure(error);
        return { status: 200, body: data as Record<string, unknown> };
      }
      const { data, error } = await asUser.rpc("online_accept_invite", { p_secret: secret, p_code: code });
      if (error) return rpcFailure(error);
      return { status: 200, body: data as Record<string, unknown> };
    }

    const row = await loadRow();
    if (!row) return { status: 404, body: { error: "game-not-found" } };

    if (action === "move") {
      const uci = typeof body?.uci === "string" ? body.uci : "";
      if (!uci) return { status: 400, body: { error: "missing-fields" } };

      const buffer: { move?: { ply: number; color: Color; san: string; uci: string; fenAfter: string; clockMs: number } } = {};
      const store: GameStore = {
        async loadGame(id) {
          const current = await loadRow();
          return current && current.id === id ? toGame(current) : null;
        },
        async loadMove(id, ply) {
          const { data, error } = await asUser.from("online_moves").select("san, uci").eq("game_id", id).eq("ply", ply).maybeSingle();
          if (error) throw error;
          return (data as { san: string; uci: string } | null) ?? null;
        },
        async insertMove(move) {
          buffer.move = { ply: move.ply, color: move.color, san: move.san, uci: move.uci, fenAfter: move.fenAfter, clockMs: move.clockMs };
        },
        async saveGame(game) {
          const move = buffer.move;
          if (!move) throw new Error("no-move");
          const ratings = game.status === "finished" && game.result ? await ratingsFor(asUser, row, game.result, secret) : null;
          const { error } = await asUser.rpc("online_apply_move", {
            p_secret: secret,
            p_game_id: game.id,
            p_uci: move.uci,
            p_san: move.san,
            p_fen_after: move.fenAfter,
            p_turn: game.turn,
            p_ply: move.ply,
            p_clock_ms: move.clockMs,
            p_white_ms: game.whiteMs,
            p_black_ms: game.blackMs,
            p_status: game.status,
            p_result: game.result,
            p_result_reason: game.resultReason,
            p_ratings: ratings,
          });
          if (error) throw error;
        },
      };

      const result = await submitMove(store, {
        gameId,
        userId,
        uci,
        expectedPly: typeof body?.expectedPly === "number" ? body.expectedPly : undefined,
        now: Date.now(),
      });
      return result as ServerResponse;
    }

    if (action === "resign") {
      const ratings = await ratingsFor(asUser, row, row.white_id === userId ? "black" : "white", secret);
      const { data, error } = await asUser.rpc("online_resign", { p_secret: secret, p_game_id: gameId, p_ratings: ratings });
      if (error) return rpcFailure(error);
      return { status: 200, body: data as Record<string, unknown> };
    }

    if (action === "draw-offer") {
      const { data, error } = await asUser.rpc("online_offer_draw", { p_secret: secret, p_game_id: gameId });
      if (error) return rpcFailure(error);
      return { status: 200, body: data as Record<string, unknown> };
    }

    if (action === "draw-answer") {
      const accept = body?.accept === true;
      const ratings = accept ? await ratingsFor(asUser, row, "draw", secret) : null;
      const { data, error } = await asUser.rpc("online_answer_draw", { p_secret: secret, p_game_id: gameId, p_accept: accept, p_ratings: ratings });
      if (error) return rpcFailure(error);
      return { status: 200, body: data as Record<string, unknown> };
    }

    if (action === "timeout") {
      const ratings = await ratingsFor(asUser, row, row.turn === "w" ? "black" : "white", secret);
      const { data, error } = await asUser.rpc("online_claim_timeout", { p_secret: secret, p_game_id: gameId, p_ratings: ratings });
      if (error) return rpcFailure(error);
      return { status: 200, body: data as Record<string, unknown> };
    }

    return { status: 400, body: { error: "unknown-action" } };
  } catch (error) {
    const message = String((error as { message?: string })?.message ?? "");
    if (message) {
      const mapped = rpcFailure({ message });
      if (mapped.status !== 500) return mapped;
    }
    return { status: 500, body: { error: "game-request-failed" } };
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
