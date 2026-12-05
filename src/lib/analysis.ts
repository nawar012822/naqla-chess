import type { EngineAnalysis } from "./StockfishAnalyzer.ts";

export type MoveCategory = "blunder" | "mistake" | "inaccuracy" | "good";

/** Centipawn loss thresholds. Documented in the coach page so the labels are not a black box. */
export const LOSS_THRESHOLDS = { inaccuracy: 60, mistake: 150, blunder: 300 } as const;

/** A move within this many centipawns of the engine's best move counts as equivalent in practice. */
export const EQUIVALENT_MOVE_CP = 40;

const MATE_SCORE_BASE = 10000;

/**
 * A loss at or above this is a forced-mate swing rather than a pawn count, so it is
 * named instead of printed as a number of pawns.
 */
export const MATE_LOSS_CP = 9000;

/** True when a move's loss is a mate swing, which reads as a name and not as pawns. */
export function isMateLoss(lossCp: number): boolean {
  return lossCp >= MATE_LOSS_CP;
}

/**
 * Stockfish reports scores from the side-to-move perspective. This normalizes a
 * position evaluation to White's perspective so comparisons between plies are valid.
 * Mates are mapped to a large finite score that shrinks as the mate gets closer.
 */
export function scoreAsWhite(analysis: Pick<EngineAnalysis, "scoreCp" | "mate">, fen: string): number | null {
  const sideToMove = fen.split(" ")[1] === "b" ? "b" : "w";
  let score = analysis.scoreCp;
  if (score === null && analysis.mate !== null) {
    const distance = Math.min(900, Math.abs(analysis.mate));
    // "mate 0" means the side to move is already checkmated. Reading it as Math.sign(0) = 0
    // would score a delivered mate as a neutral position and label the mating move a blunder.
    const sign = analysis.mate === 0 ? -1 : Math.sign(analysis.mate);
    score = sign * (MATE_SCORE_BASE - distance * 10);
  }
  if (score === null) return null;
  return sideToMove === "w" ? score : -score;
}

/** Convert an evaluation to the perspective of the player who is about to move. */
export function scoreForMover(scoreWhite: number | null, color: "w" | "b"): number | null {
  if (scoreWhite === null) return null;
  return color === "w" ? scoreWhite : -scoreWhite;
}

/** Centipawns lost by the move that produced `after`, never negative. Unknown evaluations count as no loss. */
export function evaluationLoss(before: number | null, after: number | null, color: "w" | "b"): number {
  const beforeForMover = scoreForMover(before, color);
  const afterForMover = scoreForMover(after, color);
  if (beforeForMover === null || afterForMover === null) return 0;
  return Math.max(0, Math.round(beforeForMover - afterForMover));
}

export function classify(lossCp: number): MoveCategory {
  if (lossCp >= LOSS_THRESHOLDS.blunder) return "blunder";
  if (lossCp >= LOSS_THRESHOLDS.mistake) return "mistake";
  if (lossCp >= LOSS_THRESHOLDS.inaccuracy) return "inaccuracy";
  return "good";
}

/** True when a move's evaluation is close enough to the engine's choice to count as an equally good answer. */
export function isEquivalentMove(attemptScoreForMover: number | null, bestScoreForMover: number | null, tolerance = EQUIVALENT_MOVE_CP): boolean {
  if (attemptScoreForMover === null || bestScoreForMover === null) return false;
  if (attemptScoreForMover >= MATE_SCORE_BASE - 1000 && bestScoreForMover >= MATE_SCORE_BASE - 1000) return true;
  return bestScoreForMover - attemptScoreForMover <= tolerance;
}

/**
 * The number a person sees next to a move. Mate swings are left out on purpose:
 * "−109.02" pawns would be a fake precision the engine never claimed.
 */
export function formatLossPawns(lossCp: number): string {
  if (isMateLoss(lossCp)) return "—";
  return (lossCp / 100).toFixed(2);
}

export function formatUciMove(move: string): string {
  if (!move || move.length < 4) return "—";
  return move.slice(0, 2) + " → " + move.slice(2, 4) + (move[4] ? "=" + move[4].toUpperCase() : "");
}

/** Below this many of a player's own moves, a rating number would be noise, so the page says so instead. */
export const MIN_ACCURACY_MOVES = 8;

/**
 * How often the engine left a player's move unflagged, from the stored review. This is a share of moves,
 * not an invented rating: it is computed only from the stored categories, which come from the stored
 * evaluations, and it returns null when the player made too few moves for the number to mean anything.
 */
export function accuracyFor(
  moves: ReadonlyArray<{ colour: "w" | "b"; category: MoveCategory }>,
  colour: "w" | "b",
): { percent: number; sample: number } | null {
  const mine = moves.filter((move) => move.colour === colour);
  if (mine.length < MIN_ACCURACY_MOVES) return null;
  const clean = mine.filter((move) => move.category === "good").length;
  return { percent: Math.round((clean / mine.length) * 100), sample: mine.length };
}

/** The database accepts a stored depth only between 1 and 60, so a reported depth is clamped, never fatal. */
export const MIN_STORED_DEPTH = 1;
export const MAX_STORED_DEPTH = 60;

/** A depth safe to store, or null when the engine never reported one. */
export function storableDepth(depth: number | undefined | null): number | null {
  if (depth === undefined || depth === null || !Number.isFinite(depth) || depth <= 0) return null;
  return Math.min(MAX_STORED_DEPTH, Math.max(MIN_STORED_DEPTH, Math.round(depth)));
}
