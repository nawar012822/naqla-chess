import test from "node:test";
import assert from "node:assert/strict";
import {
  TIME_PRESETS,
  challengeIsExpired,
  challengeRowFor,
  challengeShownStatus,
  formatDelta,
  formatRating,
  filterByBand,
  friendRequestRow,
  pairFor,
  privacyRow,
  socialMessageKey,
  sortLeaderboard,
  sortProgress,
  timeControlLabel,
} from "../src/features/social/api.ts";
import { matchParamPath, matchRoute, pathForPlayer } from "../src/lib/routes.ts";

test("time controls read like a chess clock", () => {
  assert.equal(timeControlLabel(300_000, 0), "5");
  assert.equal(timeControlLabel(300_000, 2_000), "5+2");
  assert.equal(timeControlLabel(60_000, 0), "1");
  assert.equal(timeControlLabel(1_800_000, 0), "30");
});

test("every preset is inside the online-play table's range", () => {
  for (const preset of TIME_PRESETS) {
    assert.ok(preset.initialMs >= 10_000 && preset.initialMs <= 10_800_000, `${preset.category} initial`);
    assert.ok(preset.incrementMs >= 0 && preset.incrementMs <= 60_000, `${preset.category} increment`);
    assert.ok(["bullet", "blitz", "rapid", "classical"].includes(preset.category));
  }
});

test("a friendship pair is stored in one order whatever the caller passes", () => {
  const first = "11111111-1111-1111-1111-111111111111";
  const second = "22222222-2222-2222-2222-222222222222";
  assert.deepEqual(pairFor(first, second), { user_a: first, user_b: second });
  assert.deepEqual(pairFor(second, first), { user_a: first, user_b: second });
});

test("a request row never carries an empty message", () => {
  assert.deepEqual(friendRequestRow("a", "b"), { from_id: "a", to_id: "b", message: null });
  assert.deepEqual(friendRequestRow("a", "b", "   "), { from_id: "a", to_id: "b", message: null });
  assert.deepEqual(friendRequestRow("a", "b", " يلا نلعب "), { from_id: "a", to_id: "b", message: "يلا نلعب" });
});

test("a challenge row keeps whole milliseconds and drops an empty message", () => {
  const row = challengeRowFor({
    challengerId: "me",
    opponentId: "you",
    category: "blitz",
    initialMs: 300_000.4,
    incrementMs: 2_000,
    rated: true,
    colorChoice: "black",
    message: "",
  });
  assert.equal(row.initial_ms, 300_000);
  assert.equal(row.increment_ms, 2_000);
  assert.equal(row.message, null);
  assert.equal(row.color_choice, "black");
  assert.equal(row.rated, true);
});

test("privacy defaults match the database defaults", () => {
  // Profile visibility moved to the accounts batch (profiles.privacy); the social settings are ours.
  assert.deepEqual(privacyRow("u", {}), {
    user_id: "u",
    allow_challenges: "friends",
    allow_messages: "friends",
  });
  assert.equal(privacyRow("u", { allowChallenges: "nobody" }).allow_challenges, "nobody");
  assert.equal(privacyRow("u", { allowMessages: "anyone" }).allow_messages, "anyone");
});

test("a pending challenge past its window reads as expired, a decided one keeps its result", () => {
  const now = Date.parse("2026-12-05T18:00:00Z");
  assert.equal(challengeIsExpired({ status: "pending", expires_at: "2026-12-05T17:59:00Z" }, now), true);
  assert.equal(challengeIsExpired({ status: "pending", expires_at: "2026-12-05T18:30:00Z" }, now), false);
  assert.equal(challengeIsExpired({ status: "accepted", expires_at: "2026-12-05T17:00:00Z" }, now), false);
  assert.equal(challengeShownStatus({ status: "pending", expires_at: "2026-12-05T17:59:00Z" }, now), "expired");
  assert.equal(challengeShownStatus({ status: "accepted", expires_at: "2026-12-05T17:59:00Z" }, now), "accepted");
});

test("the standings are ordered by rating, then games, then name", () => {
  const rows = [
    { display_name: "ب", rating: "1200.00", games: 3 },
    { display_name: "أ", rating: 1500, games: 1 },
    { display_name: "ج", rating: "1200.00", games: 9 },
  ];
  assert.deepEqual(sortLeaderboard(rows).map((row) => row.display_name), ["أ", "ج", "ب"]);
});

test("the weekly movers are ordered by gain", () => {
  const rows = [
    { delta: "-12", games: 4 },
    { delta: 40, games: 2 },
    { delta: "8", games: 7 },
  ];
  assert.deepEqual(sortProgress(rows).map((row) => Number(row.delta)), [40, 8, -12]);
});

test("ratings print without a fake decimal and never as NaN", () => {
  assert.equal(formatRating("1500.00"), "1500");
  assert.equal(formatRating(1234.56), "1234.6");
  assert.equal(formatRating(null), "—");
  assert.equal(formatRating("not a number"), "—");
  assert.equal(formatDelta("12.4"), "+12");
  assert.equal(formatDelta(-3), "-3");
  assert.equal(formatDelta(0), "0");
});

test("database refusals become messages a player can act on", () => {
  assert.equal(socialMessageKey("blocked"), "social.errBlocked");
  assert.equal(socialMessageKey("friends only"), "social.errFriendsOnly");
  assert.equal(socialMessageKey("this player does not take challenges"), "social.errNoChallenges");
  assert.equal(socialMessageKey("already friends"), "social.errAlreadyFriends");
  assert.equal(socialMessageKey("too many challenges"), "social.errTooManyChallenges");
  assert.equal(socialMessageKey("duplicate key value violates unique constraint"), "social.errDuplicate");
  assert.equal(socialMessageKey("something unexpected"), "social.errGeneric");
});

test("a player address carries the id, and a wrong shape falls through to 404", () => {
  const id = "11111111-1111-1111-1111-111111111111";
  assert.equal(pathForPlayer(id), `/players/${id}`);
  assert.deepEqual(matchParamPath("/players/:id", `/players/${id}`), { id });
  assert.equal(matchParamPath("/players/:id", "/players"), null);
  assert.equal(matchParamPath("/players/:id", `/players/${id}/games`), null);
  assert.equal(matchRoute(`/players/${id}`).route.id, "playerById");
  assert.deepEqual(matchRoute(`/players/${id}`).params, { id });
  assert.equal(matchRoute("/friends").route.id, "friends");
  assert.equal(matchRoute("/leaderboard").route.id, "leaderboard");
  assert.equal(matchRoute("/players").route.id, "notFound");
});

test("the standings level filter keeps only the chosen rating band", () => {
  const rows = [
    { user_id: "a", rating: 900 },
    { user_id: "b", rating: "1200" },
    { user_id: "c", rating: 1599 },
    { user_id: "d", rating: 1600 },
  ];
  assert.deepEqual(filterByBand(rows, "all").map((row) => row.user_id), ["a", "b", "c", "d"]);
  assert.deepEqual(filterByBand(rows, "u1200").map((row) => row.user_id), ["a"]);
  assert.deepEqual(filterByBand(rows, "m1200").map((row) => row.user_id), ["b", "c"]);
  assert.deepEqual(filterByBand(rows, "p1600").map((row) => row.user_id), ["d"]);
  assert.deepEqual(filterByBand([{ user_id: "x" }], "u1200").map((row) => row.user_id), ["x"]);
});
