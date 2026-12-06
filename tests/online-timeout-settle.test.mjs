import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clocksFor } from "../src/features/online/useOnlineGame.ts";

// A game whose side to move has run out is finished by the server, not by the browser that happens
// to be watching. The clock the page shows and the clock the server settles must agree, so the
// arithmetic here is the same one the settlement uses: last_move_at plus the remaining milliseconds.
const row = {
  id: "g",
  white_id: "w",
  black_id: "b",
  status: "active",
  result: null,
  result_reason: null,
  fen: "",
  turn: "w",
  white_ms: 1000,
  black_ms: 60000,
  increment_ms: 0,
  ply: 4,
  last_move_at: new Date(Date.parse("2026-12-06T00:00:00Z")).toISOString(),
  time_category: "blitz",
  rated: false,
  draw_offered_by: null,
  draw_offered_at: null,
};

test("the side to move reads zero once its clock has run out", () => {
  const now = Date.parse("2026-12-06T00:00:05Z");
  const clocks = clocksFor(row, now);
  assert.equal(clocks.w, 0, "white ran out");
  assert.equal(clocks.b, 60000, "black's clock is untouched");
});

test("a clock with time left reads the time left, to the millisecond", () => {
  const now = Date.parse("2026-12-06T00:00:00Z") + 400;
  const clocks = clocksFor(row, now);
  assert.equal(clocks.w, 600);
});

test("a finished game keeps the clocks it was finished with", () => {
  const clocks = clocksFor({ ...row, status: "finished" }, Date.parse("2026-12-06T02:00:00Z"));
  assert.deepEqual(clocks, { w: 1000, b: 60000 });
});

const migration = readFileSync(new URL("../docs/migrations/2026-12-06-online-timeout-settle.sql", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/features/online/useOnlineGame.ts", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/components/PlayerDashboard.tsx", import.meta.url), "utf8");

test("the settlement is server-side and records the timeout for the other side", () => {
  assert.match(migration, /create or replace function private\.settle_expired_online_games/);
  assert.match(migration, /result_reason = 'timeout'/);
  assert.match(migration, /v_result := case when g\.turn = 'w' then 'black' else 'white' end/);
});

test("matchmaking settles the player's own dead games before it pairs them", () => {
  const queueJoin = migration.slice(migration.indexOf("create or replace function public.online_queue_join"));
  const settleAt = queueJoin.indexOf("settle_expired_online_games(v_user, null)");
  const pairingAt = queueJoin.indexOf("select * into v_opponent");
  assert.notEqual(settleAt, -1, "queue_join must settle first");
  assert.ok(settleAt < pairingAt, "settlement runs before the opponent lookup");
});

test("both reads of a game settle it first, and the dashboard settles the player's games", () => {
  const settleCalls = page.split('rpc("settle_online_game"').length - 1;
  assert.ok(settleCalls >= 3, "load, refresh and the falling flag each settle");
  assert.match(dashboard, /settle_my_expired_online_games/);
});

const ratingMigration = readFileSync(new URL("../docs/migrations/2026-12-06-online-settle-rating.sql", import.meta.url), "utf8");

test("a settled game is rated from the stored ratings, not from anything a client sends", () => {
  // A losing player must not be able to escape the rating loss by letting the clock run out.
  assert.match(ratingMigration, /perform private\.rate_settled_game\(g\.id\)/, "the settle rates the game it finishes");
  const rateFn = ratingMigration.slice(ratingMigration.indexOf("create or replace function private.rate_settled_game"));
  assert.match(rateFn.slice(0, 3000), /from public\.user_ratings where user_id = g\.white_id/);
  assert.match(rateFn.slice(0, 3000), /from public\.user_ratings where user_id = g\.black_id/);
  assert.doesNotMatch(rateFn.slice(0, 3000), /p_ratings/, "no client-supplied ratings on this path");
});

test("the server Glicko-2 keeps the constants the played path uses", () => {
  assert.match(ratingMigration, /c_scale numeric := 173\.7178/);
  assert.match(ratingMigration, /c_tau numeric := 0\.5/);
  assert.match(ratingMigration, /coalesce\(max\(rating\), 1200\)/);
  assert.match(ratingMigration, /then 40::numeric/);
});
