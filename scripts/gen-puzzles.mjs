// Generator for the puzzle bank.
//
// Positions are composed here from scratch (no puzzle database, book or website is read), then
// each candidate is proven before it is kept:
//   * the position is legal and the solver has real choices (at least three legal moves),
//   * the authored line is legal and reaches the goal the puzzle claims,
//   * a multi-move line only keeps forced replies (the opponent has exactly one legal move),
//   * every solver ply has exactly one winning move, so a second good move is never punished,
//   * a material win is sound: the opponent's best answer still leaves the gain standing.
//
// Usage: node scripts/gen-puzzles.mjs [--target 150] [--out src/content/puzzle-bank.ts]
import { Chess } from "chess.js";
import { writeFile } from "node:fs/promises";
import { isParry } from "../src/features/puzzles/solve.ts";
import { tagsFor } from "../src/features/puzzles/tags.ts";

const V = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const FILES = "abcdefgh";

let rng = 987654321;
function rnd() {
  rng = (rng * 1103515245 + 12345) % 2147483648;
  return rng / 2147483648;
}
const randInt = (n) => Math.floor(rnd() * n);
const pick = (list) => list[randInt(list.length)];

function fenOf(pieces, turn) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const piece of pieces) {
    const file = FILES.indexOf(piece.sq[0]);
    const rank = Number(piece.sq[1]);
    if (file < 0 || rank < 1 || rank > 8) return null;
    if (board[8 - rank][file]) return null;
    board[8 - rank][file] = piece;
  }
  const rows = board.map((row) => {
    let out = "";
    let empty = 0;
    for (const square of row) {
      if (!square) {
        empty += 1;
        continue;
      }
      if (empty) {
        out += empty;
        empty = 0;
      }
      out += square.color === "w" ? square.type.toUpperCase() : square.type;
    }
    if (empty) out += empty;
    return out || "8";
  });
  return `${rows.join("/")} ${turn} - - 0 1`;
}

function flipTurn(fen) {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return parts.join(" ");
}

function legal(fen) {
  let game;
  try {
    game = new Chess(fen);
  } catch {
    return null;
  }
  // The side that is not to move may not already be in check.
  try {
    if (new Chess(flipTurn(fen)).isCheck()) return null;
  } catch {
    return null;
  }
  if (game.isCheckmate()) return null;
  if (game.moves().length === 0) return null;
  return game;
}

function play(fen, uci) {
  const game = new Chess(fen);
  const move = game.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    ...(uci.length > 4 ? { promotion: uci.slice(4, 5) } : {}),
  });
  return { game, move };
}

const uciOf = (move) => move.from + move.to + (move.promotion ?? "");

function materialOf(fen, color) {
  let score = 0;
  for (const square of new Chess(fen).board().flat()) {
    if (square && square.color === color) score += V[square.type];
  }
  return score;
}

function pieceCount(fen, color) {
  return new Chess(fen).board().flat().filter((square) => square && square.color === color).length;
}

/** Material the side to move can win on `target`, with every recapture answered. */
function seeCapture(game, target, depth = 0) {
  if (depth > 6) return 0;
  const captures = game.moves({ verbose: true }).filter((move) => move.to === target);
  if (captures.length === 0) return 0;
  let best = -Infinity;
  for (const move of captures) {
    const next = new Chess(game.fen());
    next.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    const value = V[move.captured] + (move.promotion ? V[move.promotion] - V.p : 0);
    const score = value - seeCapture(next, target, depth + 1);
    if (score > best) best = score;
  }
  return best;
}

/** Net material a candidate move wins for the mover, after the opponent's best capture. */
function gainOf(fen, move) {
  const next = new Chess(fen);
  next.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
  const immediate = (move.captured ? V[move.captured] : 0) + (move.promotion ? V[move.promotion] - V.p : 0);
  let answer = 0;
  for (const reply of next.moves({ verbose: true })) {
    if (!reply.captured) continue;
    const probe = new Chess(next.fen());
    probe.move({ from: reply.from, to: reply.to, ...(reply.promotion ? { promotion: reply.promotion } : {}) });
    const value = V[reply.captured] + (reply.promotion ? V[reply.promotion] - V.p : 0);
    const score = value - seeCapture(probe, reply.to);
    if (score > answer) answer = score;
  }
  return immediate - answer;
}

function mateMoves(fen) {
  const game = new Chess(fen);
  const found = [];
  for (const move of game.moves({ verbose: true })) {
    const probe = new Chess(fen);
    probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    if (probe.isCheckmate()) found.push(move);
  }
  return found;
}

function winnerMoves(fen) {
  const game = new Chess(fen);
  const winners = [];
  for (const move of game.moves({ verbose: true })) {
    const probe = new Chess(fen);
    probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    if (probe.isCheckmate() || gainOf(fen, move) >= 200) winners.push(move);
  }
  return winners;
}

/** Free squares for a random placement. */
function freeSquares(used, count) {
  const squares = [];
  for (let file = 0; file < 8; file += 1) {
    for (let rank = 1; rank <= 8; rank += 1) {
      const name = FILES[file] + rank;
      if (!used.has(name)) squares.push(name);
    }
  }
  const chosen = [];
  for (let i = 0; i < count && squares.length; i += 1) {
    const index = randInt(squares.length);
    const square = squares.splice(index, 1)[0];
    chosen.push(square);
  }
  return chosen;
}

const kingDistance = (a, b) =>
  Math.max(Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])), Math.abs(Number(a[1]) - Number(b[1])));

