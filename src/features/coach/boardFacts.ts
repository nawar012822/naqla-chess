import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";

/**
 * Facts about a move, read off the board and nothing else.
 *
 * Every function here answers a question the position itself can answer: what was captured,
 * whether the move gave check, whether a piece is left where the opponent can take it for free,
 * whether a piece now attacks two things at once. Nothing is inferred from the evaluation, and
 * nothing is guessed: if a fact cannot be re-derived from the FEN and the legal moves, it is not
 * returned. The explanation layer is only allowed to say what this file can prove.
 */

export type PieceKind = PieceSymbol;

export type SquareName = Square;

/** The usual piece values, used only to order facts (which piece matters most), never printed as a claim. */
export const PIECE_VALUE: Record<PieceKind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function opposite(color: Color): Color {
  return color === "w" ? "b" : "w";
}

/** The side to move, from a FEN. Anything unreadable counts as White, which is chess.js's default. */
export function sideToMove(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "b" : "w";
}

function chessFrom(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

export function kingSquare(fen: string, color: Color): SquareName | null {
  const chess = chessFrom(fen);
  if (!chess) return null;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === "k" && cell.color === color) return cell.square;
    }
  }
  return null;
}

export function materialFor(fen: string, color: Color): number {
  const chess = chessFrom(fen);
  if (!chess) return 0;
  let total = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color) total += PIECE_VALUE[cell.type];
    }
  }
  return total;
}

export type FreeCapture = {
  square: SquareName;
  piece: PieceKind;
  by: PieceKind;
  /**
   * True when one of the owner's own pieces stands guard over the square and the capture still
   * costs nothing: the guard is pinned, or the recapture is not legal, or the capture is mate.
   * The two cases read differently to a learner, so the fact is kept apart instead of flattened.
   */
  defended: boolean;
};

/**
 * Pieces of `color` that the other side can take without giving anything back.
 *
 * "Without giving anything back" is checked by actually playing the capture and asking whether
 * the owner has any legal capture on that square afterwards. A piece that is attacked but
 * defended, or whose attacker is pinned, is not reported. This is the only definition of
 * "hanging" the explanation is allowed to use.
 */
export function freeCaptures(fen: string, color: Color): FreeCapture[] {
  const chess = chessFrom(fen);
  if (!chess) return [];
  const enemy = opposite(color);
  const found: FreeCapture[] = [];
  const seen = new Set<string>();

  for (const move of chess.moves({ verbose: true })) {
    if (move.color !== enemy || !move.captured || move.captured === "k") continue;
    // En passant takes a pawn that is not standing on the destination square; leave it out
    // rather than describe a capture that does not appear on the board where we say it is.
    if (move.flags.includes("e")) continue;
    if (seen.has(move.to)) continue;
    const target = chess.get(move.to);
    if (!target || target.color !== color) continue;

    const after = chessFrom(fen);
    if (!after) continue;
    try {
      after.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    } catch {
      continue;
    }
    const canRecapture = after.moves({ verbose: true }).some((reply) => reply.to === move.to && Boolean(reply.captured));
    if (canRecapture) continue;
    seen.add(move.to);
    // Someone standing guard over the square is a fact of its own: the piece is defended and the
    // opponent takes it anyway, which is a different lesson from an undefended piece.
    const defended = chess
      .attackers(move.to, color)
      .some((square) => square !== move.to && square !== move.from);
    found.push({ square: move.to, piece: target.type, by: move.piece as PieceKind, defended });
  }

  return found.sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece]);
}

/**
 * True when every square around the king is either off the board or filled by the king's own
 * pieces. It says nothing about attacks: a king that is sealed in is not necessarily in danger,
 * but it is a fact a player can see and act on.
 */
export function kingSealed(fen: string, color: Color): boolean {
  const chess = chessFrom(fen);
  if (!chess) return false;
  const square = kingSquare(fen, color);
  if (!square) return false;
  if (chess.isAttacked(square, opposite(color))) return false;
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  for (let df = -1; df <= 1; df += 1) {
    for (let dr = -1; dr <= 1; dr += 1) {
      if (df === 0 && dr === 0) continue;
      const f = file + df;
      const r = rank + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const cell = chess.get((String.fromCharCode(97 + f) + r) as SquareName);
      if (!cell || cell.color !== color) return false;
    }
  }
  return true;
}

