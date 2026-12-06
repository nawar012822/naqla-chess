import test from "node:test";
import assert from "node:assert/strict";
import { outcomeFor, gameRecord, recentGames, gamesInProgress, opponentId, bestRatings, orderRatings, trainingPlan } from "../src/features/account/dashboard.ts";

const me = "me";
const g = (id, white, black, status, result, ended) => ({ id, white_id: white, black_id: black, status, result, rated: true, time_category: "blitz", created_at: "2026-12-05T10:00:00Z", ended_at: ended ?? null });

test("outcome follows the colour the player had", () => {
  assert.equal(outcomeFor(me, g("1", me, "x", "finished", "white")), "win");
  assert.equal(outcomeFor(me, g("2", me, "x", "finished", "black")), "loss");
  assert.equal(outcomeFor(me, g("3", "x", me, "finished", "black")), "win");
  assert.equal(outcomeFor(me, g("4", "x", me, "finished", "white")), "loss");
  assert.equal(outcomeFor(me, g("5", "x", me, "finished", "draw")), "draw");
});

test("a game that is not finished, has no result, or is not the player's has no outcome", () => {
  assert.equal(outcomeFor(me, g("1", me, "x", "active", null)), null);
  assert.equal(outcomeFor(me, g("2", me, "x", "aborted", "white")), null);
  assert.equal(outcomeFor(me, g("3", "a", "b", "finished", "white")), null);
});

test("the record counts only finished games with a result", () => {
  const games = [g("1", me, "x", "finished", "white"), g("2", "x", me, "finished", "white"), g("3", me, "x", "finished", "draw"), g("4", me, "x", "active", null), g("5", me, "x", "aborted", null)];
  assert.deepEqual(gameRecord(me, games), { wins: 1, losses: 1, draws: 1, played: 3 });
  assert.deepEqual(gameRecord(me, []), { wins: 0, losses: 0, draws: 0, played: 0 });
});

test("recent games are newest first and capped; in progress lists only active games", () => {
  const games = [
    g("old", me, "x", "finished", "white", "2026-12-01T10:00:00Z"),
    g("new", me, "x", "finished", "black", "2026-12-05T10:00:00Z"),
    g("mid", me, "x", "finished", "draw", "2026-12-03T10:00:00Z"),
    g("live", me, "x", "active", null),
  ];
  assert.deepEqual(recentGames(me, games, 2).map((x) => x.id), ["new", "mid"]);
  assert.deepEqual(gamesInProgress(me, games).map((x) => x.id), ["live"]);
  assert.equal(opponentId(me, games[0]), "x");
  assert.equal(opponentId("z", games[0]), null);
});

test("best rating is the higher of history and the current rating, never invented", () => {
  const best = bestRatings([{ category: "blitz", rating: 1480, games: 5 }, { category: "rapid", rating: 1500, games: 1 }], [{ category: "blitz", rating_after: 1520 }, { category: "blitz", rating_after: 1480 }]);
  assert.deepEqual(best, { blitz: 1520, rapid: 1500 });
  assert.deepEqual(bestRatings([], []), {});
});

test("ratings are listed bullet, blitz, rapid, classical", () => {
  assert.deepEqual(orderRatings([{ category: "classical" }, { category: "bullet" }, { category: "rapid" }]).map((r) => r.category), ["bullet", "rapid", "classical"]);
});

test("the training plan adds up the player's own reviews and points at the weakest game", () => {
  const plan = trainingPlan([
    { id: "r1", game_id: "g1", blunders: 2, mistakes: 3, created_at: "2026-12-05T10:00:00Z" },
    { id: "r2", game_id: "g2", blunders: 5, mistakes: 1, created_at: "2026-12-05T11:00:00Z" },
    { id: "r3", game_id: "g3", blunders: null, mistakes: null, created_at: "2026-12-05T12:00:00Z" },
  ]);
  assert.equal(plan.reviews, 3);
  assert.equal(plan.blunders, 7);
  assert.equal(plan.mistakes, 4);
  assert.deepEqual(plan.weakest, { gameId: "g2", blunders: 5 });
});

test("the training plan is empty, and suggests nothing, when the player has no reviews", () => {
  const plan = trainingPlan([]);
  assert.equal(plan.reviews, 0);
  assert.equal(plan.blunders, 0);
  assert.equal(plan.weakest, null);
});
