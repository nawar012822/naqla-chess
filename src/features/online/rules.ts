import { Chess } from "chess.js";

/**
 * Server-side rules for a live game. This module is the only place that decides whether a
 * move is allowed and what the clocks become, so the browser cannot grant itself a move,
 * a clock or a result (spec 7.3). It has no database or network code and is unit tested.
 */

export type Color = "w" | "b";
export type GameStatus = "waiting" | "active" | "finished" | "aborted";
export type GameResult = "white" | "black" | "draw";
export type ResultReason =
  | "checkmate"
  | "resignation"
  | "timeout"
  | "draw_agreed"
  | "stalemate"
  | "insufficient_material"
  | "threefold"
  | "fifty_move"
  | "abandoned";

export type LiveGame = {
  whiteId: string | null;
  blackId: string | null;
  status: GameStatus;
  result: GameResult | null;
  resultReason: ResultReason | null;
  fen: string;
  turn: Color;
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  ply: number;
  /** When the current side's clock started running, epoch milliseconds. */
  lastMoveAt: number | null;
};

export type MoveRejection =
  | "not-active"
  | "not-a-player"
  | "not-your-turn"
  | "out-of-order"
  | "illegal"
  | "flag-fell";

export type MoveAccepted = {
  ok: true;
  game: LiveGame;
  move: { ply: number; color: Color; san: string; uci: string; fenAfter: string; clockMs: number };
};

export type MoveRefused = { ok: false; reason: MoveRejection; game: LiveGame };

export type MoveInput = {
  uci: string;
  userId: string;
  /** The ply the client believes it is answering; used to reject duplicate submissions. */
  expectedPly?: number;
  now: number;
};

export function colorOf(game: LiveGame, userId: string): Color | null {
  if (game.whiteId === userId) return "w";
  if (game.blackId === userId) return "b";
  return null;
}

/** Milliseconds left on the side to move, counting from the last accepted move. */
export function remainingMs(game: LiveGame, now: number): number {
  if (game.status !== "active" || game.lastMoveAt === null) return game.turn === "w" ? game.whiteMs : game.blackMs;
  const elapsed = Math.max(0, now - game.lastMoveAt);
  const base = game.turn === "w" ? game.whiteMs : game.blackMs;
  return Math.max(0, base - elapsed);
}

function finish(game: LiveGame, result: GameResult, reason: ResultReason, now: number): LiveGame {
  return { ...game, status: "finished", result, resultReason: reason, lastMoveAt: now };
}

function outcomeOf(board: Chess): { result: GameResult; reason: ResultReason } | null {
  if (board.isCheckmate()) return { result: board.turn() === "w" ? "black" : "white", reason: "checkmate" };
  if (board.isStalemate()) return { result: "draw", reason: "stalemate" };
  if (board.isInsufficientMaterial()) return { result: "draw", reason: "insufficient_material" };
  if (board.isThreefoldRepetition()) return { result: "draw", reason: "threefold" };
  if (board.isDraw()) return { result: "draw", reason: "fifty_move" };
  return null;
}

/** The clock of the side to move ran out before their move arrived. */
export function applyTimeout(game: LiveGame, now: number): LiveGame {
  if (game.status !== "active") return game;
  if (remainingMs(game, now) > 0) return game;
  return finish(game, game.turn === "w" ? "black" : "white", "timeout", now);
}

/**
 * Validate and apply one move. Every rejection leaves the game untouched, so a retry after a
 * network failure can resend the same move safely.
 */
export function applyMove(game: LiveGame, input: MoveInput): MoveAccepted | MoveRefused {
  if (game.status !== "active") return { ok: false, reason: "not-active", game };
  const color = colorOf(game, input.userId);
  if (!color) return { ok: false, reason: "not-a-player", game };
  // The ply check comes before the turn check so a resent move is reported as a duplicate
  // instead of as "not your turn" once the opponent is to move.
  if (input.expectedPly !== undefined && input.expectedPly !== game.ply) return { ok: false, reason: "out-of-order", game };
  if (color !== game.turn) return { ok: false, reason: "not-your-turn", game };

  if (remainingMs(game, input.now) <= 0) return { ok: false, reason: "flag-fell", game: applyTimeout(game, input.now) };

  const board = new Chess(game.fen);
  let san: string;
  try {
    const moved = board.move({ from: input.uci.slice(0, 2), to: input.uci.slice(2, 4), ...(input.uci[4] ? { promotion: input.uci[4] } : {}) });
    san = moved.san;
  } catch {
    return { ok: false, reason: "illegal", game };
  }

  const spent = game.lastMoveAt === null ? 0 : Math.max(0, input.now - game.lastMoveAt);
  const moverMs = Math.max(0, (color === "w" ? game.whiteMs : game.blackMs) - spent) + game.incrementMs;
  const next: LiveGame = {
    ...game,
    fen: board.fen(),
    turn: color === "w" ? "b" : "w",
    whiteMs: color === "w" ? moverMs : game.whiteMs,
    blackMs: color === "b" ? moverMs : game.blackMs,
    ply: game.ply + 1,
    lastMoveAt: input.now,
  };

  const outcome = outcomeOf(board);
  const finalGame = outcome ? finish(next, outcome.result, outcome.reason, input.now) : next;

  return {
    ok: true,
    game: finalGame,
    move: { ply: game.ply + 1, color, san, uci: input.uci, fenAfter: next.fen, clockMs: moverMs },
  };
}

/** A player resigns: the opponent wins immediately. */
export function applyResign(game: LiveGame, userId: string, now: number): LiveGame {
  if (game.status !== "active") return game;
  const color = colorOf(game, userId);
  if (!color) return game;
  return finish(game, color === "w" ? "black" : "white", "resignation", now);
}

/** A draw is only agreed when both sides asked; the caller passes whether the opponent offered. */
export function applyDrawAgreement(game: LiveGame, userId: string, opponentOffered: boolean, now: number): LiveGame {
  if (game.status !== "active" || !opponentOffered) return game;
  if (!colorOf(game, userId)) return game;
  return finish(game, "draw", "draw_agreed", now);
}

/** Rating category from the time control the document names (bullet, blitz, rapid, classical). */
export function timeCategory(initialMs: number, incrementMs = 0): "bullet" | "blitz" | "rapid" | "classical" {
  const totalSeconds = initialMs / 1000 + incrementMs / 1000 * 40;
  if (totalSeconds < 180) return "bullet";
  if (totalSeconds < 600) return "blitz";
  if (totalSeconds < 1800) return "rapid";
  return "classical";
}
