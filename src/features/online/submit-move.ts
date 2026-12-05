import { applyMove, type LiveGame } from "./rules.ts";

/**
 * The move endpoint's logic, separate from HTTP and from the database client so it can be
 * tested against a fake store. The browser sends a move; this decides whether it is allowed
 * and writes the result. A client never writes a game row itself (spec 7.3).
 */

export type StoredGame = LiveGame & { id: string };

export type GameStore = {
  loadGame(gameId: string): Promise<StoredGame | null>;
  /** The move already stored at this ply, if any: used to answer a resend without duplicating. */
  loadMove(gameId: string, ply: number): Promise<{ san: string; uci: string } | null>;
  insertMove(row: { gameId: string; ply: number; color: "w" | "b"; san: string; uci: string; fenAfter: string; clockMs: number; playedAt: number }): Promise<void>;
  saveGame(game: StoredGame, now: number): Promise<void>;
};

export type MoveRequest = { gameId: string; userId: string; uci: string; expectedPly?: number; now: number };
export type EndpointResult = { status: number; body: Record<string, unknown> };

const STATUS_FOR_REASON: Record<string, number> = {
  "not-active": 409,
  "not-a-player": 403,
  "not-your-turn": 409,
  "out-of-order": 409,
  illegal: 422,
  "flag-fell": 409,
};

export async function submitMove(store: GameStore, request: MoveRequest): Promise<EndpointResult> {
  const game = await store.loadGame(request.gameId);
  if (!game) return { status: 404, body: { error: "game-not-found" } };

  // A resend of a move the server already stored is not an error: it means the client did not
  // see the answer, so the stored position is returned instead of refusing the move.
  if (request.expectedPly !== undefined && game.ply > request.expectedPly) {
    const stored = await store.loadMove(game.id, request.expectedPly + 1);
    if (stored && stored.uci === request.uci) {
      return { status: 200, body: { duplicate: true, san: stored.san, game: publicGame(game) } };
    }
  }

  const result = applyMove(game, { uci: request.uci, userId: request.userId, expectedPly: request.expectedPly, now: request.now });

  if (!result.ok) {
    // A timeout is a real state change: the game ends and the clock stays at zero.
    if (result.reason === "flag-fell") await store.saveGame({ ...result.game, id: game.id }, request.now);
    const status = STATUS_FOR_REASON[result.reason] ?? 400;
    return { status, body: { error: result.reason, game: publicGame(result.game) } };
  }

  const existing = await store.loadMove(game.id, result.move.ply);
  if (existing) {
    // The same move arrived twice, for example after a retry: answer with the stored state.
    return { status: 200, body: { duplicate: true, game: publicGame(result.game) } };
  }

  await store.insertMove({
    gameId: game.id,
    ply: result.move.ply,
    color: result.move.color,
    san: result.move.san,
    uci: result.move.uci,
    fenAfter: result.move.fenAfter,
    clockMs: result.move.clockMs,
    playedAt: request.now,
  });
  await store.saveGame({ ...result.game, id: game.id }, request.now);

  return { status: 200, body: { duplicate: false, san: result.move.san, game: publicGame(result.game) } };
}

/** What the two players may see: never anything about the other player's session. */
export function publicGame(game: LiveGame) {
  return {
    fen: game.fen,
    turn: game.turn,
    status: game.status,
    result: game.result,
    resultReason: game.resultReason,
    whiteMs: game.whiteMs,
    blackMs: game.blackMs,
    ply: game.ply,
    lastMoveAt: game.lastMoveAt,
  };
}
