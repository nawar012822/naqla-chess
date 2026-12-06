import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFLINE_TIME_CONTROLS,
  findTimeControl,
  freshClock,
  remainingFor,
  afterMove,
  handOver,
  flaggedSide,
  formatClock,
} from "../src/features/game/clock.ts";

const rapid = findTimeControl("rapid-10-0");

test("the offline list mirrors the lobby's eight controls", () => {
  assert.deepEqual(
    OFFLINE_TIME_CONTROLS.map((item) => item.label),
    ["1+0", "2+1", "3+2", "5+3", "10+0", "15+10", "30+0", "25+10"],
  );
});

test("an unknown or missing control falls back to the default", () => {
  assert.equal(findTimeControl("nonsense").id, "rapid-10-0");
  assert.equal(findTimeControl(null).id, "rapid-10-0");
  assert.equal(findTimeControl(undefined).id, "rapid-10-0");
});

test("the clock waits for the first move, so reading the settings costs nothing", () => {
  const clock = freshClock(rapid, 1000);
  assert.equal(clock.running, null);
  assert.equal(remainingFor(clock, "w", 1000), 600000);
  assert.equal(remainingFor(clock, "w", 61000), 600000);
  assert.equal(remainingFor(clock, "b", 61000), 600000);
  assert.equal(flaggedSide(clock, 9999999), null);
});

test("the first move starts the other side's clock without charging or adding time", () => {
  const started = afterMove(freshClock(rapid, 0), "w", 5000, 2000);
  assert.equal(started.w, 600000);
  assert.equal(started.running, "b");
  assert.equal(started.startedAt, 5000);
  assert.equal(remainingFor(started, "b", 6000), 599000);
});

test("a move charges the mover, adds the increment and hands over", () => {
  const clock = handOver(freshClock(rapid, 0), "w", 0);
  const after = afterMove(clock, "w", 4000, 2000);
  assert.equal(after.w, 598000);
  assert.equal(after.b, 600000);
  assert.equal(after.running, "b");
  assert.equal(remainingFor(after, "b", 9000), 595000);
});

test("a flag falls only for the side on the move", () => {
  const clock = handOver(freshClock(rapid, 0), "w", 0);
  assert.equal(flaggedSide(clock, 599999), null);
  assert.equal(flaggedSide(clock, 600001), "w");
  const after = afterMove(clock, "w", 3000, 0);
  assert.equal(flaggedSide(after, 3000), null);
});

test("handing over does not charge anyone", () => {
  const clock = afterMove(freshClock(rapid, 0), "w", 3000, 0);
  const handed = handOver(clock, "w", 10000);
  assert.equal(handed.w, clock.w);
  assert.equal(handed.running, "w");
  assert.equal(remainingFor(handed, "w", 12000), clock.w - 2000);
});

test("the display shows tenths under twenty seconds and m:ss above", () => {
  assert.equal(formatClock(600000), "10:00");
  assert.equal(formatClock(65000), "1:05");
  assert.equal(formatClock(12400), "12.4");
  assert.equal(formatClock(0), "0.0");
});