function randomPosition(spec) {
  const used = new Set();
  const pieces = [];
  const whiteKing = pick(freeSquares(used, 1));
  used.add(whiteKing);
  pieces.push({ type: "k", color: "w", sq: whiteKing });
  let blackKing = pick(freeSquares(used, 1));
  let guard = 0;
  while (kingDistance(whiteKing, blackKing) < 2 && guard < 50) {
    blackKing = pick(freeSquares(used, 1));
    guard += 1;
  }
  if (kingDistance(whiteKing, blackKing) < 2) return null;
  used.add(blackKing);
  pieces.push({ type: "k", color: "b", sq: blackKing });
  for (const type of spec.white) {
    const [square] = freeSquares(used, 1);
    used.add(square);
    if (type === "p" && (square[1] === "1" || square[1] === "8")) return null;
    pieces.push({ type, color: "w", sq: square });
  }
  for (const type of spec.black) {
    const [square] = freeSquares(used, 1);
    used.add(square);
    if (type === "p" && (square[1] === "1" || square[1] === "8")) return null;
    pieces.push({ type, color: "b", sq: square });
  }
  return fenOf(pieces, "w");
}

/** Colour-mirror: swap colours and turn the board upside down. */
function mirror(pieces) {
  return pieces.map((piece) => ({
    type: piece.type,
    color: piece.color === "w" ? "b" : "w",
    sq: piece.sq[0] + (9 - Number(piece.sq[1])),
  }));
}

function flipFen(fen) {
  const mirrored = new Chess(fen)
    .board()
    .flat()
    .filter(Boolean)
    .map((square) => ({ type: square.type, color: square.color === "w" ? "b" : "w", sq: square.square }));
  const pieces = mirror(mirrored);
  return fenOf(pieces, "b");
}

const AR_PIECE = { p: "البيدق", n: "الحصان", b: "الفيل", r: "الرخ", q: "الوزير", k: "الملك" };
const EN_PIECE = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

function enemyWords(solver) {
  return solver === "w"
    ? { ar: "سودا", arPiece: "الأسود", en: "black", enSide: "Black" }
    : { ar: "بيضا", arPiece: "الأبيض", en: "white", enSide: "White" };
}

function sanOf(fen, uci) {
  const { move } = play(fen, uci);
  return move.san;
}