/** A pawn with no enemy pawn ahead of it on its own file or the two beside it. */
export function isPassedPawn(fen: string, square: SquareName, color: Color): boolean {
  const chess = chessFrom(fen);
  if (!chess) return false;
  const piece = chess.get(square);
  if (!piece || piece.type !== "p" || piece.color !== color) return false;
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  const step = color === "w" ? 1 : -1;
  for (let df = -1; df <= 1; df += 1) {
    const f = file + df;
    if (f < 0 || f > 7) continue;
    for (let r = rank + step; r >= 1 && r <= 8; r += step) {
      const other = chess.get((String.fromCharCode(97 + f) + r) as SquareName);
      if (other && other.type === "p" && other.color !== color) return false;
    }
  }
  return true;
}

export type AttackedPiece = { square: SquareName; piece: PieceKind };

/** Enemy pieces the piece standing on `from` attacks, most valuable first. */
export function attacksFrom(fen: string, byColor: Color, from: SquareName): AttackedPiece[] {
  const chess = chessFrom(fen);
  if (!chess) return [];
  const targets: AttackedPiece[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color === byColor) continue;
      if (chess.attackers(cell.square, byColor).includes(from)) targets.push({ square: cell.square, piece: cell.type });
    }
  }
  return targets.sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece]);
}

export type Pin = { square: SquareName; piece: PieceKind; by: SquareName };

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

function sliderFor(direction: readonly [number, number], piece: PieceKind): boolean {
  const diagonal = direction[0] !== 0 && direction[1] !== 0;
  return piece === "q" || (diagonal ? piece === "b" : piece === "r");
}

/** Pieces of the side `pinnedColor` that are pinned to their own king by a slider of the other side. */
export function pinsAgainst(fen: string, pinnedColor: Color): Pin[] {
  const chess = chessFrom(fen);
  if (!chess) return [];
  const king = kingSquare(fen, pinnedColor);
  if (!king) return [];
  const kf = king.charCodeAt(0) - 97;
  const kr = Number(king[1]);
  const found: Pin[] = [];
  const seen = new Set<string>();

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== pinnedColor || cell.type === "k") continue;
      const sf = cell.square.charCodeAt(0) - 97;
      const sr = Number(cell.square[1]);
      for (const direction of DIRECTIONS) {
        // The piece and the king must share the ray.
        const df = sf - kf;
        const dr = sr - kr;
        if (df === 0 && dr === 0) continue;
        const sameRay =
          (direction[0] === 0 && df === 0 && Math.sign(dr) === direction[1]) ||
          (direction[1] === 0 && dr === 0 && Math.sign(df) === direction[0]) ||
          (direction[0] !== 0 && direction[1] !== 0 && Math.abs(df) === Math.abs(dr) && Math.sign(df) === direction[0] && Math.sign(dr) === direction[1]);
        if (!sameRay) continue;

        // Nothing may stand between the king and the pinned piece.
        let blocked = false;
        for (let step = 1; step < Math.max(Math.abs(df), Math.abs(dr)); step += 1) {
          const square = (String.fromCharCode(97 + kf + direction[0] * step) + (kr + direction[1] * step)) as SquareName;
          if (chess.get(square)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        // Beyond the pinned piece, the first piece on the ray must be an enemy slider of this kind.
        let step = Math.max(Math.abs(df), Math.abs(dr)) + 1;
        for (; step < 8; step += 1) {
          const f = kf + direction[0] * step;
          const r = kr + direction[1] * step;
          if (f < 0 || f > 7 || r < 1 || r > 8) break;
          const square = (String.fromCharCode(97 + f) + r) as SquareName;
          const beyond = chess.get(square);
          if (!beyond) continue;
          if (beyond.color !== pinnedColor && sliderFor(direction, beyond.type)) {
            if (!seen.has(cell.square)) {
              seen.add(cell.square);
              found.push({ square: cell.square, piece: cell.type, by: square });
            }
          }
          break;
        }
      }
    }
  }

  return found;
}

