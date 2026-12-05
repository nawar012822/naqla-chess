import { Chess, type Square } from "chess.js";
import { glyphFor } from "../../lib/pieces.ts";

export type ShowMe = {
  from: Square;
  to: Square;
  /** Every square the same piece could move to, so a beginner sees how it moves. */
  legal: Square[];
  glyph: string;
  white: boolean;
};

/** The first accepted answer, worked out on the real position: which piece, where it starts, where it goes. */
export function showMeFor(fen: string, solutions: string[], pieceSet: Parameters<typeof glyphFor>[1]): ShowMe | null {
  let played;
  try {
    played = new Chess(fen).move(solutions[0]);
  } catch {
    return null;
  }
  if (!played) return null;
  const start = new Chess(fen);
  const piece = start.get(played.from);
  if (!piece) return null;
  const legal = start.moves({ square: played.from, verbose: true }).map((move) => move.to);
  return { from: played.from, to: played.to, legal: Array.from(new Set(legal)), glyph: glyphFor(piece, pieceSet), white: piece.color === "w" };
}
