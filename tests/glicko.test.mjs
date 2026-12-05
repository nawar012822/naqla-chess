import test from "node:test";
import assert from "node:assert/strict";
import { cappedRating, inflateDeviation, kFactorFor, roundRating, updateRating } from "../src/features/online/glicko.ts";

const base = { rating: 1500, deviation: 200, volatility: 0.06 };

test("a win against an equal player raises the rating and lowers the deviation", () => {
  const after = updateRating(base, base, "win");
  assert.ok(after.rating > 1500);
  assert.ok(after.rating < 1600);
  assert.ok(after.deviation < base.deviation);
});

test("a loss lowers the rating", () => {
  const after = updateRating(base, base, "loss");
  assert.ok(after.rating < 1500);
});

test("a draw moves the rating very little", () => {
  const after = updateRating(base, base, "draw");
  assert.ok(Math.abs(after.rating - 1500) < 1);
});

test("beating a much stronger player gains more than beating a weaker one", () => {
  const strong = { rating: 2000, deviation: 200, volatility: 0.06 };
  const weak = { rating: 1000, deviation: 200, volatility: 0.06 };
  const beatStrong = updateRating(base, strong, "win");
  const beatWeak = updateRating(base, weak, "win");
  assert.ok(beatStrong.rating - 1500 > beatWeak.rating - 1500);
});

test("a settled player moves less than an uncertain one", () => {
  const settled = { rating: 1500, deviation: 60, volatility: 0.06 };
  const uncertain = { rating: 1500, deviation: 300, volatility: 0.06 };
  const settledAfter = updateRating(settled, base, "win");
  const uncertainAfter = updateRating(uncertain, base, "win");
  assert.ok(uncertainAfter.rating - 1500 > settledAfter.rating - 1500);
});

test("the deviation never falls below zero and a break increases it", () => {
  const after = updateRating(base, base, "win");
  assert.ok(after.deviation > 0);
  const rested = inflateDeviation(after, 5);
  assert.ok(rested.deviation > after.deviation);
  assert.equal(rested.rating, after.rating);
});

test("ratings are rounded to two decimals for storage", () => {
  assert.equal(roundRating(1512.3456), 1512.35);
});

test("the provisional cap keeps a first-game swing readable", () => {
  assert.equal(kFactorFor(0), 40);
  assert.equal(kFactorFor(19), 40);
  assert.equal(kFactorFor(20), 20);
  assert.equal(kFactorFor(49), 20);
  assert.equal(kFactorFor(50), 10);

  const newPlayer = updateRating({ rating: 1200, deviation: 350, volatility: 0.06 }, { rating: 1200, deviation: 350, volatility: 0.06 }, "win");
  assert.ok(newPlayer.rating > 1350, "Glicko-2 alone moves a brand-new rating by a lot");
  assert.equal(cappedRating(1200, newPlayer.rating, 0), 1240);
  assert.equal(cappedRating(1200, 900, 30), 1180);
  assert.equal(cappedRating(1500, 1503.456, 60), 1503.46);
});