export type MoveFacts = {
  san: string;
  color: Color;
  from: SquareName;
  to: SquareName;
  /** The piece that was taken, when the move was a capture. */
  capture: { piece: PieceKind; square: SquareName } | null;
  check: boolean;
  mate: boolean;
  castle: "kingside" | "queenside" | null;
  promotion: PieceKind | null;
  /** Enemy pieces this move attacks with the piece that just moved, when it attacks two or more. */
  fork: AttackedPiece[];
  /** Enemy pieces this move pins with the piece that just moved. */
  pins: Pin[];
  /** The pawn this move left as a passed pawn, when it is one. */
  passedPawn: SquareName | null;
  /** The square of a pawn this move put in the centre (d4/e4/d5/e5). */
  centerPawn: SquareName | null;
  /** A knight or bishop that left its starting square. */
  develops: { piece: PieceKind; square: SquareName } | null;
  /** The mover's king has no square of its own to move to. */
  kingSealed: boolean;
  /** The mover's own pieces the opponent can take for free after this move. */
  hanging: FreeCapture[];
  /** The pieces this move itself left where the opponent can take them for free. */
  newHanging: FreeCapture[];
  /** Pieces that were free before the move and are not free after it. */
  saves: FreeCapture[];
  fenAfter: string;
};

const HOME: Record<Color, Partial<Record<SquareName, PieceKind>>> = {
  w: { b1: "n", c1: "b", f1: "b", g1: "n" },
  b: { b8: "n", c8: "b", f8: "b", g8: "n" },
};

/** Everything that can be proven about one legal move, from the position it was played in. */
export function moveFacts(fenBefore: string, move: { from: string; to: string; promotion?: string }): MoveFacts | null {
  const chess = chessFrom(fenBefore);
  if (!chess) return null;
  const color = chess.turn();
  const legal = chess
    .moves({ verbose: true })
    .find(
      (candidate) =>
        candidate.from === move.from &&
        candidate.to === move.to &&
        // A stored move may not carry its promotion piece; the from/to pair still identifies it.
        ((candidate.promotion ?? "") === (move.promotion ?? "") || (!move.promotion && Boolean(candidate.promotion))),
    );
  if (!legal) return null;

  const freeBefore = freeCaptures(fenBefore, color);
  let played;
  try {
    played = chess.move({ from: legal.from, to: legal.to, ...(legal.promotion ? { promotion: legal.promotion } : {}) });
  } catch {
    return null;
  }
  const fenAfter = chess.fen();

  const capture = legal.captured && !legal.flags.includes("e")
    ? { piece: legal.captured, square: legal.to }
    : null;

  const attacked = attacksFrom(fenAfter, color, played.to);
  const fork = attacked.length >= 2 && (attacked.some((target) => target.piece === "k") || attacked.some((target) => PIECE_VALUE[target.piece] > PIECE_VALUE[played.piece as PieceKind]))
    ? attacked
    : [];

  const pins = pinsAgainst(fenAfter, opposite(color)).filter((pin) => pin.by === played.to);
  const freeAfter = freeCaptures(fenAfter, color);

  const centerSquares = new Set(["d4", "e4", "d5", "e5"]);
  const homePiece = HOME[color][legal.from as SquareName];

  return {
    san: played.san,
    color,
    from: legal.from,
    to: legal.to,
    capture,
    check: chess.isCheck(),
    mate: chess.isCheckmate(),
    castle: legal.flags.includes("k") ? "kingside" : legal.flags.includes("q") ? "queenside" : null,
    promotion: legal.promotion ?? null,
    fork,
    pins,
    passedPawn: played.piece === "p" && isPassedPawn(fenAfter, played.to, color) ? played.to : null,
    centerPawn: played.piece === "p" && centerSquares.has(played.to) ? played.to : null,
    develops: homePiece && homePiece === played.piece && (played.piece === "n" || played.piece === "b") ? { piece: played.piece as PieceKind, square: played.to } : null,
    kingSealed: kingSealed(fenAfter, color),
    hanging: freeAfter,
    newHanging: freeAfter.filter((after) => !freeBefore.some((before) => before.square === after.square)),
    saves: freeBefore.filter((before) => !freeAfter.some((after) => after.square === before.square)),
    fenAfter,
  };
}
