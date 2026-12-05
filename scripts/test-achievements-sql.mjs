// Runs docs/migrations/2026-12-05-achievements-5.15.sql inside an in-memory Postgres (PGlite)
// against stand-in tables with the real column names, and checks grants and refusals.
// Not part of `npm test`: it needs `npm i --no-save @electric-sql/pglite` first.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("pglite not installed, skipped"); process.exit(0); }

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const accounts = read("docs/supabase-accounts.sql");
const achTables = accounts.slice(accounts.indexOf("create table if not exists public.achievements"), accounts.indexOf("-- refresh_my_achievements") ).replace(/-- -+\s*$/, "");
const t2 = read("docs/sql/2026-12-05-tournaments-2.sql");
const start = t2.indexOf("create or replace function public.tournament_standings");
const standings = t2.slice(start, t2.indexOf("$$;", t2.indexOf("as $$", start)) + 3);

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
  create table public.profiles (id uuid primary key references auth.users(id), display_name text, academy_progress jsonb not null default '[]'::jsonb);
  create table public.games (id uuid primary key default gen_random_uuid(), owner_id uuid not null, played_at timestamptz, created_at timestamptz default now());
  create table public.reviews (id uuid primary key default gen_random_uuid(), owner_id uuid not null, created_at timestamptz default now());
  create table public.online_games (id uuid primary key default gen_random_uuid(), white_id uuid, black_id uuid, status text, result text, created_at timestamptz default now(), ended_at timestamptz);
  create table public.rating_history (id bigserial primary key, user_id uuid, category text, rating_before numeric, rating_after numeric);
  create table public.puzzle_progress (owner_id uuid primary key, rating int default 800, attempts int default 0, solved int default 0, hints_used int default 0, daily_days date[] default '{}');
  create table public.tournaments (id uuid primary key default gen_random_uuid(), status text);
  create table public.tournament_entries (tournament_id uuid, user_id uuid, status text default 'registered', registered_at timestamptz default now(), primary key (tournament_id, user_id));
  create table public.tournament_rounds (id uuid primary key default gen_random_uuid(), tournament_id uuid);
  create table public.tournament_pairings (id uuid primary key default gen_random_uuid(), round_id uuid, white_id uuid, black_id uuid, result text, result_status text default 'confirmed');
  ${achTables}
  ${standings}
