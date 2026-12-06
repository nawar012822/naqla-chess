import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { boardStateView, endReason, pgnResultOf } from "../src/features/game/board-state.ts";
import { checkedKingSquare } from "../src/features/game/check.ts";

const START = new Chess();

function after(moves) {
  const game = new Chess();
  for (const move of moves) game.move(move);
  return game;
}

function view(game, extra = {}) {
  return boardStateView({ game: typeof game === "string" ? new Chess(game) : game, mode: "computer", playerColor: "w", engineThinking: false, flagged: null, ...extra });
}

test("a game against the computer says whose turn it is in words", () => {
  const mine = view(new Chess());
  assert.equal(mine.phase, "yourTurn");
  assert.equal(mine.labelKey, "play.stateYourTurn");
  assert.equal(mine.tone, "active");

  // After White's first move the engine is to move: the board must not still say "your turn".
  const theirs = view(after(["e4"]));
  assert.equal(theirs.phase, "opponentTurn");
  assert.equal(theirs.labelKey, "play.stateOpponentTurn");

  const thinking = view(after(["e4"]), { engineThinking: true });
  assert.equal(thinking.phase, "thinking");
  assert.equal(thinking.labelKey, "play.computerThinking");
});

test("the same position reads the other way when the person plays Black", () => {
  const black = view(after(["e4"]), { playerColor: "b", engineThinking: true });
  assert.equal(black.phase, "yourTurn");
  assert.equal(black.labelKey, "play.stateYourTurn");
});

test("two people at one board get the side to move named, never a colour alone", () => {
  const white = view(new Chess(), { mode: "local" });
  assert.equal(white.phase, "turn");
  assert.equal(white.labelKey, "play.turnTemplate");
  assert.equal(white.labelSide, "w");
  const black = view(after(["e4"]), { mode: "local" });
  assert.equal(black.labelSide, "b");
});

test("check is a state of its own and names the king that is attacked", () => {
  const position = after(["a3", "Nc6", "a4", "e6", "d3", "Bb4+"]);
  const mine = view(position);
  assert.equal(mine.phase, "check");
  assert.equal(mine.tone, "check");
  assert.equal(mine.checkedSide, "w");
  assert.equal(mine.labelKey, "play.checkYours");

  // The opponent's king in check is stated from the person's side of the board.
  const theirs = view(position, { playerColor: "b" });
  assert.equal(theirs.labelKey, "play.checkOn");
  assert.equal(theirs.labelSide, "w");
});

test("the checked king's square is the square the board marks", () => {
  const position = after(["a3", "Nc6", "a4", "e6", "d3", "Bb4+"]);
  assert.equal(checkedKingSquare(position.fen()), "e1");
  assert.equal(checkedKingSquare(new Chess().fen()), null);
});

test("checkmate ends the game in words, from the person's side", () => {
  const mated = after(["f3", "e5", "g4", "Qh4#"]);
  const loser = view(mated);
  assert.equal(loser.phase, "finished");
  assert.equal(loser.tone, "ended");
  assert.equal(loser.resultKey, "play.youLost");
  assert.equal(loser.reasonKey, "play.checkmate");
  assert.equal(loser.outcome, "loss");
  assert.equal(loser.winner, "b");

  const winner = view(mated, { playerColor: "b" });
  assert.equal(winner.resultKey, "play.youWon");
  assert.equal(winner.outcome, "win");
  assert.equal(pgnResultOf(winner), "0-1");
});

test("a finished two-player game names the winning side", () => {
  const mated = after(["f3", "e5", "g4", "Qh4#"]);
  const local = view(mated, { mode: "local" });
  assert.equal(local.resultKey, "play.blackWins");
  assert.equal(local.outcome, null);
});

test("a fallen flag ends the game as a loss for the side that ran out", () => {
  const flagged = view(new Chess(), { flagged: "w" });
  assert.equal(flagged.phase, "finished");
  assert.equal(flagged.reasonKey, "play.byTime");
  assert.equal(flagged.resultKey, "play.youLost");
  assert.equal(flagged.winner, "b");
});

test("every draw says why it is a draw", () => {
  const cases = [
    ["7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", "play.byStalemate"],
    ["8/8/8/4k3/8/8/8/4K3 w - - 0 1", "play.byInsufficient"],
    ["8/8/8/3k4/8/8/3PK3/8 w - - 100 60", "play.byFifty"],
    [after(["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]), "play.byRepetition"],
  ];
  for (const [position, reason] of cases) {
    const state = view(position);
    assert.equal(state.phase, "finished", reason);
    assert.equal(state.draw, true, reason);
    assert.equal(state.outcome, "draw", reason);
    assert.equal(state.resultKey, "play.draw", reason);
    assert.equal(state.reasonKey, reason);
    assert.equal(pgnResultOf(state), "1/2-1/2", reason);
  }
});

test("an unfinished game has no result and no reason", () => {
  const state = view(after(["e4", "e5"]));
  assert.equal(state.resultKey, null);
  assert.equal(state.reasonKey, null);
  assert.equal(pgnResultOf(state), "*");
});

test("the end reason comes from the position, not from a stored string", () => {
  const game = new Chess();
  for (const move of ["f3", "e5", "g4", "Qh4#"]) game.move(move);
  assert.deepEqual(endReason(game, null), { reasonKey: "play.checkmate", winner: "b", draw: false });
  assert.deepEqual(endReason(new Chess(), "b"), { reasonKey: "play.byTime", winner: "w", draw: false });
});
