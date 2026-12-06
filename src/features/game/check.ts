import { Chess, type Square } from "chess.js";

/**
 * The square of the king that is in check, or null.
 *
 * The board marks this square so a player can see why every other move is refused (spec 5.4/5.5).
 * chess.js already refuses illegal moves and offers only the escapes; this only makes the reason
 * visible, which is the difference between "the board is broken" and "I am in check".
 */
export function checkedKingSquare(fen: string): Square | null {
  const game = new Chess(fen);
  if (!game.isCheck()) return null;
  const side = game.turn();
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell && cell.type === "k" && cell.color === side) return cell.square as Square;
    }
  }
  return null;
}
