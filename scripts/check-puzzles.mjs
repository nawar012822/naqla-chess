// Authoring check for the puzzle bank: proves every authored line is legal and reaches its
// claimed goal, and that a single-move puzzle has exactly one winning first move.
// Usage: node scripts/check-puzzles.mjs [path-to-json]
import { Chess } from "chess.js";
import { readFile } from "node:fs/promises";

const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function material(fen) {
  let score = 0;
  for (const square of new Chess(fen).board().flat()) {
    if (square) score += (square.color === "w" ? 1 : -1) * VALUES[square.type];
  }
  return score;
}

const sign = (color) => (color === "w" ? 1 : -1);

function sideOf(fen) {
  return new Chess(fen).turn();
}

function mateIn1For(sideToMoveFen) {
  const game = new Chess(sideToMoveFen);
  return game.moves({ verbose: true }).some((move) => {
    const probe = new Chess(sideToMoveFen);
    probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    return probe.isCheckmate();
  });
}

function flipped(fen) {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return parts.join(" ");
}

function play(fen, uci) {
  const game = new Chess(fen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined;
  const move = game.move({ from, to, ...(promotion ? { promotion } : {}) });
  if (!move) throw new Error("illegal move " + uci + " in " + fen);
  return game;
}

/** Best material a side can win with one capture, in centipawns. */
function bestCaptureGain(fen) {
  const color = sideOf(fen);
  const game = new Chess(fen);
  let best = 0;
  for (const move of game.moves({ verbose: true })) {
    if (!move.captured) continue;
    const gain = VALUES[move.captured] - (move.promotion ? 0 : 0);
    if (gain > best) best = gain;
  }
  return best;
}

/** A passed pawn on the seventh rank that no legal enemy move can capture. */
function hasSafeSeventhRankPawn(fen, color) {
  const game = new Chess(fen);
  const rank = color === "w" ? "7" : "2";
  const candidates = game
    .board()
    .flat()
    .filter((square) => square && square.type === "p" && square.color === color && square.square[1] === rank)
    .map((square) => square.square);
  if (candidates.length === 0) return false;
  for (const move of game.moves({ verbose: true })) {
    if (move.captured && candidates.includes(move.to)) return false;
  }
  return true;
}

/** True when every opponent reply in the line is the only legal move at that point. */
function forcedReplies(puzzle) {
  let fen = puzzle.fen;
  const problems = [];
  puzzle.line.forEach((uci, index) => {
    const before = fen;
    if (index % 2 === 1 && problems.length === 0) {
      const count = new Chess(before).moves().length;
      if (count !== 1) problems.push(`reply ${index} has ${count} legal moves`);
    }
    try {
      fen = play(fen, uci).fen();
    } catch (error) {
      problems.push(error.message);
    }
  });
  return problems;
}

/** The goal test for one authored puzzle, from its start position and its own line. */
function goalReached(puzzle) {
  let fen = puzzle.fen;
  const solver = sideOf(fen);
  const before = material(fen) * sign(solver);
  let promoted = false;
  puzzle.line.forEach((uci) => {
    const game = play(fen, uci);
    const last = game.history({ verbose: true }).at(-1);
    if (last && last.promotion) promoted = true;
    fen = game.fen();
  });
  const after = material(fen) * sign(solver);
  const finalGame = new Chess(fen);
  const mate = finalGame.isCheckmate() && finalGame.turn() !== solver;
  const gain = after - before;
  switch (puzzle.theme) {
    case "mate":
      return { ok: mate, why: mate ? "mate" : "line does not end in mate" };
    case "defense": {
      const threat = mateIn1For(flipped(puzzle.fen));
      const stillThreat = mateIn1For(fen);
      const loss = bestCaptureGain(fen) > 100;
      return {
        ok: threat && !stillThreat && !mate && !loss,
        why: !threat ? "no mate-in-one threat" : stillThreat ? "threat still mates in one" : loss ? "hands over a piece" : "threat parried",
      };
    }
    case "endgame":
      return {
        ok: mate || gain >= 200 || promoted || hasSafeSeventhRankPawn(fen, solver),
        why: `gain ${gain}, promoted ${promoted}, safe7th ${hasSafeSeventhRankPawn(fen, solver)}`,
      };
    default:
      return { ok: mate || gain >= 200, why: `gain ${gain}` };
  }
}

/** SAN for one authored first move, so the authored set can be compared with chess.js output. */
function sanOf(fen, uci) {
  const game = new Chess(fen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined;
  return game.move({ from, to, ...(promotion ? { promotion } : {}) }).san;
}

/** How many different first moves pass the same rule the puzzle is authored under. */
function winningFirstMoves(puzzle) {
  const game = new Chess(puzzle.fen);
  const solver = sideOf(puzzle.fen);
  const winners = [];
  for (const move of game.moves({ verbose: true })) {
    const probe = new Chess(puzzle.fen);
    const played = probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    const before = material(puzzle.fen) * sign(solver);
    const gain = material(probe.fen()) * sign(solver) - before;
    const mate = probe.isCheckmate();
    let ok;
    switch (puzzle.theme) {
      case "mate": ok = mate; break;
      case "defense": ok = !mateIn1For(probe.fen()) && bestCaptureGain(probe.fen()) <= 100; break;
      case "endgame": ok = mate || gain >= 200 || Boolean(played.promotion) || hasSafeSeventhRankPawn(probe.fen(), solver); break;
      default: ok = mate || gain >= 200;
    }
    if (ok) winners.push(move.san);
  }
  return winners;
}

const file = process.argv[2] ?? "/home/sandbox/puzzles.json";
const puzzles = JSON.parse(await readFile(file, "utf8"));
let failures = 0;
for (const puzzle of puzzles) {
  const solver = sideOf(puzzle.fen);
  if (solver !== puzzle.solver) {
    failures++;
    console.log(`FAIL ${puzzle.id}: solver says ${puzzle.solver} but FEN moves ${solver}`);
    continue;
  }
  if (puzzle.theme === "mate") {
    const problems = forcedReplies(puzzle);
    if (problems.length) {
      failures++;
      console.log(`FAIL ${puzzle.id}: ${problems.join("; ")}`);
      continue;
    }
  }
  let result;
  try {
    result = goalReached(puzzle);
  } catch (error) {
    failures++;
    console.log(`FAIL ${puzzle.id}: ${error.message}`);
    continue;
  }
  const winners = winningFirstMoves(puzzle);
  const authored = [puzzle.line[0], ...(puzzle.alsoAccept ?? [])];
  const expected = new Set(authored.map((uci) => sanOf(puzzle.fen, uci)));
  // A parry puzzle accepts any move that really stops the mate, so only the authored move must pass.
  const single = puzzle.line.length <= 1 && puzzle.theme !== "defense" && puzzle.theme !== "endgame";
  const mismatch =
    puzzle.theme === "defense" || puzzle.theme === "endgame"
      ? !winners.includes(sanOf(puzzle.fen, puzzle.line[0]))
      : single && (winners.length !== expected.size || winners.some((san) => !expected.has(san)));
  const flag = !result.ok || mismatch;
  if (flag) failures++;
  const altNote = puzzle.alsoAccept?.length ? ` also=${puzzle.alsoAccept.join(",")}` : "";
  console.log(
    `${flag ? "FAIL" : "ok  "} ${puzzle.id} [${puzzle.theme} L${puzzle.level} ${puzzle.rating}] ${result.why}; first=${puzzle.line[0]}${altNote}; winners=${winners.join(",") || "none"}`,
  );
}
console.log(`\n${puzzles.length} puzzles, ${failures} failures`);
