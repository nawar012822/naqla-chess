import test from "node:test";
import assert from "node:assert/strict";
import { submitMove } from "../src/features/online/submit-move.ts";

const WHITE = "11111111-1111-1111-1111-111111111111";
const BLACK = "22222222-2222-2222-2222-222222222222";

function fakeStore(over = {}) {
  const state = {
    game: {
      id: "game-1", whiteId: WHITE, blackId: BLACK, status: "active", result: null, resultReason: null,
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", turn: "w",
      whiteMs: 300000, blackMs: 300000, incrementMs: 0, ply: 0, lastMoveAt: 1000000, ...over,
    },
    moves: [],
    saves: 0,
  };
  return {
    state,
    loadGame: async () => state.game,
    loadMove: async (_id, ply) => state.moves.find((m) => m.ply === ply) ?? null,
    insertMove: async (row) => { state.moves.push(row); },
    saveGame: async (game) => { state.game = game; state.saves += 1; },
  };
}

test("a legal move is stored and the game row is saved", async () => {
  const store = fakeStore();
  const result = await submitMove(store, { gameId: "game-1", userId: WHITE, uci: "e2e4", now: 1002000 });
  assert.equal(result.status, 200);
  assert.equal(result.body.san, "e4");
  assert.equal(store.state.moves.length, 1);
  assert.equal(store.state.moves[0].clockMs, 298000);
  assert.equal(store.state.game.turn, "b");
});

test("an illegal move is refused with 422 and nothing is written", async () => {
  const store = fakeStore();
  const result = await submitMove(store, { gameId: "game-1", userId: WHITE, uci: "e2e5", now: 1002000 });
  assert.equal(result.status, 422);
  assert.equal(store.state.moves.length, 0);
  assert.equal(store.state.saves, 0);
});

test("the opponent cannot move out of turn", async () => {
  const store = fakeStore();
  const result = await submitMove(store, { gameId: "game-1", userId: BLACK, uci: "e7e5", now: 1002000 });
  assert.equal(result.status, 409);
  assert.equal(result.body.error, "not-your-turn");
});

test("a stranger is refused with 403", async () => {
  const store = fakeStore();
  const result = await submitMove(store, { gameId: "game-1", userId: "33333333-3333-3333-3333-333333333333", uci: "e2e4", now: 1002000 });
  assert.equal(result.status, 403);
});

test("a resent move is answered as a duplicate without a second row", async () => {
  const store = fakeStore();
  await submitMove(store, { gameId: "game-1", userId: WHITE, uci: "e2e4", now: 1002000 });
  const again = await submitMove(store, { gameId: "game-1", userId: WHITE, uci: "e2e4", expectedPly: 0, now: 1003000 });
  assert.equal(again.status, 200);
  assert.equal(again.body.duplicate, true);
  assert.equal(store.state.moves.length, 1);
});

test("a move after the flag falls ends the game and is saved", async () => {
  const store = fakeStore({ lastMoveAt: 1000000 });
  const result = await submitMove(store, { gameId: "game-1", userId: WHITE, uci: "e2e4", now: 1000000 + 300500 });
  assert.equal(result.status, 409);
  assert.equal(result.body.error, "flag-fell");
  assert.equal(store.state.game.status, "finished");
  assert.equal(store.state.game.result, "black");
  assert.equal(store.state.saves, 1);
  assert.equal(store.state.moves.length, 0);
});

test("an unknown game is a 404", async () => {
  const store = fakeStore();
  store.loadGame = async () => null;
  const result = await submitMove(store, { gameId: "nope", userId: WHITE, uci: "e2e4", now: 1002000 });
  assert.equal(result.status, 404);
});