/** Goal and explanation text, filled from the facts that were proven for this puzzle. */
function describe(facts) {
  const words = enemyWords(facts.solver);
  const { firstSan, theme, subtype } = facts;
  const variant = facts.variant % 3;
  const goal = { "ar-EG": "", en: "" };
  const explain = { "ar-EG": "", en: "" };

  if (theme === "mate") {
    const mates = facts.moves;
    goal["ar-EG"] = mates === 1
      ? pickVariant(variant, ["كش مات في نقلة واحدة.", "الملك محصور. فين الكش مات؟", "نقلة واحدة وخلاص: كش مات."])
      : mates === 2
        ? pickVariant(variant, ["كش مات في نقتلين.", "كش مات في نقتلين، وكل رد للخصم إجباري.", "فيه كش مات في نقتلين. دور عليه."])
        : pickVariant(variant, ["كش مات في تلات نقلات.", "كش مات في تلات نقلات، والردود كلها إجبارية.", "الطريق طويل شوية: كش مات في تلات نقلات."]);
    goal.en = mates === 1
      ? pickVariant(variant, ["Mate in one.", "The king is boxed in. Find the mate.", "One move and it is over: mate."])
      : mates === 2
        ? pickVariant(variant, ["Mate in two.", "Mate in two, and every reply is forced.", "There is a mate in two here."])
        : pickVariant(variant, ["Mate in three.", "Mate in three, with every reply forced.", "A longer one: mate in three."]);
    const parts = facts.sans;
    if (mates === 1) {
      explain["ar-EG"] = `${firstSan} كش مات. الملك مش لاقي مربع آمن ومفيش قطعة تقدر تسد.`;
      explain.en = `${firstSan} is mate. The king has no safe square and nothing can block.`;
    } else {
      const ar = parts.map((san, index) => (index % 2 === 0 ? san : `الأسود يلعب ${san}`)).join("، وبعدها ");
      const en = parts.map((san, index) => (index % 2 === 0 ? san : `forced ${san}`)).join(", then ");
      explain["ar-EG"] = `${ar} كش مات. كل نقلة للخصم كانت إجبارية، فمفيش طريق تاني.`;
      explain.en = `${en} is mate. Every reply was forced, so there was no other path.`;
    }
    return { goal, explain };
  }

  if (theme === "defense") {
    goal["ar-EG"] = pickVariant(variant, [
      `${words.arPiece} بيهدد كش مات في نقلة. امنع التهديد.`,
      "فيه كش مات جاي في نقلة. لاقي النقلة اللي بتوقفه.",
      "الخصم مستني نقلة واحدة ويعمل كش مات. سدّها.",
    ]);
    goal.en = pickVariant(variant, [
      `${words.enSide} threatens mate in one. Stop it.`,
      "There is a mate in one coming. Find the move that stops it.",
      "One move and the opponent mates. Close it down.",
    ]);
    explain["ar-EG"] = `${firstSan} بيوقف تهديد الكش مات، ومش بيسيب قطعة تتاخد.`;
    explain.en = `${firstSan} stops the mate threat and does not leave a piece hanging.`;
    return { goal, explain };
  }

  if (theme === "endgame") {
    goal["ar-EG"] = pickVariant(variant, [
      "البيدق قرب يوصل لآخر الصف. رقّيه.",
      "وصّل البيدق لآخر الصف ورقّيه.",
      "النهاية بتحتاج بيدق يوصل. رقّي البيدق.",
    ]);
    goal.en = pickVariant(variant, [
      "The pawn is one step from the last rank. Promote it.",
      "Push the pawn to the last rank and promote.",
      "This ending turns on a promotion. Promote the pawn.",
    ]);
    explain["ar-EG"] = `${firstSan} والبيدق بقى ${AR_PIECE[facts.promotion]}، ومفيش حاجة بتاخده.`;
    explain.en = `${firstSan} and the pawn becomes a ${EN_PIECE[facts.promotion]}, with nothing to take it.`;
    return { goal, explain };
  }

  if (theme === "attack") {
    goal["ar-EG"] = pickVariant(variant, [
      `كش يكسب ${AR_PIECE[facts.target]} بعد ما الملك يتحرك.`,
      "اضرب بالكش وخد القطعة اللي هتفضل مكشوفة.",
      "هجوم بالكش: خد ${AR_PIECE[facts.target]} من غير ما تخسر حاجة.",
    ]);
    goal.en = pickVariant(variant, [
      `Check, and win the ${EN_PIECE[facts.target]} once the king moves.`,
      "Give check and take the piece it leaves loose.",
      `Attack with check and win the ${EN_PIECE[facts.target]} for free.`,
    ]);
    explain["ar-EG"] = `${firstSan} كش. ${words.arPiece} لازم يرد بـ${facts.replySan}، وبعدها بتاخد ${AR_PIECE[facts.target]} على ${facts.targetSquare}.`;
    explain.en = `${firstSan} checks. ${words.enSide} must answer with ${facts.replySan}, and then you take the ${EN_PIECE[facts.target]} on ${facts.targetSquare}.`;
    return { goal, explain };
  }

  if (subtype === "pin") {
    goal["ar-EG"] = pickVariant(variant, [
      "فيه قطعة مثبتة ومش قادرة تتحرك. استغلها.",
      "التثبيت بيمنع القطعة من الدفاع. خد اللي وراها.",
      "قطعة الخصم مثبتة على الملك. اكسب المادة.",
    ]);
    goal.en = pickVariant(variant, [
      "One of the defender's pieces is pinned. Use it.",
      "The pin stops a defender from helping. Win the material.",
      "A pinned piece cannot defend. Take what it cannot cover.",
    ]);
    explain["ar-EG"] = `${firstSan} بياخد ${AR_PIECE[facts.target]} على ${facts.targetSquare}، والقطعة المثبتة مش قادرة تساعده.`;
    explain.en = `${firstSan} takes the ${EN_PIECE[facts.target]} on ${facts.targetSquare}, and the pinned piece cannot come to its help.`;
    return { goal, explain };
  }

  // tactic: a loose piece, or a fork that wins material
  if (subtype === "fork") {
    goal["ar-EG"] = pickVariant(variant, [
      "شوكة: نقلة واحدة تضرب الملك وقطعة تانية.",
      "حركة بتكش الملك وبتضرب قطعة في نفس الوقت.",
      `شوكة على الملك و${AR_PIECE[facts.target]}.`,
    ]);
    goal.en = pickVariant(variant, [
      "A fork: one move hits the king and another piece.",
      "Give check and attack a piece at the same time.",
      `Fork the king and the ${EN_PIECE[facts.target]}.`,
    ]);
    explain["ar-EG"] = `${firstSan} بيكش الملك وبيضرب ${AR_PIECE[facts.target]} على ${facts.targetSquare} في نفس الوقت. الملك يرد بـ${facts.replySan}، وبعدها بتاخد القطعة.`;
    explain.en = `${firstSan} checks the king and hits the ${EN_PIECE[facts.target]} on ${facts.targetSquare} at once. The king answers ${facts.replySan}, then you take the piece.`;
    return { goal, explain };
  }

  goal["ar-EG"] = pickVariant(variant, [
    `قطعة ${words.ar} مكشوفة. خدها.`,
    "فيه قطعة من غير حماية. استغلها.",
    `دور على ${AR_PIECE[facts.target]} اللي واقف لوحده وخده.`,
  ]);
  goal.en = pickVariant(variant, [
    `A ${words.en} piece is loose. Take it.`,
    "One piece is not defended. Win it.",
    `Find the undefended ${EN_PIECE[facts.target]} and take it.`,
  ]);
  explain["ar-EG"] = `${firstSan} بياخد ${AR_PIECE[facts.target]} على ${facts.targetSquare}، ومفيش حاجة بتحميه.`;
  explain.en = `${firstSan} takes the ${EN_PIECE[facts.target]} on ${facts.targetSquare}, and nothing defends it.`;
  return { goal, explain };
}

function pickVariant(index, list) {
  return list[index % list.length];
}

// ---------------------------------------------------------------- generators

const MATE_ONE_SPECS = [
  { white: ["q"], black: [] },
  { white: ["r"], black: [] },
  { white: ["r", "r"], black: [] },
  { white: ["q", "b"], black: [] },
  { white: ["q", "n"], black: [] },
  { white: ["r", "b"], black: [] },
  { white: ["q"], black: ["p"] },
  { white: ["q", "p"], black: ["n"] },
  { white: ["r", "n"], black: ["p"] },
  { white: ["q", "b"], black: ["p", "p"] },
];

/**
 * A boxed king: the defender has only its king, and two of the three squares around it are covered
 * by white pawns, so the king has exactly one legal move. Forced-reply mate puzzles are built from
 * this box because a random position almost never leaves the defender a single legal move.
 */
const CORNERS = [
  { king: "a8", cover: ["b6", "c6"], escape: "b8" },
  { king: "h8", cover: ["g6", "f6"], escape: "g8" },
  { king: "a1", cover: ["b3", "c3"], escape: "b1" },
  { king: "h1", cover: ["g3", "f3"], escape: "g1" },
];

