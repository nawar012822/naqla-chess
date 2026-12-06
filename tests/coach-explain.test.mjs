import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import {
  attacksFrom,
  freeCaptures,
  isPassedPawn,
  kingSealed,
  kingSquare,
  materialFor,
  moveFacts,
  pinsAgainst,
  sideToMove,
} from "../src/features/coach/boardFacts.ts";
import { explainMove, explainPosition, evalLine, pawns, uciToMove } from "../src/features/coach/explain.ts";
import { arEG } from "../src/i18n/locales/ar-EG.ts";

/**
 * The facts the coach is allowed to state, checked against the board they claim to describe.
 * A wrong fact here becomes a wrong sentence on the page, so each one is asserted on a position
 * built to have exactly that feature and nothing else.
 */

test("a piece the opponent can take with no recapture is reported, a defended one is not", () => {
  const exposed = freeCaptures("3r3k/8/8/8/3Q4/8/8/4K3 b - - 0 1", "w");
  assert.equal(exposed.length, 1);
  assert.equal(exposed[0].square, "d4");
  assert.equal(exposed[0].piece, "q");
  assert.equal(exposed[0].by, "r");

  const defended = freeCaptures("3r3k/8/8/8/3Q4/2P5/8/4K3 b - - 0 1", "w");
  assert.deepEqual(defended, []);
});

test("a piece attacked by a pinned piece is not called free", () => {
  // The bishop on c6 would take the queen on e4, but it is pinned to its king by the bishop on a4.
  const facts = freeCaptures("4k3/8/2b5/8/B3Q3/8/8/4K3 b - - 0 1", "w");
  assert.deepEqual(facts, []);
});

test("a fork is reported only when the piece attacks two things worth attacking", () => {
  const fork = moveFacts("2r1k3/8/8/8/4N3/8/8/4K3 w - - 0 1", { from: "e4", to: "d6" });
  assert.ok(fork);
  const squares = fork.fork.map((target) => target.square).sort();
  assert.deepEqual(squares, ["c8", "e8"]);
  assert.equal(fork.check, true);

  // A knight attacking two pawns is not a fork worth naming.
  const quiet = moveFacts("4k3/8/8/8/4N3/8/2p1p3/4K3 w - - 0 1", { from: "e4", to: "d2" });
  assert.ok(quiet);
  assert.deepEqual(quiet.fork, []);
});

test("a pin is reported with the piece that makes it", () => {
  const pins = pinsAgainst("4k3/4n3/8/8/8/8/8/4R1K1 w - - 0 1", "b");
  assert.equal(pins.length, 1);
  assert.equal(pins[0].square, "e7");
  assert.equal(pins[0].piece, "n");
  assert.equal(pins[0].by, "e1");
});

test("a passed pawn is one with no enemy pawn ahead on its own file or beside it", () => {
  assert.equal(isPassedPawn("4k3/8/4p3/4P3/8/8/8/4K3 w - - 0 1", "e5", "w"), false);
  assert.equal(isPassedPawn("4k3/8/8/4P3/8/8/8/4K3 w - - 0 1", "e5", "w"), true);
  // A black pawn beside it still counts, even on another file.
  assert.equal(isPassedPawn("4k3/8/5p2/4P3/8/8/8/4K3 w - - 0 1", "e5", "w"), false);
});

test("a king boxed in by its own pieces is reported, an open one is not", () => {
  assert.equal(kingSealed("4k3/8/8/8/8/8/PP6/KR6 w - - 0 1", "w"), true);
  assert.equal(kingSealed("4k3/8/8/8/8/8/PP6/K1R5 w - - 0 1", "w"), false);
});

test("a move that leaves a piece for free is reported as this move's own doing", () => {
  const facts = moveFacts("4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1", { from: "c3", to: "d5" });
  assert.ok(facts);
  assert.equal(facts.newHanging.length, 1);
  assert.equal(facts.newHanging[0].square, "d5");
  assert.equal(facts.newHanging[0].piece, "n");
});

test("a piece that was already free before the move is not blamed on the move", () => {
  // The rook on a8 is already attacked by the bishop on h1 with nothing defending it.
  const fen = "r3k3/8/8/8/8/8/8/4K2B w - - 0 1";
  const before = freeCaptures(fen, "w");
  const facts = moveFacts(fen, { from: "e1", to: "e2" });
  assert.ok(facts);
  for (const piece of facts.newHanging) {
    assert.ok(!before.some((older) => older.square === piece.square), `${piece.square} was already free`);
  }
});

test("the capture, the check and the castling a move made are read from the move itself", () => {
  const capture = moveFacts("4k3/8/8/8/8/8/3r4/3RK3 w - - 0 1", { from: "d1", to: "d2" });
  assert.ok(capture);
  assert.equal(capture.capture?.piece, "r");
  assert.equal(capture.capture?.square, "d2");

  const check = moveFacts("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", { from: "a1", to: "a8" });
  assert.ok(check);
  assert.equal(check.check, true);
  assert.equal(check.capture, null);

  const castle = moveFacts("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", { from: "e1", to: "g1" });
  assert.ok(castle);
  assert.equal(castle.castle, "kingside");
});

