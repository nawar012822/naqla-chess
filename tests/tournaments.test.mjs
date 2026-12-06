import test from "node:test";
import assert from "node:assert/strict";
import { startsInText } from "../src/features/tournaments/countdown.ts";
import { registrationState, tournamentErrorCode } from "../src/features/tournaments/api.ts";

function row(overrides = {}) {
  const now = Date.now();
  return {
    id: "t1",
    name: "بطولة",
    description: null,
    format: "swiss",
    time_control: "10+0",
    max_players: 8,
    rounds_planned: 4,
    registration_opens_at: new Date(now - 60_000).toISOString(),
    starts_at: new Date(now + 3_600_000).toISOString(),
    status: "published",
    cancel_reason: null,
    players: 3,
    my_entry: null,
    can_manage: false,
    created_at: new Date(now).toISOString(),
    ...overrides,
  };
}

test("registration is open while it is published, once the window opens, with room", () => {
  assert.equal(registrationState(row(), true), "open");
  assert.equal(registrationState(row(), false), "signIn");
  assert.equal(registrationState(row({ players: 8 }), true), "full");
  assert.equal(registrationState(row({ players: 8 }), false), "full", "a full field is full for visitors too");
  assert.equal(registrationState(row({ registration_opens_at: new Date(Date.now() + 60_000).toISOString() }), true), "notOpen");
  assert.equal(
    registrationState(row({ starts_at: new Date(Date.now() - 60_000).toISOString() }), true),
    "open",
    "a published tournament past its start time still takes players until it actually starts",
  );
  assert.equal(registrationState(row({ status: "running" }), true), "closed");
  assert.equal(registrationState(row({ status: "finished" }), true), "closed");
  assert.equal(registrationState(row({ status: "canceled" }), true), "closed");
});

test("an entry the person already holds wins over the clock", () => {
  assert.equal(registrationState(row({ my_entry: "registered", players: 8 }), true), "registered");
  assert.equal(registrationState(row({ my_entry: "removed" }), true), "removed");
  assert.equal(registrationState(row({ my_entry: "withdrawn" }), true), "open");
});

test("database messages turn into the codes the page translates", () => {
  assert.equal(tournamentErrorCode("permission denied for function register_for_tournament"), "notSignedIn");
  assert.equal(tournamentErrorCode("sign in first"), "notSignedIn");
  assert.equal(tournamentErrorCode("only the owner and admins can create tournaments"), "forbidden");
  assert.equal(tournamentErrorCode("only the organizer can cancel this tournament"), "forbidden");
  assert.equal(tournamentErrorCode("suspended accounts cannot register"), "suspended");
  assert.equal(tournamentErrorCode("tournament is full"), "full");
  assert.equal(tournamentErrorCode("registration is closed"), "closed");
  assert.equal(tournamentErrorCode("registration has not opened yet"), "notOpen");
  assert.equal(tournamentErrorCode("the tournament has started; ask the organizer to remove you"), "started");
  assert.equal(tournamentErrorCode("you are not registered"), "notRegistered");
  assert.equal(tournamentErrorCode("the organizer removed this entry"), "removed");
  assert.equal(tournamentErrorCode("a knockout needs 2, 4, 8, 16, 32, 64 or 128 players"), "invalid");
  assert.equal(tournamentErrorCode("no such tournament"), "invalid");
  assert.equal(tournamentErrorCode("something unexpected"), "failed");
});

test("a cup that is still ahead reads as a countdown, and one that has started does not", () => {
  const now = Date.UTC(2026, 11, 6, 12, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  assert.match(startsInText("ar-EG", new Date(now + 3 * day).toISOString(), now), /٣ أيام/);
  assert.match(startsInText("ar-EG", new Date(now + 5 * 60 * 60 * 1000).toISOString(), now), /٥ ساعات/);
  assert.match(startsInText("ar-EG", new Date(now + 30 * 60 * 1000).toISOString(), now), /٣٠ دقيقة/);
  assert.match(startsInText("en", new Date(now + 2 * day).toISOString(), now), /in 2 days/);
  assert.equal(startsInText("ar-EG", new Date(now - 60_000).toISOString(), now), null, "a cup that has started has no countdown");
  assert.equal(startsInText("ar-EG", "not a date", now), null);
});

test("the countdown never shows zero days: it steps down to hours, then minutes", () => {
  const now = Date.UTC(2026, 11, 11, 6, 0, 0); // an hour before a 21:00 Cairo start
  const inHours = startsInText("ar-EG", new Date(now + 5 * 60 * 60 * 1000).toISOString(), now);
  const inMinutes = startsInText("ar-EG", new Date(now + 20 * 60 * 1000).toISOString(), now);
  const lateDay = startsInText("ar-EG", new Date(now + 23 * 60 * 60 * 1000).toISOString(), now);
  assert.match(String(inHours), /ساعات/, "five hours out reads in hours");
  assert.match(String(inMinutes), /دقيقة/, "twenty minutes out reads in minutes");
  assert.match(String(lateDay), /ساعة/, "twenty-three hours out still reads in hours, not a day");
  for (const text of [inHours, inMinutes, lateDay]) assert.ok(!String(text).includes("٠ أيام"));
});