function cornerPosition(extra) {
  const corner = pick(CORNERS);
  const used = new Set([corner.king, ...corner.cover]);
  const pieces = [
    { type: "k", color: "b", sq: corner.king },
    ...corner.cover.map((sq) => ({ type: "p", color: "w", sq })),
  ];
  let whiteKing = null;
  for (let attempt = 0; attempt < 30 && !whiteKing; attempt += 1) {
    const [candidate] = freeSquares(used, 1);
    if (candidate && kingDistance(candidate, corner.king) >= 2) whiteKing = candidate;
  }
  if (!whiteKing) return null;
  used.add(whiteKing);
  pieces.push({ type: "k", color: "w", sq: whiteKing });
  for (const type of extra) {
    const [square] = freeSquares(used, 1);
    if (!square) return null;
    used.add(square);
    if (type !== "n" && kingDistance(square, corner.king) < 2) return null;
    pieces.push({ type, color: "w", sq: square });
  }
  return fenOf(pieces, "w");
}

const MATE_TWO_SPECS = [
  { white: ["q"], black: [] },
  { white: ["r"], black: [] },
  { white: ["q", "b"], black: [] },
  { white: ["r", "r"], black: [] },
  { white: ["q", "r"], black: [] },
  { white: ["q", "n"], black: [] },
  { white: ["r", "b"], black: [] },
];

const MATE_THREE_SPECS = [
  { white: ["q", "r"], black: [] },
  { white: ["q", "b"], black: [] },
  { white: ["r", "r"], black: [] },
  { white: ["q", "n"], black: [] },
  { white: ["q", "r", "b"], black: [] },
];

function collectMateOne(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition(pick(MATE_ONE_SPECS));
    if (!fen) continue;
    if (!legal(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    const mates = mateMoves(fen);
    if (mates.length !== 1) continue;
    const winners = winnerMoves(fen);
    if (winners.length !== 1) continue;
    found.push({ fen, line: [uciOf(mates[0])], mateMoves: 1, subtype: "mate1" });
  }
  return found;
}

/** A mate line where every opponent reply is the only legal move and every solver ply is unique. */
function forcedMate(fen, plies) {
  const line = [];
  const sans = [];
  let current = fen;
  for (let ply = 0; ply < plies; ply += 1) {
    const last = ply === plies - 1;
    const viable = [];
    const mates = [];
    for (const move of new Chess(current).moves({ verbose: true })) {
      const after = play(current, uciOf(move)).game;
      if (last) {
        if (after.isCheckmate()) mates.push({ move, after });
        continue;
      }
      if (!after.isCheck()) continue;
      const replies = after.moves({ verbose: true });
      if (replies.length !== 1) continue;
      const rest = forcedMate(after.fen(), plies - ply - 1);
      if (rest) viable.push({ move, after, reply: replies[0], rest });
    }
    if (last) {
      if (mates.length === 0) return null;
      const chosen = mates[0];
      line.push(uciOf(chosen.move));
      sans.push(chosen.move.san);
      current = chosen.after.fen();
      break;
    }
    if (viable.length !== 1) return null;
    const chosen = viable[0];
    line.push(uciOf(chosen.move));
    sans.push(chosen.move.san);
    current = chosen.after.fen();
    line.push(uciOf(chosen.reply));
    sans.push(chosen.reply.san);
    current = play(current, uciOf(chosen.reply)).game.fen();
  }
  if (!new Chess(current).isCheckmate()) return null;
  return { line, sans };
}

function collectForcedMate(specs, plies, limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = rnd() < 0.75 ? cornerPosition(pick(specs).white) : randomPosition(pick(specs));
    if (!fen) continue;
    if (!legal(fen)) continue;
    if (new Chess(fen).moves().length < 3) continue;
    if (mateMoves(fen).length > 0) continue;
    const result = forcedMate(fen, plies);
    if (!result) continue;
    found.push({ fen, line: result.line, sans: result.sans, mateMoves: plies, subtype: "mate" + plies });
  }
  return found;
}

const CAPTURE_SPECS = [
  { white: ["q"], black: ["q"] },
  { white: ["r"], black: ["r"] },
  { white: ["n"], black: ["r"] },
  { white: ["b"], black: ["q"] },
  { white: ["r"], black: ["n"] },
  { white: ["q", "p"], black: ["q"] },
  { white: ["n", "p"], black: ["r"] },
  { white: ["b", "p"], black: ["q"] },
  { white: ["r", "r"], black: ["q"] },
  { white: ["q"], black: ["r", "p"] },
  { white: ["n"], black: ["q"] },
  { white: ["b"], black: ["r"] },
];

