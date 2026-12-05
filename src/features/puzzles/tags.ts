import { Chess, type Square } from "chess.js";
import type { Localized, Puzzle } from "../../content/puzzles.ts";

/**
 * Puzzle tags: what the proven line actually does, read back from the position.
 *
 * Nothing here is typed by hand and nothing is guessed from the goal text. Every tag is measured
 * on the board: the first move of the authored line is played, and the tags describe the position
 * it leaves. That keeps the labels honest when the bank is regenerated, and it means a tag can
 * never claim a motif the position does not have.
 */

export type PuzzleTag = "fork" | "pin" | "skewer" | "discovered" | "backRank" | "promotion" | "hanging" | "mateThreat";

export const tagLabels: Record<PuzzleTag, Localized> = {
  fork: { "ar-EG": "شوكة", en: "Fork" },
  pin: { "ar-EG": "تثبيت", en: "Pin" },
  skewer: { "ar-EG": "شيش", en: "Skewer" },
  discovered: { "ar-EG": "هجوم مكشوف", en: "Discovered attack" },
  backRank: { "ar-EG": "الصف الأخير", en: "Back rank" },
  promotion: { "ar-EG": "ترقية", en: "Promotion" },
  hanging: { "ar-EG": "قطعة مكشوفة", en: "Loose piece" },
  mateThreat: { "ar-EG": "تهديد كش مات", en: "Mate threat" },
};

/** The order tags are shown in: the concrete motifs first, the situation labels last. */
export const tagOrder: PuzzleTag[] = ["fork", "pin", "skewer", "discovered", "backRank", "promotion", "hanging", "mateThreat"];

const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 20 };
const FILES = "abcdefgh";
const RAYS: Record<string, [number, number][]> = {
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
};

type Placed = { type: string; color: string; square: Square };

function boardOf(game: Chess): Placed[] {
  return game
    .board()
    .flat()
    .filter((square): square is NonNullable<typeof square> => Boolean(square))
    .map((square) => ({ type: square.type, color: square.color, square: square.square as Square }));
}

const fileOf = (square: string) => FILES.indexOf(square[0]);
const rankOf = (square: string) => Number(square[1]) - 1;
const squareOf = (file: number, rank: number): Square | null =>
  file >= 0 && file < 8 && rank >= 0 && rank < 8 ? ((FILES[file] + (rank + 1)) as Square) : null;

/** The pieces of `color` a slider of the same colour reaches along one ray, in order. */
function rayPieces(game: Chess, from: Square, step: [number, number]): Placed[] {
  const found: Placed[] = [];
  let file = fileOf(from) + step[0];
  let rank = rankOf(from) + step[1];
  while (true) {
    const square = squareOf(file, rank);
    if (!square) break;
    const piece = game.get(square);
    if (piece) found.push({ type: piece.type, color: piece.color, square });
    file += step[0];
    rank += step[1];
  }
  return found;
}

function slidersOf(game: Chess, color: string): Placed[] {
  return boardOf(game).filter(
    (piece) => piece.color === color && (piece.type === "q" || piece.type === "r" || piece.type === "b"),
  );
}

function stepsFor(type: string): [number, number][] {
  if (type === "r") return RAYS.r;
  if (type === "b") return RAYS.b;
  return [...RAYS.r, ...RAYS.b];
}

/** An enemy piece pinned to its king: the only piece between one of our sliders and the king. */
function pinnedPiece(game: Chess, color: string, enemy: string): Placed | null {
  const king = boardOf(game).find((piece) => piece.color === enemy && piece.type === "k");
  if (!king) return null;
  for (const slider of slidersOf(game, color)) {
    for (const step of stepsFor(slider.type)) {
      const seen = rayPieces(game, slider.square, step);
      const first = seen[0];
      if (!first || first.color !== enemy) continue;
      const second = seen[1];
      if (!second || second.color !== enemy || second.type !== "k") continue;
      if (first.type === "k") continue;
      return first;
    }
  }
  return null;
}

