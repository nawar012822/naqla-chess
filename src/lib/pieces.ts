/** Piece glyphs. chess.js reports piece types in lower case ("k", "q", "r" ...), so lookups must normalize. */
export const PIECE_SYMBOLS: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟︎",
};

export type PieceLike = { type: string; color: "w" | "b" };

export function pieceSymbol(piece: PieceLike | null | undefined): string {
  if (!piece) return "";
  return PIECE_SYMBOLS[piece.color + piece.type.toUpperCase()] ?? "";
}

/** Text label used by the promotion picker and accessible names. */
export function pieceSymbolFor(color: "w" | "b", type: string): string {
  return PIECE_SYMBOLS[color + type.toUpperCase()] ?? "";
}
