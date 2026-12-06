import { PIECE_VALUE, kingSquare, moveFacts, type PieceKind } from "./boardFacts.ts";
import type { MoveCategory } from "../../lib/analysis.ts";
import type { MessageKey } from "../../i18n/locales/ar-EG.ts";

/**
 * The coach's voice, without a model.
 *
 * The engine says which move was best and how much the played move cost. This file turns those
 * numbers plus the facts in boardFacts.ts into sentences. Two rules hold everywhere below:
 *
 *  - a sentence is emitted only when the fact behind it was computed from the position, never
 *    from the evaluation and never from what a move "looks like";
 *  - when nothing can be proven about the difference between the moves, the explanation says
 *    nothing instead of filling the space.
 *
 * The output is a list of catalog keys and their values, never a finished string, so every line
 * is translated by the normal i18n catalogs and the same explanation exists in all ten languages.
 */

export type ExplainLine = { key: MessageKey; vars?: Record<string, string | number> };

export type MoveExplanation = {
  headline: ExplainLine;
  lines: ExplainLine[];
  /** True when at least one line states a fact about the position. */
  grounded: boolean;
};

export type ExplainInput = {
  /** The position the move was played in. */
  fenBefore: string;
  played: { from: string; to: string; promotion?: string; san: string };
  /** The engine's move in UCI when it differs from the one played; null when they are the same. */
  bestUci: string | null;
  bestSan: string | null;
  /** Centipawns the played move gave away. Zero when the engine found nothing better. */
  lossCp: number;
  /** True when the played move allowed a forced mate. */
  mateLoss: boolean;
  category: MoveCategory;
};

const PIECE_KEY: Record<PieceKind, MessageKey> = {
  p: "piece.pawn",
  n: "piece.knight",
  b: "piece.bishop",
  r: "piece.rook",
  q: "piece.queen",
  k: "piece.king",
};

const HEADLINE: Record<MoveCategory, MessageKey> = {
  good: "explain.head.good",
  inaccuracy: "explain.head.inaccuracy",
  mistake: "explain.head.mistake",
  blunder: "explain.head.blunder",
};

export function pieceName(piece: PieceKind): MessageKey {
  return PIECE_KEY[piece];
}

export function sideName(color: "w" | "b"): MessageKey {
  return color === "w" ? "explain.sideWhite" : "explain.sideBlack";
}

/** Pawns as a person reads them: two decimals, never a signed number with a plus. */
export function pawns(cp: number): string {
  return (Math.max(0, cp) / 100).toFixed(2);
}

/** A list of pieces for one sentence, e.g. "رخ + حصان". */
function joinPieces(pieces: PieceKind[], name: (piece: PieceKind) => string): string {
  return pieces.map(name).join(" + ");
}

/**
 * The sentences for one played move. `t` is optional and only used to join several piece names
 * inside a single line; when it is absent the keys are joined, which is what the tests do.
 */
export function explainMove(input: ExplainInput, t?: (key: MessageKey) => string): MoveExplanation {
  const played = moveFacts(input.fenBefore, input.played);
  const headline: ExplainLine = { key: input.mateLoss ? "explain.head.mateLoss" : HEADLINE[input.category] };
  if (!played) return { headline, lines: [], grounded: false };

  const best = input.bestUci && input.bestSan ? moveFacts(input.fenBefore, uciToMove(input.bestUci)) : null;
  // Piece and side names are words a reader sees, so they are translated here and not by the
  // component: a placeholder must never reach the page as a message key.
  const name = (piece: PieceKind) => (t ? t(PIECE_KEY[piece]) : PIECE_KEY[piece]);
  const lines: ExplainLine[] = [];

  const push = (line: ExplainLine | null) => {
    if (!line) return;
    if (lines.length >= 4) return;
    lines.push(line);
  };

  // What the move did, in the order a player would notice it.
  if (played.mate) push({ key: "explain.mate" });
  if (played.capture) push({ key: "explain.capture", vars: { piece: name(played.capture.piece), square: played.capture.square } });
  if (!played.mate && played.check) push({ key: "explain.check" });
  if (played.castle) push({ key: "explain.castle" });
  if (played.promotion) push({ key: "explain.promotion", vars: { piece: name(played.promotion) } });

  // The piece this move itself left for the taking, most valuable first.
  const left = played.newHanging[0];
  if (left) {
    push(
      left.defended
        ? { key: "explain.hangingDefended", vars: { piece: name(left.piece), square: left.square } }
        : { key: "explain.hanging", vars: { piece: name(left.piece), square: left.square } },
    );
  }

  if (played.passedPawn) push({ key: "explain.passedPawn", vars: { square: played.passedPawn } });
  else if (played.centerPawn) push({ key: "explain.centerPawn", vars: { square: played.centerPawn } });
  else if (played.develops) push({ key: "explain.develops", vars: { piece: name(played.develops.piece) } });
  else if (played.kingSealed) push({ key: "explain.kingSealed", vars: { square: kingSquare(played.fenAfter, played.color) ?? "" } });

  // What the engine's move does instead. Only when it actually differs and the move cost something.
  const worthComparing = Boolean(best && input.bestSan) && (input.category !== "good" || input.lossCp >= 60);
  if (worthComparing && best && input.bestSan) {
    const saved = best.saves[0];
    if (saved && played.newHanging.some((piece) => piece.square === saved.square)) {
      push({ key: "explain.bestSaves", vars: { move: input.bestSan, piece: name(saved.piece), square: saved.square } });
    } else if (best.mate) {
      push({ key: "explain.bestMate", vars: { move: input.bestSan } });
    } else if (best.capture) {
      push({ key: "explain.bestCapture", vars: { move: input.bestSan, piece: name(best.capture.piece), square: best.capture.square } });
    } else if (best.fork.length >= 2) {
      push({ key: "explain.bestFork", vars: { move: input.bestSan, pieces: joinPieces(best.fork.slice(0, 2).map((target) => target.piece), name) } });
    } else if (best.pins.length > 0) {
      push({ key: "explain.bestPin", vars: { move: input.bestSan, piece: name(best.pins[0].piece), square: best.pins[0].square } });
    } else if (best.check) {
      push({ key: "explain.bestCheck", vars: { move: input.bestSan } });
    } else if (best.passedPawn) {
      push({ key: "explain.bestPassedPawn", vars: { move: input.bestSan, square: best.passedPawn } });
    } else if (best.castle) {
      push({ key: "explain.bestCastle", vars: { move: input.bestSan } });
    } else if (best.develops) {
      push({ key: "explain.bestDevelops", vars: { move: input.bestSan, piece: name(best.develops.piece) } });
    } else if (best.centerPawn) {
      push({ key: "explain.bestCenter", vars: { move: input.bestSan } });
    } else {
      push({ key: "explain.bestOnly", vars: { move: input.bestSan } });
    }
  }

  if (input.mateLoss) push({ key: "explain.lossMate" });
  else if (input.lossCp > 0) push({ key: "explain.lossCp", vars: { pawns: pawns(input.lossCp) } });

  // The engine agreed with the move: say that plainly rather than inventing a lesson.
  if (!input.bestSan && input.category === "good" && lines.length < 4) {
    push({ key: "explain.playedIsBest" });
  }

  return { headline, lines: lines.slice(0, 4), grounded: lines.length > 0 };
}