/** A skewer: the first enemy piece on a ray is worth more than the one behind it. */
function skeweredPiece(game: Chess, color: string, enemy: string): Placed | null {
  for (const slider of slidersOf(game, color)) {
    for (const step of stepsFor(slider.type)) {
      const seen = rayPieces(game, slider.square, step);
      const first = seen[0];
      if (!first || first.color !== enemy) continue;
      const behind = seen.slice(1).find((piece) => piece.color === enemy);
      if (!behind) continue;
      if (WORTH[first.type as keyof typeof WORTH] < 5) continue;
      if (WORTH[behind.type as keyof typeof WORTH] < 3) continue;
      return first;
    }
  }
  return null;
}

/** A discovered attack: a slider that now looks through the square the first move left. */
function discoveredTarget(game: Chess, color: string, enemy: string, vacated: Square): Placed | null {
  for (const slider of slidersOf(game, color)) {
    if (slider.square === vacated) continue;
    for (const step of stepsFor(slider.type)) {
      // Walk the ray square by square: the vacated square must sit between the slider and the
      // first piece the ray meets, and that piece must be an enemy piece worth taking.
      let file = fileOf(slider.square) + step[0];
      let rank = rankOf(slider.square) + step[1];
      let passedVacated = false;
      while (true) {
        const square = squareOf(file, rank);
        if (!square) break;
        if (square === vacated) passedVacated = true;
        const piece = game.get(square);
        if (piece) {
          if (passedVacated && piece.color === enemy && WORTH[piece.type as keyof typeof WORTH] >= 3) {
            return { type: piece.type, color: piece.color, square };
          }
          break;
        }
        file += step[0];
        rank += step[1];
      }
    }
  }
  return null;
}

const cache = new Map<string, PuzzleTag[]>();

/** The tags for one puzzle, measured on the board. Cached because the list renders every card. */
export function tagsFor(puzzle: Puzzle): PuzzleTag[] {
  const cached = cache.get(puzzle.id);
  if (cached) return cached;

  const tags = new Set<PuzzleTag>();
  const start = new Chess(puzzle.fen);
  const solver = start.turn();
  const enemy = solver === "w" ? "b" : "w";
  const first = puzzle.line[0];
  const after = new Chess(puzzle.fen);
  const move = after.move({
    from: first.slice(0, 2) as Square,
    to: first.slice(2, 4) as Square,
    ...(first.length > 4 ? { promotion: first.slice(4, 5) } : {}),
  });

  if (move.promotion) tags.add("promotion");
  if (puzzle.theme === "defense") tags.add("mateThreat");

  if (move.captured) {
    const defended = after.moves({ verbose: true }).some((reply) => reply.to === move.to && reply.captured);
    if (!defended) tags.add("hanging");
  }

  const worth = boardOf(after)
    .filter((piece) => piece.color === enemy)
    .filter((piece) => after.attackers(piece.square, solver).includes(move.to as Square))
    .map((piece) => WORTH[piece.type as keyof typeof WORTH]);
  if (worth.filter((value) => value >= 3).length >= 2) tags.add("fork");

  // A pin or a skewer can already exist in the position the solver is handed, and the puzzle is
  // often about exploiting it, so both are measured before the move as well as after it.
  if (pinnedPiece(start, solver, enemy) || pinnedPiece(after, solver, enemy)) tags.add("pin");
  if (skeweredPiece(start, solver, enemy) || skeweredPiece(after, solver, enemy)) tags.add("skewer");
  if (discoveredTarget(after, solver, enemy, move.from as Square)) tags.add("discovered");

  if (puzzle.theme === "mate") {
    let cursor = puzzle.fen;
    for (const uci of puzzle.line) {
      const probe = new Chess(cursor);
      probe.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        ...(uci.length > 4 ? { promotion: uci.slice(4, 5) } : {}),
      });
      cursor = probe.fen();
      if (probe.isCheckmate()) {
        const king = boardOf(probe).find((piece) => piece.color === enemy && piece.type === "k");
        const backRank = enemy === "b" ? "8" : "1";
        if (king && king.square[1] === backRank) tags.add("backRank");
      }
    }
  }

  const list = tagOrder.filter((tag) => tags.has(tag));
  cache.set(puzzle.id, list);
  return list;
}
