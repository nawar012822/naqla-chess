import test from "node:test";
import assert from "node:assert/strict";
import { hasPendingChallengeTo, planRematch, rematchChallengeInput, rematchColorChoice } from "../src/features/online/rematch.ts";
import { challengeRowFor } from "../src/features/social/api.ts";

const game = { time_category: "blitz", initial_ms: 300000, increment_ms: 0, rated: true };

test("a rematch asks for the colour the player did not have", () => {
  assert.equal(rematchColorChoice("w"), "black");
  assert.equal(rematchColorChoice("b"), "white");
  assert.equal(rematchColorChoice(null), "random");
});

test("a rematch keeps the time control and the rated setting", () => {
  const input = rematchChallengeInput(game, "me", "them", "w");
  assert.equal(input.challengerId, "me");
  assert.equal(input.opponentId, "them");
  assert.equal(input.category, "blitz");
  assert.equal(input.initialMs, 300000);
  assert.equal(input.incrementMs, 0);
  assert.equal(input.rated, true);
  assert.equal(input.colorChoice, "black");
});

test("a casual rematch stays casual and keeps its own clocks", () => {
  const casual = rematchChallengeInput({ ...game, rated: false, initial_ms: 600000, increment_ms: 2000 }, "me", "them", "b");
  assert.equal(casual.rated, false);
  assert.equal(casual.initialMs, 600000);
  assert.equal(casual.incrementMs, 2000);
  assert.equal(casual.colorChoice, "white");
});

test("the row the database receives carries the swapped colour", () => {
  const row = challengeRowFor(rematchChallengeInput(game, "me", "them", "b"));
  assert.equal(row.color_choice, "white");
  assert.equal(row.time_category, "blitz");
  assert.equal(row.initial_ms, 300000);
  assert.equal(row.rated, true);
  assert.equal(row.message, null);
});

test("a second press sees the waiting challenge and does not send another", () => {
  const rows = [
    { status: "accepted", challenger_id: "me", opponent_id: "them" },
    { status: "pending", challenger_id: "me", opponent_id: "them" },
  ];
  assert.equal(hasPendingChallengeTo(rows, "me", "them"), true);
  assert.equal(hasPendingChallengeTo(rows, "me", "other"), false);
  assert.equal(hasPendingChallengeTo([{ status: "declined", challenger_id: "me", opponent_id: "them" }], "me", "them"), false);
  assert.equal(hasPendingChallengeTo([], "me", "them"), false);
});

test("a friend gets the challenge straight away", () => {
  const step = planRematch({ friends: true, incomingRequestId: null, outgoingRequestId: null, blocked: false });
  assert.deepEqual(step, { kind: "challenge" });
});

test("a stranger gets a friend request and the challenge in the same tap", () => {
  const step = planRematch({ friends: false, incomingRequestId: null, outgoingRequestId: null, blocked: false });
  assert.deepEqual(step, { kind: "requestThenChallenge" });
});

test("when they already asked us, the rematch accepts their request first", () => {
  const step = planRematch({ friends: false, incomingRequestId: "req-1", outgoingRequestId: null, blocked: false });
  assert.deepEqual(step, { kind: "acceptThenChallenge", requestId: "req-1" });
});

test("a request of ours that is still waiting does not fire a second one", () => {
  const step = planRematch({ friends: false, incomingRequestId: null, outgoingRequestId: "req-2", blocked: false });
  assert.deepEqual(step, { kind: "waitingOnRequest" });
});

test("a blocked opponent gets nothing", () => {
  const step = planRematch({ friends: true, incomingRequestId: null, outgoingRequestId: null, blocked: true });
  assert.deepEqual(step, { kind: "blocked" });
});
