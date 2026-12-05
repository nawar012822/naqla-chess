import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { submitMove, type GameStore, type StoredGame } from "../src/features/online/submit-move.ts";
import type { Color, GameStatus, GameResult, ResultReason } from "../src/features/online/rules.ts";

// Vercel provides Node globals; the app has no @types/node, so the only one used is declared here.
declare const process: { env: Record<string, string | undefined> };

/**
 * POST /api/move  { gameId, uci, expectedPly? }
 *
 * The only way a move enters the database. The caller is identified from their Supabase access
 * token, the move is validated against the stored position and the stored clock, and the write
 * uses the service role. The browser never writes online_games or online_moves (spec 7.3).
 */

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
};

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

function serviceStore(service: SupabaseClient): GameStore {
  return {
    async loadGame(gameId) {
      const { data, error } = await service.from("online_games").select("id, white_id, black_id, status, result, result_reason, fen, turn, white_ms, black_ms, increment_ms, ply, last_move_at").eq("id", gameId).maybeSingle();
      if (error) throw error;
      return data ? toGame(data as GameRow) : null;
    },
    async loadMove(gameId, ply) {
      const { data, error } = await service.from("online_moves").select("san, uci").eq("game_id", gameId).eq("ply", ply).maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
    async insertMove(row) {
      const { error } = await service.from("online_moves").insert({
        game_id: row.gameId,
        ply: row.ply,
        color: row.color,
        san: row.san,
        uci: row.uci,
        fen_after: row.fenAfter,
        clock_ms: row.clockMs,
        played_at: new Date(row.playedAt).toISOString(),
      });
      // The primary key (game_id, ply) is the last line of defence against a double write.
      if (error && !String(error.message).includes("duplicate key")) throw error;
    },
    async saveGame(game, now) {
      const { error } = await service.from("online_games").update({
        fen: game.fen,
        turn: game.turn,
        status: game.status,
        result: game.result,
        result_reason: game.resultReason,
        white_ms: game.whiteMs,
        black_ms: game.blackMs,
        ply: game.ply,
        last_move_at: game.lastMoveAt ? new Date(game.lastMoveAt).toISOString() : null,
        ended_at: game.status === "finished" ? new Date(now).toISOString() : null,
      }).eq("id", game.id);
      if (error) throw error;
    },
  };
}

type RequestLike = { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown };
type ResponseLike = { status(code: number): ResponseLike; json(body: unknown): void; setHeader(name: string, value: string): void };

export default async function handler(req: RequestLike, res: ResponseLike) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "method-not-allowed" });
    return;
  }

  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "").trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !anonKey || !serviceKey) {
    res.status(500).json({ error: "server-not-configured" });
    return;
  }

  const authHeader = String(req.headers.authorization ?? "");
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "not-signed-in" });
    return;
  }

  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false } });
  const { data: userData, error: userError } = await asUser.auth.getUser(token);
  if (userError || !userData?.user) {
    res.status(401).json({ error: "not-signed-in" });
    return;
  }

  const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as { gameId?: string; uci?: string; expectedPly?: number } | undefined;
  if (!body?.gameId || !body?.uci) {
    res.status(400).json({ error: "missing-fields" });
    return;
  }

  const service = createClient(url, serviceKey, { auth: { persistSession: false } });
  try {
    const result = await submitMove(serviceStore(service), {
      gameId: body.gameId,
      userId: userData.user.id,
      uci: body.uci,
      expectedPly: typeof body.expectedPly === "number" ? body.expectedPly : undefined,
      now: Date.now(),
    });
    res.setHeader("Cache-Control", "no-store");
    res.status(result.status).json(result.body);
  } catch {
    res.status(500).json({ error: "move-failed" });
  }
}