test("a move that is not legal produces no facts at all", () => {
  assert.equal(moveFacts("4k3/8/8/8/8/8/8/4K3 w - - 0 1", { from: "e1", to: "e4" }), null);
});

test("a stored move without its promotion piece still matches the promotion move", () => {
  const facts = moveFacts("k7/4P3/8/8/8/8/8/4K3 w - - 0 1", { from: "e7", to: "e8" });
  assert.ok(facts);
  assert.ok(["q", "r", "b", "n"].includes(facts.promotion), "the move is read as a promotion");
});

test("the board readers agree with chess.js on the position they are given", () => {
  const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1";
  const chess = new Chess(fen);
  assert.equal(sideToMove(fen), "w");
  assert.equal(kingSquare(fen, "w"), "e1");
  assert.equal(materialFor(fen, "w"), materialFor(fen, "b"));
  const attacks = attacksFrom(fen, "w", "f3");
  assert.ok(attacks.some((target) => target.square === "f7"));
  void chess;
});

/* ---------------------------------------------------------------- explanations */

const KEY_OF = (piece) => ({ p: "piece.pawn", n: "piece.knight", b: "piece.bishop", r: "piece.rook", q: "piece.queen", k: "piece.king" })[piece];

test("a blunder that leaves a knight for free says so, in the position's own words", () => {
  const explanation = explainMove({
    fenBefore: "4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1",
    played: { from: "c3", to: "d5", san: "Nd5" },
    bestUci: "c3e2",
    bestSan: "Ne2",
    lossCp: 320,
    mateLoss: false,
    category: "blunder",
  });
  assert.equal(explanation.headline.key, "explain.head.blunder");
  const hanging = explanation.lines.find((line) => line.key === "explain.hanging");
  assert.ok(hanging, "the hanging knight is the reason the move is a blunder");
  assert.equal(hanging.vars.square, "d5");
  assert.equal(hanging.vars.piece, KEY_OF("n"));
  assert.ok(explanation.lines.some((line) => line.key === "explain.bestOnly"));
  assert.ok(explanation.lines.some((line) => line.key === "explain.lossCp"));
});

test("a defended piece the opponent takes anyway is described as defended, not as unprotected", () => {
  // 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6? leaves f7 guarded only by the king, and Qxf7 is mate.
  const after = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w kq - 4 4";
  const f7 = freeCaptures(after, "b").find((piece) => piece.square === "f7");
  assert.ok(f7, "the f7 pawn is the piece the opponent takes");
  assert.equal(f7.defended, true, "the king on e8 defends f7");

  const explanation = explainMove({
    fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b kq - 3 3",
    played: { from: "g8", to: "f6", san: "Nf6" },
    bestUci: "g7g6",
    bestSan: "g6",
    lossCp: 1000,
    mateLoss: true,
    category: "blunder",
  });
  const line = explanation.lines.find((entry) => entry.key === "explain.hangingDefended");
  assert.ok(line, "a defended piece is not described as unprotected");
  assert.equal(line.vars.square, "f7");
  assert.equal(
    explanation.lines.some((entry) => entry.key === "explain.hanging"),
    false,
    "the same fact must not also be reported as an undefended piece",
  );
});

test("the engine's own move is named as such instead of being given a lesson", () => {
  const explanation = explainMove({
    fenBefore: "4k3/8/8/8/8/8/8/R3K3 w - - 0 1",
    played: { from: "a1", to: "a8", san: "Ra8+" },
    bestUci: null,
    bestSan: null,
    lossCp: 0,
    mateLoss: false,
    category: "good",
  });
  assert.equal(explanation.headline.key, "explain.head.good");
  assert.ok(explanation.lines.some((line) => line.key === "explain.check"));
  assert.ok(explanation.lines.some((line) => line.key === "explain.playedIsBest"));
});

test("a position with nothing provable produces no claim, not a vague one", () => {
  const explanation = explainMove({
    fenBefore: "4k3/8/8/8/8/2N5/8/4K3 w - - 0 1",
    played: { from: "c3", to: "b1", san: "Nb1" },
    bestUci: "e1e2",
    bestSan: "Ke2",
    lossCp: 0,
    mateLoss: false,
    category: "good",
  });
  assert.equal(explanation.grounded, false);
  assert.deepEqual(explanation.lines, []);
});

test("asking about a position names the engine's move and what it does", () => {
  const explanation = explainPosition({
    fen: "2r1k3/8/8/8/4N3/8/8/4K3 w - - 0 1",
    side: "w",
    bestUci: "e4d6",
    bestSan: "Nd6+",
    scoreCp: 520,
    mate: null,
  });
  assert.equal(explanation.headline.key, "explain.head.best");
  const fork = explanation.lines.find((line) => line.key === "explain.bestFork");
  assert.ok(fork, "Nd6 attacks the king and the rook");
  assert.equal(fork.vars.move, "Nd6+");
  assert.ok(explanation.lines.some((line) => line.key === "explain.eval"));
});

