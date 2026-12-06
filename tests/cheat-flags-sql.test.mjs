import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

async function loadPglite() {
  try {
    return (await import("@electric-sql/pglite")).PGlite;
  } catch (error) {
    throw new Error("The dev dependency @electric-sql/pglite is not installed in this checkout. Run `npm install` and try again.", { cause: error });
  }
}

const sql = readFileSync(new URL("../docs/migrations/2026-12-06-cheat-flags.sql", import.meta.url), "utf8");

// Minimal stand-ins for what Supabase provides, so the real migration runs unchanged.
const prelude = `
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function public.has_role(roles text[]) returns boolean language sql stable as $$
    select coalesce(nullif(current_setting('test.staff', true), '')::boolean, false)
  $$;
  create table public.profiles (id uuid primary key references auth.users(id), display_name text, handle text);
  create table public.online_games (
    id uuid primary key, white_id uuid, black_id uuid, status text, result text,
    rated boolean default false, time_category text default 'blitz', created_at timestamptz default now()
  );
  create table public.online_moves (game_id uuid, ply int, color text, played_at timestamptz);
  create table public.user_ratings (user_id uuid, category text, rating numeric, primary key (user_id, category));
  grant usage on schema public to anon, authenticated;
`;

const P = {
  bot: "00000000-0000-0000-0000-00000000000a",
  human: "00000000-0000-0000-0000-00000000000b",
  farmer: "00000000-0000-0000-0000-00000000000c",
  farmerFriend: "00000000-0000-0000-0000-00000000000d",
  strong1: "00000000-0000-0000-0000-00000000000e",
  strong2: "00000000-0000-0000-0000-00000000000f",
  honest: "00000000-0000-0000-0000-000000000010",
  honest2: "00000000-0000-0000-0000-000000000011",
  staff: "00000000-0000-0000-0000-0000000000ff",
};

async function fresh() {
  const db = new (await loadPglite())();
  await db.exec(prelude);
  await db.exec(sql);
  await db.exec(sql); // running it twice must be harmless
  for (const id of Object.values(P)) {
    await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [id]);
    await db.query("insert into public.profiles (id, display_name, handle) values ($1, $2, $3) on conflict do nothing", [id, "player " + id.slice(-2), "p" + id.slice(-2)]);
  }
  await db.query("select set_config('test.staff', 'false', false)");
  return db;
}

/** A game with moves for both colours; `gaps` gives the milliseconds between each colour's moves. */
async function addGame(db, { id, white, black, result, rated = true, moves = 0, gapMs = 1000, jitter = 0, blackJitter = 0 }) {
  await db.query(
    "insert into public.online_games (id, white_id, black_id, status, result, rated, created_at) values ($1,$2,$3,'finished',$4,$5, now())",
    [id, white, black, result, rated],
  );
  let clock = Date.now() - 3_600_000;
  for (let ply = 1; ply <= moves; ply++) {
    const color = ply % 2 === 1 ? "w" : "b";
    clock += gapMs + (jitter > 0 ? ((ply * 7919) % jitter) : 0) + (color === "b" && blackJitter > 0 ? ((ply * 7919) % blackJitter) : 0);
    await db.query("insert into public.online_moves (game_id, ply, color, played_at) values ($1,$2,$3, to_timestamp($4))", [
      id,
      ply,
      color,
      clock / 1000,
    ]);
  }
}

const signalsFor = (rows, player) => rows.filter((row) => row.player_id === player).map((row) => row.signal);

test("a player whose moves arrive at one fixed speed is flagged for uniform timing", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  for (let g = 0; g < 3; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-00000000b0${g}${g}`, white: P.bot, black: P.human, result: "white", moves: 30, gapMs: 1000, blackJitter: 8000 });
  }
  await db.query("select set_config('test.staff', 'true', false)");
  const { rows } = await db.query("select * from admin_cheat_flags()");
  assert.ok(signalsFor(rows, P.bot).includes("uniform_timing"), "the bot should be flagged");
  assert.ok(!signalsFor(rows, P.human).includes("uniform_timing"), "the opponent thinking at varied speeds must not be blamed");
  const flag = rows.find((row) => row.player_id === P.bot && row.signal === "uniform_timing");
  assert.ok(Number(flag.spread_ms) < 150, "the spread it reports is the one it judged");
  assert.ok(Number(flag.moves) >= 40);
  assert.ok(flag.display_name.includes("player"), "the row names the player an admin would look at");
});

test("a player whose thinking time varies is not flagged, and neither is a quiet database", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  for (let g = 0; g < 4; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-00000000c0${g}${g}`, white: P.human, black: P.honest, result: "draw", moves: 24, gapMs: 900, jitter: 8000 });
  }
  await db.query("select set_config('test.staff', 'true', false)");
  const { rows } = await db.query("select * from admin_cheat_flags()");
  assert.deepEqual(rows, [], "nothing about this data should look like cheating");
});

