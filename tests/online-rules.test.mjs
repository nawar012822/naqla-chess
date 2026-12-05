import test from "node:test";
import assert from "node:assert/strict";
import { applyDrawAgreement, applyMove, applyResign, applyTimeout, colorOf, remainingMs, timeCategory } from "../src/features/online/rules.ts";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const WHITE = "11111111-1111-1111-1111-111111111111";
const BLACK = "22222222-2222-2222-2222-222222222222";

const game = (over = {}) => ({
  whiteId: WHITE,
  blackId: BLACK,
  status: "active",
  result: null,
  resultReason: null,
  fen: START,
  turn: "w",
  whiteMs: 300000,
  blackMs: 300000,
  incrementMs: 0,
  ply: 0,
  lastMoveAt: 1000000,
  ...over,
});

test("only the player to move may move", () => {
  assert.equal(colorOf(game(), WHITE), "w");
  const wrong = applyMove(game(), { uci: "e2e4", userId: BLACK, now: 1001000 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reason, "not-your-turn");
  const stranger = applyMove(game(), { uci: "e2e4", userId: "33333333-3333-3333-3333-333333333333", now: 1001000 });
  assert.equal(stranger.reason, "not-a-player");
});

test("a legal move advances the ply, flips the turn and charges the clock", () => {
  const result = applyMove(game(), { uci: "e2e4", userId: WHITE, now: 1003000 });
  assert.equal(result.ok, true);
  assert.equal(result.move.san, "e4");
  assert.equal(result.move.ply, 1);
  assert.equal(result.game.turn, "b");
  assert.equal(result.game.whiteMs, 297000);
  assert.equal(result.game.blackMs, 300000);
  assert.equal(result.game.ply, 1);
});

test("an illegal move is refused and leaves the game untouched", () => {
  const before = game();
  const result = applyMove(before, { uci: "e2e5", userId: WHITE, now: 1001000 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "illegal");
  assert.deepEqual(result.game, before);
});

test("a duplicate submission is refused by ply", () => {
  const first = applyMove(game(), { uci: "e2e4", userId: WHITE, now: 1001000 });
  const duplicate = applyMove(first.game, { uci: "e2e4", userId: WHITE, expectedPly: 0, now: 1002000 });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.reason, "out-of-order");
});

test("a move arriving after the flag falls ends the game on time", () => {
  const result = applyMove(game({ lastMoveAt: 1000000 }), { uci: "e2e4", userId: WHITE, now: 1000000 + 300001 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "flag-fell");
  assert.equal(result.game.status, "finished");
  assert.equal(result.game.result, "black");
  assert.equal(result.game.resultReason, "timeout");
});

test("timeout only fires when the clock is really empty", () => {
  const alive = applyTimeout(game(), 1000000 + 299000);
  assert.equal(alive.status, "active");
  const dead = applyTimeout(game(), 1000000 + 300000);
  assert.equal(dead.status, "finished");
  assert.equal(dead.result, "black");
});

test("increment is added after the move", () => {
  const result = applyMove(game({ incrementMs: 3000 }), { uci: "d2d4", userId: WHITE, now: 1010000 });
  assert.equal(result.game.whiteMs, 300000 - 10000 + 3000);
});

test("checkmate finishes the game with the right winner", () => {
  // Fool's mate: after 1. f3 e5 2. g4 it is Black's move and Qh4 is mate.
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
  const result = applyMove(game({ fen, turn: "b", ply: 3 }), { uci: "d8h4", userId: BLACK, now: 1001000 });
  assert.equal(result.ok, true);
  assert.equal(result.game.status, "finished");
  assert.equal(result.game.result, "black");
  assert.equal(result.game.resultReason, "checkmate");
});

test("resignation gives the opponent the win, and a stranger cannot resign the game", () => {
  const resigned = applyResign(game(), BLACK, 1001000);
  assert.equal(resigned.result, "white");
  assert.equal(resigned.resultReason, "resignation");
  const untouched = applyResign(game(), "33333333-3333-3333-3333-333333333333", 1001000);
  assert.equal(untouched.status, "active");
});

test("a draw needs the opponent's offer", () => {
  const refused = applyDrawAgreement(game(), WHITE, false, 1001000);
  assert.equal(refused.status, "active");
  const agreed = applyDrawAgreement(game(), WHITE, true, 1001000);
  assert.equal(agreed.result, "draw");
  assert.equal(agreed.resultReason, "draw_agreed");
});

test("time categories follow the document's four buckets", () => {
  assert.equal(timeCategory(60000, 0), "bullet");
  assert.equal(timeCategory(180000, 0), "blitz");
  assert.equal(timeCategory(300000, 3000), "blitz");
  assert.equal(timeCategory(600000, 0), "rapid");
  assert.equal(timeCategory(1800000, 0), "classical");
});

test("remaining time never goes below zero", () => {
  assert.equal(remainingMs(game(), 1000000 + 999999), 0);
});