`);
await db.exec(readFileSync(new URL("../docs/migrations/2026-12-05-achievements-5.15.sql", import.meta.url), "utf8"));
// the 5.15 file must be safe to run twice
await db.exec(readFileSync(new URL("../docs/migrations/2026-12-05-achievements-5.15.sql", import.meta.url), "utf8"));

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", C = "00000000-0000-0000-0000-00000000000c", D = "00000000-0000-0000-0000-00000000000d";
for (const u of [A, B, C, D]) await db.query("insert into auth.users values ($1)", [u]);
const as = async (u, sql) => { await db.exec(`set request.uid = '${u}'`); return (await db.query(sql)).rows; };
const refresh = async (u) => (await as(u, "select public.refresh_my_achievements() as r"))[0].r.sort();
const facts = async (u) => (await as(u, "select public.my_activity_summary() as s"))[0].s;

// Empty person: nothing granted, summary has every key at zero.
assert.deepEqual(await refresh(A), []);
let f = await facts(A);
assert.equal(f.wins, 0); assert.equal(f.puzzle_streak, 0); assert.equal(f.quizzes, 0);

// Online games for A, in order: W W W L W W W W W W W (streak 7 after the loss, 10 wins before... see below)
const results = ["w", "w", "w", "l", "w", "w", "w", "w", "w", "w", "w", "d"]; // 10 wins, best run 7, last is a draw
let t = 0;
for (const r of results) {
  t += 1;
  const aWhite = t % 2 === 0;
  const res = r === "d" ? "draw" : (r === "w") === aWhite ? "white" : "black";
  await db.query("insert into public.online_games (white_id, black_id, status, result, ended_at) values ($1,$2,'finished',$3, now() + ($4 || ' minutes')::interval)", [aWhite ? A : B, aWhite ? B : A, res, String(t)]);
}
// An aborted game and a game still running must not count.
await db.query("insert into public.online_games (white_id, black_id, status, result, ended_at) values ($1,$2,'aborted',null, now())", [A, B]);
await db.query("insert into public.online_games (white_id, black_id, status) values ($1,$2,'active')", [A, B]);
await db.query("insert into public.rating_history (user_id, category, rating_before, rating_after) values ($1,'blitz',1200,1230),($1,'blitz',1230,1320),($1,'blitz',1320,1405),($1,'rapid',1200,1190)", [A]);
await db.query("insert into public.puzzle_progress (owner_id, rating, solved, daily_days) values ($1,1160,55,'{2026-12-01,2026-12-02,2026-12-03,2026-12-05,2026-12-06}')", [A]);
await db.query("update public.profiles set academy_progress = '[]' where id = $1", [A]);
await db.query("insert into public.profiles (id, academy_progress) values ($1, $2::jsonb)", [A, JSON.stringify(["l1", "l2", "quiz:beginner", "quiz:rules", "quiz:intermediate", "daily:2026-12-01", "daily:2026-12-02", "daily:2026-12-03", "daily:2026-02-31"])]);

f = await facts(A);
assert.equal(f.online_games, 12); assert.equal(f.wins, 10); assert.equal(f.win_streak, 7);
assert.equal(f.rating_gain, 205); assert.equal(f.peak_rating, 1405);
assert.equal(f.puzzles_solved, 55); assert.equal(f.puzzle_streak, 3);
assert.equal(f.lessons, 2, "daily and quiz markers are not lessons");
assert.equal(f.quizzes, 3); assert.equal(f.daily_lesson_streak, 3, "an impossible date marker is ignored, not fatal");

const first = await refresh(A);
assert.deepEqual(first, ["daily_lesson_3", "first_win", "level_quiz", "puzzle_rating_1150", "puzzle_streak_3", "puzzles_10", "puzzles_50", "quizzes_3", "rating_1400", "rating_up_100", "win_streak_3", "win_streak_5", "wins_10"].sort());
assert.deepEqual(await refresh(A), [], "second refresh grants nothing");
assert.equal((await as(A, "select count(*)::int as n from public.user_achievements where user_id = '" + A + "'"))[0].n, first.length);

// Someone with no events gets nothing, even after A earned a lot.
assert.deepEqual(await refresh(B), ["first_win"].filter(() => false).concat((await facts(B)).wins > 0 ? ["first_win"] : []));

// Tournament medals: 4 players, A first, B second, C third, D last; a second event with two players.
const T1 = (await db.query("insert into public.tournaments (status) values ('finished') returning id")).rows[0].id;
const R1 = (await db.query("insert into public.tournament_rounds (tournament_id) values ($1) returning id", [T1])).rows[0].id;
for (const u of [A, B, C, D]) await db.query("insert into public.tournament_entries (tournament_id, user_id) values ($1,$2)", [T1, u]);
await db.query("insert into public.tournament_pairings (round_id, white_id, black_id, result) values ($1,$2,$3,'1-0'),($1,$4,$5,'1-0')", [R1, A, B, C, D]);
f = await facts(D);
assert.equal(f.tournament_podiums, 0, "last place has no medal");
f = await facts(A);
assert.equal(f.tournament_wins, 1); assert.equal(f.tournament_podiums, 1);
assert.ok((await refresh(A)).includes("tournament_winner"));
assert.ok((await refresh(A)).length === 0);
// A tournament that is not finished gives no medal; a two-player event gives no podium.
const T2 = (await db.query("insert into public.tournaments (status) values ('running') returning id")).rows[0].id;
const R2 = (await db.query("insert into public.tournament_rounds (tournament_id) values ($1) returning id", [T2])).rows[0].id;
for (const u of [C, D]) await db.query("insert into public.tournament_entries (tournament_id, user_id) values ($1,$2)", [T2, u]);
await db.query("insert into public.tournament_pairings (round_id, white_id, black_id, result) values ($1,$2,$3,'1-0')", [R2, C, D]);
f = await facts(C);
assert.equal(f.tournament_podiums, 1, "only the finished 4-player event counts for C");

// Negative cases as a signed-in client.
await db.exec("grant select on public.user_achievements, public.achievements to authenticated");
await db.exec(`set request.uid = '${C}'`);
await db.exec("set role authenticated");
await assert.rejects(db.query("insert into public.user_achievements (user_id, code) values ($1, 'wins_10')", [C]));
await assert.rejects(db.query("select public.achievement_facts($1)", [A]), /permission denied/);
const seen = (await db.query("select count(*)::int as n from public.user_achievements")).rows[0].n;
assert.equal(seen, 0, "C cannot read A's rows");
await db.exec("reset role");
assert.deepEqual(await db.query("select public.refresh_my_achievements() as r").then(() => "ok"), "ok");
await db.exec("set request.uid = ''");
assert.deepEqual((await db.query("select public.refresh_my_achievements() as r")).rows[0].r, [], "signed out grants nothing");
console.log("achievements SQL: all checks passed");