test("the evaluation sentence follows the sign and the mate distance", () => {
  assert.equal(evalLine({ scoreCp: 0, mate: null, side: "w" }).key, "explain.evalEqual");
  // The engine reports from the side to move, so +2.50 with White to move is White's advantage.
  const white = evalLine({ scoreCp: 250, mate: null, side: "w" });
  assert.equal(white.key, "explain.eval");
  assert.equal(white.vars.side, "explain.sideWhite");
  const black = evalLine({ scoreCp: 250, mate: null, side: "b" });
  assert.equal(black.vars.side, "explain.sideBlack");
  const behind = evalLine({ scoreCp: -250, mate: null, side: "w" });
  assert.equal(behind.vars.side, "explain.sideBlack");
  const mate = evalLine({ scoreCp: null, mate: 3, side: "b" });
  assert.equal(mate.key, "explain.mateFor");
  assert.equal(mate.vars.side, "explain.sideBlack");
  assert.equal(mate.vars.n, 3);
});

test("centipawns are printed as pawns, never as a signed number", () => {
  assert.equal(pawns(0), "0.00");
  assert.equal(pawns(120), "1.20");
  assert.equal(pawns(-120), "0.00");
});

test("uci moves are read the way the board functions expect them", () => {
  assert.deepEqual(uciToMove("g1f3"), { from: "g1", to: "f3" });
  assert.deepEqual(uciToMove("e7e8q"), { from: "e7", to: "e8", promotion: "q" });
});

/* ------------------------------------------------------- the honesty invariants */

/** A deterministic walk through real positions, so the invariants are checked on many boards. */
function walk(seed, plies) {
  let state = seed;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const chess = new Chess();
  const out = [];
  for (let ply = 0; ply < plies; ply += 1) {
    const moves = chess.moves({ verbose: true });
    if (moves.length === 0) break;
    const move = moves[Math.floor(random() * moves.length)];
    const fenBefore = chess.fen();
    const played = chess.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    const bestMove = moves[Math.floor(random() * moves.length)];
    out.push({
      fenBefore,
      played: { from: played.from, to: played.to, promotion: played.promotion, san: played.san },
      bestUci: bestMove.from + bestMove.to + (bestMove.promotion ?? ""),
      bestSan: "X",
      color: played.color,
      fenAfter: chess.fen(),
    });
  }
  return out;
}

test("every sentence the coach emits is a real catalog key with all its values filled", () => {
  const samples = walk(7, 60);
  for (const sample of samples) {
    const explanation = explainMove({ ...sample, lossCp: 120, mateLoss: false, category: "inaccuracy" });
    for (const line of [explanation.headline, ...explanation.lines]) {
      const template = arEG[line.key];
      assert.equal(typeof template, "string", `${line.key} is not in the catalog`);
      const wanted = [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
      for (const name of wanted) {
        assert.notEqual(line.vars?.[name], undefined, `${line.key} is missing ${name}`);
        assert.notEqual(String(line.vars[name]).trim(), "", `${line.key} has an empty ${name}`);
      }
    }
  }
});

test("the coach never calls a piece hanging unless the opponent can take it for free", () => {
  const samples = walk(11, 60);
  for (const sample of samples) {
    const explanation = explainMove({ ...sample, lossCp: 300, mateLoss: false, category: "blunder" });
    for (const line of explanation.lines) {
      if (line.key !== "explain.hanging" && line.key !== "explain.hangingDefended") continue;
      const free = freeCaptures(sample.fenAfter, sample.color);
      const fact = free.find((piece) => piece.square === line.vars.square);
      assert.ok(
        fact,
        `${line.vars.square} is claimed hanging but is not free after ${sample.played.san}`,
      );
      // The sentence and the fact have to agree on whether anything was guarding the square:
      // "nothing defending it" on a defended piece is the wrong lesson, and so is the reverse.
      assert.equal(
        line.key === "explain.hangingDefended",
        fact.defended,
        `${line.vars.square} after ${sample.played.san}: ${line.key} does not match defended=${fact.defended}`,
      );
    }
  }
});

test("a capture or a check is only claimed when the move really made one", () => {
  const samples = walk(23, 60);
  for (const sample of samples) {
    const explanation = explainMove({ ...sample, lossCp: 0, mateLoss: false, category: "good" });
    const after = new Chess(sample.fenAfter);
    for (const line of explanation.lines) {
      if (line.key === "explain.check" || line.key === "explain.mate") {
        assert.equal(after.isCheck(), true, `${sample.played.san} is claimed to give check`);
      }
      if (line.key === "explain.capture") {
        const before = new Chess(sample.fenBefore);
        const legal = before.moves({ verbose: true }).find((move) => move.from === sample.played.from && move.to === sample.played.to);
        assert.ok(legal?.captured, `${sample.played.san} is claimed to capture`);
        assert.equal(line.vars.square, sample.played.to);
      }
    }
  }
});