test("a short run of results far outside the ratings is flagged with the numbers behind it", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await db.query("insert into public.user_ratings (user_id, category, rating) values ($1,'blitz',1200), ($2,'blitz',1900), ($3,'blitz',1900)", [P.farmer, P.strong1, P.strong2]);
  for (let g = 0; g < 10; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-00000000d0${g}${g}`, white: P.farmer, black: g % 2 ? P.strong1 : P.strong2, result: "white", moves: 2 });
  }
  await db.query("select set_config('test.staff', 'true', false)");
  const { rows } = await db.query("select * from admin_cheat_flags()");
  const flag = rows.find((row) => row.player_id === P.farmer && row.signal === "results_vs_rating");
  assert.ok(flag, "ten wins against much stronger opponents should be flagged");
  assert.equal(Number(flag.score), 10);
  assert.ok(Number(flag.expected) < 1, "the rating system expected almost nothing");
  assert.ok(Number(flag.opponent_gap) > 500, "and it says how much stronger they were");
});

test("an honest player who wins a few games against stronger opponents is not flagged", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await db.query("insert into public.user_ratings (user_id, category, rating) values ($1,'blitz',1200), ($2,'blitz',1300)", [P.honest, P.strong1]);
  for (let g = 0; g < 10; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-00000000e0${g}${g}`, white: P.honest, black: P.strong1, result: g < 5 ? "white" : "black", moves: 2 });
  }
  await db.query("select set_config('test.staff', 'true', false)");
  const { rows } = await db.query("select * from admin_cheat_flags()");
  assert.equal(signalsFor(rows, P.honest).includes("results_vs_rating"), false, "five of ten is not a flag");
});

test("most of a player's games against one opponent is flagged, a balanced spread is not", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  for (let g = 0; g < 9; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-00000000f0${g}${g}`, white: P.farmer, black: P.farmerFriend, result: g % 3 === 0 ? "draw" : "white", moves: 2 });
  }
  await addGame(db, { id: "00000000-0000-0000-0000-00000000fa00", white: P.farmer, black: P.honest, result: "black", moves: 2 });
  for (let g = 0; g < 5; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-0000000100${g}${g}`, white: P.honest2, black: P.honest, result: "draw", moves: 2 });
  }
  await db.query("select set_config('test.staff', 'true', false)");
  const { rows } = await db.query("select * from admin_cheat_flags()");
  const loop = rows.find((row) => row.player_id === P.farmer && row.signal === "closed_loop_pairings");
  assert.ok(loop, "nine of ten games against one opponent is a closed loop");
  assert.equal(Number(loop.top_opponent_games), 9);
  assert.ok(loop.top_opponent_name.includes("player"));
  assert.equal(signalsFor(rows, P.honest2).includes("closed_loop_pairings"), false, "five against one opponent out of five is too small a sample to call");
});

test("only staff can read the flags or record a decision", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await assert.rejects(db.query("select * from admin_cheat_flags()"), /staff only/);
  await assert.rejects(db.query("select admin_cheat_flag_decide($1,'uniform_timing','banned',null)", [P.bot]), /staff only/);
});

test("a decision is stored once per player and signal, and shows on the same row next time", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  for (let g = 0; g < 3; g++) {
    await addGame(db, { id: `00000000-0000-0000-0000-0000000110${g}${g}`, white: P.bot, black: P.human, result: "white", moves: 30, gapMs: 1000, blackJitter: 8000 });
  }
  await db.query("select set_config('test.staff', 'true', false)");
  await db.query("select set_config('test.uid', $1, false)", [P.staff]);
  await db.query("select admin_cheat_flag_decide($1,'uniform_timing','warned','asked about it in chat')", [P.bot]);
  let { rows } = await db.query("select * from admin_cheat_flags()");
  let flag = rows.find((row) => row.player_id === P.bot && row.signal === "uniform_timing");
  assert.equal(flag.decision, "warned");
  assert.ok(flag.decided_at, "the decision carries a time");

  // A second decision replaces the first rather than adding a row.
  await db.query("select admin_cheat_flag_decide($1,'uniform_timing','banned','second look')", [P.bot]);
  ({ rows } = await db.query("select * from admin_cheat_flags()"));
  flag = rows.find((row) => row.player_id === P.bot && row.signal === "uniform_timing");
  assert.equal(flag.decision, "banned");
  const { rows: count } = await db.query("select count(*)::int as n from public.cheat_reviews");
  assert.equal(count[0].n, 1);
});

test("a bad decision is refused rather than stored", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await db.query("select set_config('test.staff', 'true', false)");
  await assert.rejects(db.query("select admin_cheat_flag_decide($1,'uniform_timing','executed',null)", [P.bot]), /unknown decision/);
  await assert.rejects(db.query("select admin_cheat_flag_decide($1,'vibes','warned',null)", [P.bot]), /unknown signal/);
});

test("the browser cannot write a decision straight into the table", async (t) => {
  const db = await fresh();
  t.after(() => db.close());
  await db.exec("set role anon");
  await assert.rejects(
    db.query("insert into public.cheat_reviews (player_id, signal, decision) values ($1,'uniform_timing','banned')", [P.bot]),
    /permission denied/,
  );
  await db.exec("reset role");
});
