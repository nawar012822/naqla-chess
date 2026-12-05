import { Chess } from "chess.js";

/**
 * Turn engine moves (UCI, e.g. "g1f3") into the notation a person reads (e.g. "Nf3").
 * The line stops at the first move that does not fit the position instead of inventing one.
 */
export function sanLine(fen: string, uciMoves: string[], limit = 8): string[] {
  const out: string[] = [];
  let board: Chess;
  try {
    board = new Chess(fen);
  } catch {
    return out;
  }
  for (const uci of uciMoves.slice(0, limit)) {
    if (!uci || uci.length < 4) break;
    try {
      const move = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
      out.push(move.san);
    } catch {
      break;
    }
  }
  return out;
}

/** One engine move as SAN, or an em dash when the move does not fit the position. */
export function sanMove(fen: string, uci: string): string {
  return sanLine(fen, [uci], 1)[0] ?? "—";
}
