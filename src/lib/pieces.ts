/** Piece glyphs. chess.js reports piece types in lower case ("k", "q", "r" ...), so lookups must normalize. */
export const PIECE_SYMBOLS: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟︎",
};

/** Outline and solid glyphs, used to build the alternative piece sets from the same font. */
const OUTLINE: Record<string, string> = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙" };
const SOLID: Record<string, string> = { K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞", P: "♟" };

export type PieceLike = { type: string; color: "w" | "b" };

/**
 * Which glyph to draw. The classic set keeps the traditional pairing (outline white, solid black).
 * The other two sets draw both colours with the same weight and let the fill colour tell them apart,
 * which reads as a different piece style without shipping any image assets.
 */
export function glyphFor(piece: PieceLike, set: "classic" | "outline" | "solid" = "classic"): string {
  const type = piece.type.toUpperCase();
  if (set === "outline") return OUTLINE[type] ?? "";
  if (set === "solid") return SOLID[type] ?? "";
  return PIECE_SYMBOLS[piece.color + type] ?? "";
}

export function pieceSymbol(piece: PieceLike | null | undefined): string {
  if (!piece) return "";
  return PIECE_SYMBOLS[piece.color + piece.type.toUpperCase()] ?? "";
}

/** Text label used by the promotion picker and accessible names. */
export function pieceSymbolFor(color: "w" | "b", type: string): string {
  return PIECE_SYMBOLS[color + type.toUpperCase()] ?? "";
}