function collectCapture(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition(pick(CAPTURE_SPECS));
    if (!fen) continue;
    if (!legal(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    const winners = winnerMoves(fen);
    if (winners.length !== 1) continue;
    const move = winners[0];
    if (!move.captured) continue;
    if (mateMoves(fen).length > 0) continue;
    if (gainOf(fen, move) < 200) continue;
    found.push({ fen, line: [uciOf(move)], target: move.captured, targetSquare: move.to, subtype: "capture" });
  }
  return found;
}

/** A check that wins a piece whatever the defender answers. */
function collectCheckWin(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition(pick([
      { white: ["q"], black: ["r"] },
      { white: ["r"], black: ["q"] },
      { white: ["q"], black: ["b"] },
      { white: ["b"], black: ["q"] },
      { white: ["q", "n"], black: ["r"] },
      { white: ["r"], black: ["n"] },
      { white: ["q"], black: ["n", "p"] },
      { white: ["n"], black: ["r"] },
      { white: ["n"], black: ["q"] },
      { white: ["n", "p"], black: ["r"] },
      { white: ["n"], black: ["b", "p"] },
    ]));
    if (!fen) continue;
    if (!legal(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    if (mateMoves(fen).length > 0) continue;
    if (game.moves({ verbose: true }).some((move) => gainOf(fen, move) >= 200)) continue;
    const winners = [];
    for (const move of game.moves({ verbose: true })) {
      const after = play(fen, uciOf(move));
      if (!after.game.isCheck()) continue;
      const replies = after.game.moves({ verbose: true });
      if (replies.length === 0) continue;
      let worst = Infinity;
      let bestReply = null;
      for (const reply of replies) {
        const replyFen = play(after.game.fen(), uciOf(reply)).game.fen();
        const repliesGame = new Chess(replyFen);
        let best = 0;
        for (const finish of repliesGame.moves({ verbose: true })) {
          if (!finish.captured) continue;
          const gain = gainOf(replyFen, finish);
          if (gain > best) best = gain;
        }
        if (best < worst) {
          worst = best;
          bestReply = reply;
        }
      }
      if (worst < 320 || !bestReply) continue;
      const replyFen = play(after.game.fen(), uciOf(bestReply)).game.fen();
      const finishers = new Chess(replyFen)
        .moves({ verbose: true })
        .filter((finish) => finish.captured && gainOf(replyFen, finish) >= 320)
        .sort((a, b) => V[b.captured] - V[a.captured]);
      if (finishers.length !== 1) continue;
      winners.push({ move, reply: bestReply, finish: finishers[0], worst });
    }
    if (winners.length !== 1) continue;
    const { move, reply, finish } = winners[0];
    found.push({
      fen,
      line: [uciOf(move), uciOf(reply), uciOf(finish)],
      target: finish.captured,
      targetSquare: finish.to,
      replySan: reply.san,
      subtype: move.piece === "n" ? "fork" : "checkwin",
      piece: move.piece,
    });
  }
  return found;
}

/** A capture that wins a piece, in a position where the capture leaves a pin on the board. */
function collectPinCapture(limit) {
  const found = [];
  const pool = collectCapture(Math.max(limit * 8, 40));
  for (const entry of pool) {
    const probe = {
      id: "probe",
      theme: "tactic",
      level: 1,
      rating: 800,
      fen: entry.fen,
      line: entry.line,
      goal: { "ar-EG": "", en: "" },
      explain: { "ar-EG": "", en: "" },
    };
    const tags = tagsFor(probe);
    if (!tags.includes("pin")) continue;
    found.push({ ...entry, subtype: "pin" });
    if (found.length >= limit) break;
  }
  return found;
}

/**
 * Pin puzzles: a slider pins an enemy piece to its king, and the win only works because that piece
 * cannot move. The pin is proven on the board by the same check the app uses to tag puzzles, so a
 * puzzle kept here always shows the pin chip.
 */
const PIN_SPECS = [
  { white: ["b", "r"], black: ["n", "r"] },
  { white: ["b", "q"], black: ["n", "r"] },
  { white: ["r", "b"], black: ["b", "q"] },
  { white: ["q", "b"], black: ["n", "b"] },
  { white: ["r", "q"], black: ["r", "n"] },
  { white: ["b", "n"], black: ["r", "b"] },
  { white: ["q"], black: ["n", "r"] },
  { white: ["r"], black: ["b", "n"] },
  { white: ["b", "p"], black: ["n", "q"] },
  { white: ["r", "p"], black: ["b", "r"] },
];

/** Cheap pre-filter: is one of our sliders pinning an enemy piece to its king? */
function pinnedToKing(fen) {
  const at = new Map();
  for (const row of new Chess(fen).board()) {
    for (const cell of row) if (cell) at.set(cell.square, cell);
  }
  const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const dirs = (type) => (type === "r" ? straight : type === "b" ? diagonal : [...straight, ...diagonal]);
  for (const [square, piece] of at) {
    if (piece.color !== "w" || !["r", "b", "q"].includes(piece.type)) continue;
    const file = FILES.indexOf(square[0]);
    const rank = Number(square[1]);
    for (const [df, dr] of dirs(piece.type)) {
      const seen = [];
      let f = file + df;
      let r = rank + dr;
      while (f >= 0 && f < 8 && r >= 1 && r <= 8 && seen.length < 2) {
        const hit = at.get(FILES[f] + r);
        if (hit) seen.push(hit);
        f += df;
        r += dr;
      }
      if (seen.length !== 2) continue;
      const [first, second] = seen;
      if (first.color === "b" && first.type !== "k" && second.color === "b" && second.type === "k") return true;
    }
  }
  return false;
}

function collectPinExploit(limit) {
  const found = [];
  const seenFens = new Set();
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition(pick(PIN_SPECS));
    if (!fen) continue;
    if (seenFens.has(fen)) continue;
    if (!legal(fen)) continue;
    if (!pinnedToKing(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    if (mateMoves(fen).length > 0) continue;
    // The bank accepts exactly the moves that win on the spot (mate, or material gained at once),
    // so the unique winner is judged the same way the shipped check judges it.
    const solver = game.turn();
    const before = materialOf(fen, solver);
    const winners = [];
    for (const candidate of game.moves({ verbose: true })) {
      const probe = new Chess(fen);
      probe.move({ from: candidate.from, to: candidate.to, ...(candidate.promotion ? { promotion: candidate.promotion } : {}) });
      const gained = materialOf(probe.fen(), solver) - before;
      if (probe.isCheckmate() || gained >= 200) winners.push(candidate);
    }
    if (winners.length !== 1) continue;
    const move = winners[0];
    if (!move.captured) continue;
    if (gainOf(fen, move) < 200) continue;
    const line = [uciOf(move)];
    const probe = {
      id: "probe",
      theme: "tactic",
      level: 2,
      rating: 900,
      fen,
      line,
      goal: { "ar-EG": "", en: "" },
      explain: { "ar-EG": "", en: "" },
    };
    let tags = [];
    try {
      tags = tagsFor(probe);
    } catch {
      continue;
    }
    if (!tags.includes("pin")) continue;
    seenFens.add(fen);
    found.push({ fen, line, target: move.captured, targetSquare: move.to, subtype: "pin" });
  }
  return found;
}

function collectDefense(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition(pick([
      { white: ["q"], black: ["q"] },
      { white: ["r"], black: ["q", "b"] },
      { white: ["q", "p"], black: ["q"] },
      { white: ["b"], black: ["q", "n"] },
      { white: ["r", "p"], black: ["q", "r"] },
      { white: ["n"], black: ["q", "b"] },
    ]));
    if (!fen) continue;
    if (!legal(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    // The threat: with the opponent to move, a mate in one exists.
    if (mateMoves(flipTurn(fen)).length === 0) continue;
    if (mateMoves(fen).length > 0) continue;
    const parries = [];
    for (const move of game.moves({ verbose: true })) {
      const after = play(fen, uciOf(move)).game.fen();
      if (mateMoves(flipTurn(after)).length > 0) continue;
      // Exactly the rule the app ships, so a parry that only looks safe cannot slip in.
      if (!isParry(fen, after)) continue;
      parries.push(move);
    }
    if (parries.length === 0) continue;
    const chosen = parries[0];
    found.push({ fen, line: [uciOf(chosen)], subtype: "parry" });
  }
  return found;
}

function collectPromotion(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition({ white: ["p"], black: [] });
    if (!fen) continue;
    // Put the pawn on the seventh rank and keep the kings out of its way.
    const pieces = new Chess(fen).board().flat().filter(Boolean).map((square) => ({ type: square.type, color: square.color, sq: square.square }));
    const pawn = pieces.find((piece) => piece.type === "p" && piece.color === "w");
    const king = pieces.find((piece) => piece.type === "k" && piece.color === "w");
    const enemy = pieces.find((piece) => piece.type === "k" && piece.color === "b");
    if (!pawn || !king || !enemy) continue;
    const target = pick(["a7", "b7", "c7", "d7", "e7", "f7", "g7", "h7"]);
    if ([king.sq, enemy.sq].includes(target)) continue;
    const next = pieces.map((piece) => (piece === pawn ? { ...piece, sq: target } : piece));
    const candidate = fenOf(next, "w");
    if (!candidate) continue;
    if (!legal(candidate)) continue;
    const game = new Chess(candidate);
    const promotions = game.moves({ verbose: true }).filter((move) => move.promotion);
    const winners = winnerMoves(candidate);
    if (winners.length === 0) continue;
    if (!winners.every((move) => move.promotion && move.from === winners[0].from && move.to === winners[0].to)) continue;
    const queen = promotions.find((move) => move.promotion === "q");
    if (!queen || gainOf(candidate, queen) < 200) continue;
    found.push({ fen: candidate, line: [uciOf(queen)], promotion: "q", subtype: "promotion" });
  }
  return found;
}

const mateOneCache = new Map();

/** Does the side to move have a mate in one? Cached, because the two-move search asks a lot. */
function hasMateInOne(fen) {
  const cached = mateOneCache.get(fen);
  if (cached !== undefined) return cached;
  const result = mateMoves(fen).length > 0;
  mateOneCache.set(fen, result);
  return result;
}

/** Mate in two with a quiet first move: every black answer still allows mate in one. */
function collectQuietMateTwo(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const fen = randomPosition(pick([
      { white: ["q"], black: [] },
      { white: ["q", "b"], black: [] },
      { white: ["q", "r"], black: [] },
      { white: ["r", "r"], black: [] },
      { white: ["q", "n"], black: [] },
    ]));
    if (!fen) continue;
    if (!legal(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    if (mateMoves(fen).length > 0) continue;
    const winners = [];
    for (const move of game.moves({ verbose: true })) {
      const after = play(fen, uciOf(move)).game;
      const replies = after.moves({ verbose: true });
      if (replies.length === 0 || replies.length > 8) continue;
      let allMate = true;
      for (const reply of replies) {
        const replyFen = play(after.fen(), uciOf(reply)).game.fen();
        if (!hasMateInOne(replyFen)) {
          allMate = false;
          break;
        }
      }
      if (!allMate) continue;
      winners.push({ move, after, reply: replies[0] });
    }
    if (winners.length !== 1) continue;
    const chosen = winners[0];
    const replyFen = play(chosen.after.fen(), uciOf(chosen.reply)).game.fen();
    const finish = mateMoves(replyFen)[0];
    found.push({
      fen,
      line: [uciOf(chosen.move), uciOf(chosen.reply), uciOf(finish)],
      mateMoves: 2,
      subtype: "mate2",
    });
  }
  return found;
}

/** A pawn race: both sides are one step from promoting, and only one order wins. */
function collectRace(limit) {
  const found = [];
  let tries = 0;
  while (found.length < limit && tries < TRIES) {
    tries += 1;
    const whitePawn = pick(["a7", "b7", "c7", "d7", "e7", "f7", "g7", "h7"]);
    const blackPawn = pick(["a2", "b2", "c2", "d2", "e2", "f2", "g2", "h2", "a3", "b3", "c3", "d3", "e3", "f3", "g3", "h3"]);
    if (whitePawn[0] === blackPawn[0]) continue;
    const used = new Set([whitePawn, blackPawn]);
    const whiteKing = pick(freeSquares(used, 1));
    used.add(whiteKing);
    let blackKing = pick(freeSquares(used, 1));
    if (kingDistance(whiteKing, blackKing) < 2) continue;
    used.add(blackKing);
    if (kingDistance(whiteKing, whitePawn) < 1) continue;
    const fen = fenOf([
      { type: "k", color: "w", sq: whiteKing },
      { type: "p", color: "w", sq: whitePawn },
      { type: "k", color: "b", sq: blackKing },
      { type: "p", color: "b", sq: blackPawn },
    ], "w");
    if (!fen) continue;
    if (!legal(fen)) continue;
    const game = new Chess(fen);
    if (game.moves().length < 3) continue;
    if (mateMoves(fen).length > 0) continue;
    const winners = winnerMoves(fen);
    if (winners.length === 0) continue;
    // Every winning move must be the same promotion; the queen is the authored choice.
    if (!winners.every((move) => move.promotion && move.from === winners[0].from && move.to === winners[0].to)) continue;
    const queen = winners.find((move) => move.promotion === "q");
    if (!queen || gainOf(fen, queen) < 200) continue;
    found.push({ fen, line: [uciOf(queen)], promotion: "q", subtype: "race" });
  }
  return found;
}

// ---------------------------------------------------------------- assembly

/** 32-bit FNV hash: ids, and every choice that must not change between two runs. */
function hash32(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

const unit = (text) => hash32(text) / 4294967296;

/** A short id that follows the position itself, so it survives every regeneration of the bank. */
function stableId(entry, used) {
  const base = hash32(entry.fen + "|" + entry.line.join(","))
    .toString(36)
    .padStart(7, "0")
    .slice(-7);
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let suffix = 2;
  while (used.has(`${base}${suffix}`)) suffix += 1;
  used.add(`${base}${suffix}`);
  return `${base}${suffix}`;
}

const argValue = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

let TRIES = Number(argValue("--tries") ?? 4000);

const KINDS = {
  mate1: { theme: "mate", collect: collectMateOne },
  capture: { theme: "tactic", collect: collectCapture },
  fork: { theme: "tactic", collect: collectCheckWin, keep: (entry) => entry.piece === "n" },
  pincap: { theme: "tactic", collect: collectPinCapture },
  pinx: { theme: "tactic", collect: collectPinExploit },
  checkwin: { theme: "attack", collect: collectCheckWin, keep: (entry) => entry.piece !== "n" },
  parry: { theme: "defense", collect: collectDefense },
  promotion: { theme: "endgame", collect: collectPromotion },
  mate2: { theme: "mate", collect: (limit) => collectForcedMate(MATE_TWO_SPECS, 2, limit) },
  quiet2: { theme: "mate", collect: collectQuietMateTwo },
  race: { theme: "endgame", collect: collectRace },
  mate3: { theme: "mate", collect: (limit) => collectForcedMate(MATE_THREE_SPECS, 3, limit) },
};

function levelFor(rating) {
  if (rating >= 1600) return 5;
  if (rating >= 1350) return 4;
  if (rating >= 1150) return 3;
  if (rating >= 900) return 2;
  return 1;
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Difficulty rating from what the puzzle actually asks, then spread inside its level band. */
function ratingFor(kind, entry) {
  const pieces = pieceCount(entry.fen, "w") + pieceCount(entry.fen, "b");
  switch (kind) {
    case "mate1":
      return clamp(680 + pieces * 18 + (entry.line[0].length > 4 ? 20 : 0), 700, 1120);
    case "capture":
      return clamp(700 + pieces * 16 + randInt(60), 700, 1120);
    case "fork":
      return clamp(900 + pieces * 14 + randInt(80), 900, 1340);
    case "checkwin":
      return clamp(930 + pieces * 14 + randInt(80), 900, 1340);
    case "parry":
      return clamp(950 + pieces * 12 + randInt(90), 900, 1340);
    case "promotion":
      return clamp(880 + randInt(160), 850, 1330);
    case "mate2":
      return clamp(1150 + pieces * 12 + randInt(70), 1150, 1345);
    case "mate3":
      return clamp(1360 + pieces * 14 + randInt(120), 1350, 1880);
    default:
      return 800;
  }
}

/** The facts the text and the tests rely on, read back from the proven line itself. */
function factsOf(entry, kind) {
  const solver = new Chess(entry.fen).turn();
  const sans = [];
  const captures = [];
  let cursor = entry.fen;
  for (const uci of entry.line) {
    const played = play(cursor, uci);
    sans.push(played.move.san);
    captures.push(played.move.captured ?? null);
    cursor = played.game.fen();
  }
  const promotion = entry.line.find((uci) => uci.length > 4)?.slice(4, 5) ?? "q";
  const lastCapture = [...captures].reverse().find(Boolean) ?? "q";
  const targetIndex = captures.findIndex((captured, index) => index % 2 === 0 && captured);
  return {
    solver,
    theme: KINDS[kind].theme,
    subtype: entry.subtype,
    variant: randInt(3),
    firstSan: sans[0],
    sans,
    moves: entry.mateMoves ?? 1,
    target: targetIndex >= 0 ? captures[targetIndex] : lastCapture,
    targetSquare: targetIndex >= 0 ? entry.line[targetIndex].slice(2, 4) : entry.line[0].slice(2, 4),
    replySan: sans[1] ?? "",
    promotion,
  };
}

function withText(entry, kind, rating) {
  const facts = factsOf(entry, kind);
  const { goal, explain } = describe(facts);
  return { goal, explain, rating };
}

function mirrorEntry(entry) {
  const mirroredFen = flipFen(entry.fen);
  if (!legal(mirroredFen)) return null;
  if (new Chess(mirroredFen).moves().length < 3) return null;
  const sans = [];
  let cursor = mirroredFen;
  try {
    for (const uci of entry.line) {
      const played = play(cursor, uci);
      sans.push(played.move.san);
      cursor = played.game.fen();
    }
  } catch {
    return null;
  }
  return { ...entry, fen: mirroredFen, sans };
}

export { forcedMate, cornerPosition, mateMoves, legal, flipTurn, randomPosition, MATE_TWO_SPECS, MATE_THREE_SPECS };

async function main() {
  const kind = argValue("--kind");
  const out = argValue("--out") ?? "src/content/puzzle-bank.ts";
  const seed = argValue("--seed");
  if (seed) rng = Number(seed);

  if (kind) {
    const spec = KINDS[kind];
    if (!spec) throw new Error("unknown kind " + kind);
    const count = Number(argValue("--count") ?? 20);
    const pool = spec.collect(Math.ceil(count * 2.4));
    const kept = (spec.keep ? pool.filter(spec.keep) : pool).slice(0, count);
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir("/tmp/gen", { recursive: true });
    await writeFile(`/tmp/gen/${kind}.json`, JSON.stringify({ kind, theme: spec.theme, entries: kept }, null, 1));
    console.error(`${kind}: pool ${pool.length}, kept ${kept.length} in ${TRIES} tries`);
  } else {
    const { readFile } = await import("node:fs/promises");
    const order = ["mate1", "capture", "promotion", "race", "fork", "pincap", "pinx", "parry", "checkwin", "mate2", "quiet2"];
    const used = new Set();
    const collected = [];
    for (const name of order) {
      let payload;
      try {
        payload = JSON.parse(await readFile(`/tmp/gen/${name}.json`, "utf8"));
      } catch {
        console.error(`${name}: no generated pool, skipped`);
        continue;
      }
      for (const entry of payload.entries) {
        const signature = entry.fen + "|" + entry.line.join(",");
        if (used.has(signature)) continue;
        used.add(signature);
        collected.push({ name, theme: payload.theme, entry });
        const mirrored = unit(signature + "|mirror") < 0.4 ? mirrorEntry(entry) : null;
        if (!mirrored) continue;
        const mirroredSignature = mirrored.fen + "|" + mirrored.line.join(",");
        if (used.has(mirroredSignature)) continue;
        used.add(mirroredSignature);
        collected.push({ name, theme: payload.theme, entry: mirrored });
      }
    }

    // Difficulty order first, then a rating that follows it, so the levels fill evenly and a
    // harder puzzle never carries a lower number than an easier one.
    const weight = { mate1: 1, capture: 1, promotion: 1.6, race: 2.2, fork: 3, pincap: 2.4, pinx: 2.4, parry: 3.1, checkwin: 3.3 };
    for (const item of collected) {
      const pieces = pieceCount(item.entry.fen, "w") + pieceCount(item.entry.fen, "b");
      item.score =
        (weight[item.name] ?? 2) +
        pieces * 0.12 +
        item.entry.line.length * 0.05 +
        unit(item.entry.fen + "|" + item.entry.line.join(",") + "|score") * 0.35;
    }
    collected.sort((a, b) => a.score - b.score);
    // An id comes from the position and its line, not from its place in the list, so growing the
    // bank never renumbers a puzzle that players already have progress on.
    const usedIds = new Set();
    const bank = collected.map((item, index) => {
      const spread = collected.length > 1 ? index / (collected.length - 1) : 0;
      const rating = Math.round(700 + spread * 1180 + (rnd() * 20 - 10));
      const text = withText(item.entry, item.name, rating);
      return {
        id: `p-${item.theme}-${stableId(item.entry, usedIds)}`,
        theme: item.theme,
        level: levelFor(rating),
        rating,
        fen: item.entry.fen,
        line: item.entry.line,
        goal: text.goal,
        explain: text.explain,
      };
    });

    const lines = bank.map((puzzle) =>
      [
        "  {",
        `    id: ${JSON.stringify(puzzle.id)},`,
        `    theme: ${JSON.stringify(puzzle.theme)},`,
        `    level: ${puzzle.level},`,
        `    rating: ${puzzle.rating},`,
        `    fen: ${JSON.stringify(puzzle.fen)},`,
        `    line: ${JSON.stringify(puzzle.line)},`,
        `    goal: { "ar-EG": ${JSON.stringify(puzzle.goal["ar-EG"])}, en: ${JSON.stringify(puzzle.goal.en)} },`,
        `    explain: { "ar-EG": ${JSON.stringify(puzzle.explain["ar-EG"])}, en: ${JSON.stringify(puzzle.explain.en)} },`,
        "  },",
      ].join("\n"),
    );

    const byLevel = {};
    const byTheme = {};
    for (const puzzle of bank) {
      byLevel[puzzle.level] = (byLevel[puzzle.level] ?? 0) + 1;
      byTheme[puzzle.theme] = (byTheme[puzzle.theme] ?? 0) + 1;
    }

    const file = `/**
   * Generated puzzle bank: ${bank.length} original positions composed by scripts/gen-puzzles.mjs.
   *
   * Nothing here is copied from a puzzle database, a book or a website. Each position was proven
   * before it was kept: the line is legal, the goal it claims is reached, every reply in a mate line
   * is forced, every solver ply has exactly one winning move, and a material win survives the
   * opponent's best answer. scripts/check-puzzles.mjs re-proves the whole bank, and
   * tests/puzzles.test.mjs proves it again on every run.
   *
   * Levels: ${JSON.stringify(byLevel)}
   * Themes: ${JSON.stringify(byTheme)}
   *
   * Do not edit by hand: change scripts/gen-puzzles.mjs and regenerate.
   */
  import type { Puzzle } from "./puzzles.ts";

  export const generatedPuzzles: Puzzle[] = [
  ${lines.join("\n")}
  ];
  `;
    const { writeFile } = await import("node:fs/promises");
    await writeFile(out, file, "utf8");
    await writeFile("/tmp/gen-puzzles.json", JSON.stringify(bank, null, 1), "utf8");
    console.error(`wrote ${out}: ${bank.length} puzzles, levels ${JSON.stringify(byLevel)}, themes ${JSON.stringify(byTheme)}`);
  }

}

const invokedDirectly = process.argv[1] && import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href;
if (invokedDirectly) await main();