/** UCI ("g1f3", "e7e8q") as the move object the board functions expect. */
export function uciToMove(uci: string): { from: string; to: string; promotion?: string } {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) };
}

export type PositionExplanationInput = {
  fen: string;
  /** The side to move in `fen`; the engine reports its score from this side's point of view. */
  side: "w" | "b";
  bestUci: string;
  bestSan: string;
  /** The engine's score for the side to move, in centipawns; null when it reported a mate. */
  scoreCp: number | null;
  /** The engine's mate distance for the side to move, when it reported one. */
  mate: number | null;
};

/**
 * The answer to "what should I play here, and why": the engine's move and what it does on the
 * board, plus the evaluation, and nothing else.
 */
export function explainPosition(input: PositionExplanationInput, t?: (key: MessageKey) => string): MoveExplanation {
  const headline: ExplainLine = { key: "explain.head.best" };
  const facts = moveFacts(input.fen, uciToMove(input.bestUci));
  const name = (piece: PieceKind) => (t ? t(PIECE_KEY[piece]) : PIECE_KEY[piece]);
  const lines: ExplainLine[] = [];
  const push = (line: ExplainLine) => {
    if (lines.length < 4) lines.push(line);
  };

  if (facts) {
    if (facts.mate) push({ key: "explain.bestMate", vars: { move: input.bestSan } });
    else if (facts.capture) push({ key: "explain.bestCapture", vars: { move: input.bestSan, piece: name(facts.capture.piece), square: facts.capture.square } });
    else if (facts.fork.length >= 2) push({ key: "explain.bestFork", vars: { move: input.bestSan, pieces: joinPieces(facts.fork.slice(0, 2).map((target) => target.piece), name) } });
    else if (facts.pins.length > 0) push({ key: "explain.bestPin", vars: { move: input.bestSan, piece: name(facts.pins[0].piece), square: facts.pins[0].square } });
    else if (facts.check) push({ key: "explain.bestCheck", vars: { move: input.bestSan } });
    else if (facts.castle) push({ key: "explain.bestCastle", vars: { move: input.bestSan } });
    else if (facts.promotion) push({ key: "explain.promotion", vars: { piece: name(facts.promotion) } });
    else if (facts.passedPawn) push({ key: "explain.bestPassedPawn", vars: { move: input.bestSan, square: facts.passedPawn } });
    else if (facts.centerPawn) push({ key: "explain.bestCenter", vars: { move: input.bestSan } });
    else if (facts.develops) push({ key: "explain.bestDevelops", vars: { move: input.bestSan, piece: name(facts.develops.piece) } });

  }

  push(evalLine({ scoreCp: input.scoreCp, mate: input.mate, side: input.side }, t));
  return { headline, lines, grounded: lines.length > 0 };
}

/** The evaluation as one sentence, from the numbers the engine actually reported. */
export function evalLine(
  input: Pick<PositionExplanationInput, "scoreCp" | "mate" | "side">,
  t?: (key: MessageKey) => string,
): ExplainLine {
  const sideWord = (color: "w" | "b") => (t ? t(sideName(color)) : sideName(color));
  if (input.mate !== null) {
    const forWhite = input.mate > 0 ? input.side === "w" : input.side === "b";
    return {
      key: "explain.mateFor",
      vars: { n: Math.max(0, Math.abs(input.mate)), side: sideWord(forWhite ? "w" : "b") },
    };
  }
  const cp = input.scoreCp ?? 0;
  if (Math.abs(cp) < 25) return { key: "explain.evalEqual", vars: { score: "0.00" } };
  const forWhite = cp > 0 ? input.side === "w" : input.side === "b";
  return {
    key: "explain.eval",
    vars: { score: (Math.abs(cp) / 100).toFixed(2), side: sideWord(forWhite ? "w" : "b") },
  };
}

/** Kept so a caller can order facts the same way the sentences do. */
export function pieceWeight(piece: PieceKind): number {
  return PIECE_VALUE[piece];
}
