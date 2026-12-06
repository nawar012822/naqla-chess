import test from "node:test";
import assert from "node:assert/strict";
import { tournamentDraftProblem } from "../src/features/admin/tournamentDraft.ts";

const now = Date.parse("2026-12-06T10:00:00Z");
const good = {
  name: "أرينا نَقْلة",
  startsAt: "2026-12-07T19:00:00.000Z",
  maxPlayers: 16,
  rounds: 5,
  format: "swiss",
  timeControl: "10+0",
  description: "",
};

test("a filled form passes", () => {
  assert.equal(tournamentDraftProblem(good, now), null);
});

test("a short name is refused before the round trip", () => {
  assert.equal(tournamentDraftProblem({ ...good, name: "ab" }, now), "admin.tourNameShort");
  assert.equal(tournamentDraftProblem({ ...good, name: "   " }, now), "admin.tourNameShort");
});

test("a start time in the past is refused", () => {
  assert.equal(tournamentDraftProblem({ ...good, startsAt: "2026-12-05T19:00:00.000Z" }, now), "admin.tourStartsPast");
  assert.equal(tournamentDraftProblem({ ...good, startsAt: "" }, now), "admin.tourStartsPast");
});

test("player and round ranges match the database", () => {
  assert.equal(tournamentDraftProblem({ ...good, maxPlayers: 1 }, now), "admin.tourPlayersRange");
  assert.equal(tournamentDraftProblem({ ...good, maxPlayers: 200 }, now), "admin.tourPlayersRange");
  assert.equal(tournamentDraftProblem({ ...good, rounds: 0 }, now), "admin.tourRoundsRange");
  assert.equal(tournamentDraftProblem({ ...good, rounds: 31 }, now), "admin.tourRoundsRange");
});

test("a knockout needs a power of two", () => {
  assert.equal(tournamentDraftProblem({ ...good, format: "knockout", maxPlayers: 12 }, now), "admin.tourKnockoutPower");
  assert.equal(tournamentDraftProblem({ ...good, format: "knockout", maxPlayers: 8 }, now), null);
});

test("a time control is required", () => {
  assert.equal(tournamentDraftProblem({ ...good, timeControl: "  " }, now), "admin.tourTimeRequired");
});

test("the formats the form offers are exactly the ones the database accepts", async () => {
  const { TOURNAMENT_FORMATS } = await import("../src/features/admin/tournamentDraft.ts");
  // create_tournament and update_tournament both refuse anything outside this list, so an option the
  // form offers that is not here is a button that can only fail. "arena" was exactly that.
  assert.deepEqual([...TOURNAMENT_FORMATS].sort(), ["friendly", "knockout", "round_robin", "swiss"]);
});
