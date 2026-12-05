import { Chess, type Move, type Square } from "chess.js";
import type { Puzzle } from "../../content/puzzles.ts";

/**
 * Puzzle solving: the board is played for real, with chess.js as the rules authority.
 *
 * The solver moves on even plies of the authored line; the puzzle answers on odd plies, so a
 * two-move combination is answered by the opponent before the solver's second move. A move that
 * is not the solution is rejected: it never touches the board, so a wrong move cannot be shown as
 * a right one. Parry puzzles (theme "defense") accept any move that really stops the mate-in-one
 * threat without handing over a piece, which is the same rule the bank was authored under.
 */

const PIECE_VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

export type MoveInput = { from: Square; to: Square; promotion?: string };

export type SolveState = {
  /** Index of the next ply in the authored line. */
  index: number;
  fen: string;
  status: "solving" | "solved" | "failed";
  lastMove: { from: Square; to: Square } | null;
  /** The solver's moves so far, in SAN. */
  played: string[];
  /** Moves the solver tried that were not the solution. */
  rejected: number;
};

export function solverColor(puzzle: Puzzle): "w" | "b" {
  return new Chess(puzzle.fen).turn();
}

export function startSolve(puzzle: Puzzle): SolveState {
  return { index: 0, fen: puzzle.fen, status: "solving", lastMove: null, played: [], rejected: 0 };
}

export function uciOf(move: Move): string {
  return move.from + move.to + (move.promotion ?? "");
}

function toMoveInput(uci: string): MoveInput {
  return { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci.length > 4 ? uci.slice(4, 5) : undefined };
}

/** Every first move the bank accepts, so a second winning move is not punished. */
export function acceptedFirstMoves(puzzle: Puzzle): string[] {
  return [puzzle.line[0], ...(puzzle.alsoAccept ?? [])];
}

function hasMateInOne(fen: string): boolean {
  let game: Chess;
  try {
    game = new Chess(fen);
  } catch {
    return false;
  }
  return game.moves({ verbose: true }).some((move) => {
    const probe = new Chess(fen);
    try {
      probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    } catch {
      return false;
    }
    return probe.isCheckmate();
  });
}

/** The position with the other side to move, which is how a threat is measured. */
export function otherSideToMove(fen: string): string {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return parts.join(" ");
}

/** The most material the side to move can win with one capture. */
export function bestCaptureGain(fen: string): number {
  let game: Chess;
  try {
    game = new Chess(fen);
  } catch {
    return 0;
  }
  let best = 0;
  for (const move of game.moves({ verbose: true })) {
    if (!move.captured) continue;
    const gain = PIECE_VALUE[move.captured] ?? 0;
    if (gain > best) best = gain;
  }
  return best;
}

/** A parry really stops the mate-in-one threat and does not simply hand over a piece. */
export function isParry(before: string, after: string): boolean {
  if (!hasMateInOne(otherSideToMove(before))) return false;
  if (hasMateInOne(after)) return false;
  return bestCaptureGain(after) <= 100;
}

function isAccepted(puzzle: Puzzle, index: number, before: string, after: string, uci: string): boolean {
  if (index === 0 && puzzle.theme === "defense") {
    return isParry(before, after) || acceptedFirstMoves(puzzle).includes(uci);
  }
  // A mate puzzle ends when the king is mated: on the last ply any mating move counts, so a solver
  // who finds a different mate is not punished for it.
  if (puzzle.theme === "mate" && index === puzzle.line.length - 1) {
    try {
      if (new Chess(after).isCheckmate()) return true;
    } catch {
      return false;
    }
  }
  const expected = index === 0 ? acceptedFirstMoves(puzzle) : [puzzle.line[index]];
  return expected.includes(uci);
}

/** Play the solver's move, then every forced reply the puzzle owes. */
export function applyMove(puzzle: Puzzle, state: SolveState, input: MoveInput): SolveState {
  if (state.status !== "solving") return state;
  const game = new Chess(state.fen);
  let move: Move;
  try {
    move = game.move({ from: input.from, to: input.to, ...(input.promotion ? { promotion: input.promotion } : {}) });
  } catch {
    return state;
  }
  const before = state.fen;
  const after = game.fen();
  if (!isAccepted(puzzle, state.index, before, after, uciOf(move))) {
    return { ...state, status: "failed", rejected: state.rejected + 1 };
  }

  const played = [...state.played, move.san];
  // A parry that is not the authored move still answers the threat, so the puzzle ends there.
  if (state.index === 0 && puzzle.theme === "defense" && uciOf(move) !== puzzle.line[0]) {
    return { index: state.index + 1, fen: after, status: "solved", lastMove: { from: move.from, to: move.to }, played, rejected: state.rejected };
  }

  let fen = after;
  let index = state.index + 1;
  let lastMove = { from: move.from, to: move.to };
  while (index < puzzle.line.length && index % 2 === 1) {
    const reply = new Chess(fen);
    const playedReply = reply.move(toMoveInput(puzzle.line[index]));
    fen = reply.fen();
    lastMove = { from: playedReply.from, to: playedReply.to };
    index += 1;
  }

  const status = index >= puzzle.line.length ? "solved" : "solving";
  return { index, fen, status, lastMove, played, rejected: state.rejected };
}

export type Hint = { from: Square; to: Square; showTarget: boolean };

/** Hints are squares on the board, never a sentence: the piece first, then where it goes. */
export function hintFor(puzzle: Puzzle, level: 1 | 2): Hint {
  const first = puzzle.line[0];
  return { from: first.slice(0, 2) as Square, to: first.slice(2, 4) as Square, showTarget: level >= 2 };
}

/** The full solution in SAN, for the reveal after a failed attempt. */
export function solutionSan(puzzle: Puzzle): string[] {
  const game = new Chess(puzzle.fen);
  return puzzle.line.map((uci) => {
    const move = game.move(toMoveInput(uci));
    return move.san;
  });
}

export function solutionText(puzzle: Puzzle): string {
  return solutionSan(puzzle)
    .map((san, index) => (index % 2 === 0 ? san : "…" + san))
    .join(" ");
}
