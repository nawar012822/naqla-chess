#!/usr/bin/env node
/**
 * Where does multiplayer break? The move path under load, measured for real.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/load-moves.mjs [--levels 10,25,50] [--moves 8] [--prefix loadtest]
 *
 * Every online move is one Postgres call: the board sends a uci move, and `online_apply_move`
 * takes a row lock, inserts the move and updates the game. That is the number that decides how
 * many people can play at once, and it cannot be inferred from a static page test.
 *
 * This creates two throwaway accounts, opens real games between them with the same RPCs the
 * lobby uses, then plays legal moves (chess.js) at increasing concurrency and reports latency and
 * failures per level. It prints the accounts it created at the end so they can be deleted:
 * `scripts/load-moves-cleanup.sql` has the statements.
 *
 * Nothing here is a mock: same project, same functions, same keys a browser uses.
 */
import { randomBytes } from "node:crypto";
import { Chess } from "chess.js";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith("--") ? args[index + 1] : fallback;
};

const SITE = (process.env.NAQLA_SITE ?? "https://naqla-chess-test.pages.dev").replace(/\/+$/, "");
const URL_BASE = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_ANON_KEY ?? "";
const LEVELS = flag("levels", "10,25,50").split(",").map(Number);
const MOVES = Number(flag("moves", "8"));
const PREFIX = flag("prefix", "loadtest");
const INITIAL_MS = 600_000;
const TIMEOUT_MS = 20_000;

if (!URL_BASE || !KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_ANON_KEY.");
  process.exit(2);
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
const headers = (token) => ({
  apikey: KEY,
  Authorization: `Bearer ${token ?? KEY}`,
  "Content-Type": "application/json",
});

async function call(path, { method = "POST", token, body } = {}) {
  const response = await fetch(`${URL_BASE}${path}`, {
    method,
    headers: headers(token),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { ok: response.ok, status: response.status, body: parsed };
}

async function signUp(label) {
  const email = `${PREFIX}.${label}.${Date.now()}.${randomBytes(3).toString("hex")}@example.com`;
  const password = `lt-${randomBytes(12).toString("hex")}`;
  const result = await call("/auth/v1/signup", { body: { email, password } });
  if (!result.ok || !result.body?.access_token) {
    throw new Error(`signup failed for ${email}: ${result.status} ${JSON.stringify(result.body).slice(0, 200)}`);
  }
  return { email, password, token: result.body.access_token, id: result.body.user.id };
}

/**
 * The board's own endpoint: Cloudflare Pages Function /api/move, which holds the write secret
 * server-side, loads the game, validates the move with chess.js and then calls online_apply_move.
 * Posting here measures the whole player path, not just the database behind it.
 */
async function api(body, token) {
  const response = await fetch(`${SITE}/api/move`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { ok: response.ok, status: response.status, body: parsed };
}

/** Two accounts, then `count` real games: the host invites, the guest accepts, as the lobby does. */
async function openGames(host, guest, count) {
  const games = [];
  for (let index = 0; index < count; index += 1) {
    // Opening a game is setup, not the thing being measured: wait out a refusal rather than
    // reporting it as a failure of the move path.
    const retry = async (payload, token) => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const result = await api(payload, token);
        if (result.status !== 429) return result;
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      return api(payload, token);
    };
    const invite = await retry({ action: "invite-create", category: "blitz", initialMs: INITIAL_MS, incrementMs: 0, rated: false }, host.token);
    if (!invite.ok) throw new Error(`invite-create failed: ${invite.status} ${JSON.stringify(invite.body).slice(0, 200)}`);
    const accepted = await retry({ action: "invite-accept", code: invite.body.code }, guest.token);
    if (!accepted.ok) throw new Error(`invite-accept failed: ${accepted.status} ${JSON.stringify(accepted.body).slice(0, 200)}`);
    games.push({ id: accepted.body.gameId, host, guest, chess: new Chess() });
  }
  return games;
}

async function playOne(game, ply) {
  const white = game.host;
  const black = game.guest;
  // The host is white and ply 1 is white's move, so odd plies belong to white.
  const mover = ply % 2 === 1 ? white : black;
  const legal = game.chess.moves({ verbose: true });
  if (legal.length === 0) return { ms: 0, ok: true, skipped: true };
  const move = legal[Math.floor(Math.random() * legal.length)];
  const started = performance.now();
  const result = await api({ gameId: game.id, uci: `${move.from}${move.to}${move.promotion ?? ""}`, expectedPly: ply - 1 }, mover.token);
  const ms = performance.now() - started;
  if (result.ok) game.chess.move({ from: move.from, to: move.to, promotion: move.promotion });
  return { ms, ok: result.ok, status: result.status, error: result.ok ? null : JSON.stringify(result.body).slice(0, 120) };
}

async function level(games, concurrency) {
  const latencies = [];
  const failures = new Map();
  let attempts = 0;
  const started = performance.now();

  const worker = async (game) => {
    const target = game.chess.history().length + MOVES;
    for (let ply = game.chess.history().length + 1; ply <= target; ply += 1) {
      const result = await playOne(game, ply);
      if (result.skipped) break;
      attempts += 1;
      if (result.ok) latencies.push(result.ms);
      else failures.set(`${result.status} ${result.error ?? ""}`.trim(), (failures.get(`${result.status} ${result.error ?? ""}`.trim()) ?? 0) + 1);
    }
  };

  await Promise.all(games.slice(0, concurrency).map(worker));
  latencies.sort((a, b) => a - b);
  const seconds = (performance.now() - started) / 1000;
  return {
    concurrency,
    moves: attempts,
    failed: [...failures.values()].reduce((a, b) => a + b, 0),
    failures: Object.fromEntries(failures),
    p50: Math.round(percentile(latencies, 50)),
    p95: Math.round(percentile(latencies, 95)),
    perSecond: Math.round((attempts / seconds) * 10) / 10,
  };
}

/**
 * Delete the accounts this run created, with everything they touched. Needs the management token
 * (SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF); without it the run prints the emails so a person
 * can delete them, because a load test that leaves accounts behind is litter.
 */
async function cleanup(emails) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!token || !ref) {
    console.log(`\nNo SUPABASE_ACCESS_TOKEN: delete these accounts by hand: ${emails.join(", ")}`);
    return;
  }
  const list = emails.map((email) => `'${email.replace(/'/g, "''")}'`).join(",");
  const query = `
with targets as (select id from auth.users where email in (${list})),
gone_moves as (delete from public.online_moves where game_id in (select g.id from public.online_games g where g.white_id in (select id from targets) or g.black_id in (select id from targets)) returning 1),
gone_games as (delete from public.online_games where white_id in (select id from targets) or black_id in (select id from targets) returning 1),
gone_invites as (delete from public.game_invites where host_id in (select id from targets) or guest_id in (select id from targets) returning 1),
gone_profiles as (delete from public.profiles where id in (select id from targets) returning 1),
gone_users as (delete from auth.users where id in (select id from targets) returning 1)
select (select count(*) from gone_games) games, (select count(*) from gone_invites) invites,
       (select count(*) from gone_profiles) profiles, (select count(*) from gone_users) users`;
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  console.log(response.ok ? `\nCleaned up: ${text}` : `\nCleanup failed (${response.status}): ${text.slice(0, 200)}`);
}

const host = await signUp("host");
const guest = await signUp("guest");
console.log(`accounts: ${host.email} / ${guest.email}`);
console.log(`ids: ${host.id} / ${guest.id}`);

const maxLevel = Math.max(...LEVELS);
const games = await openGames(host, guest, maxLevel);
console.log(`${games.length} games opened between them.\n`);

const rows = [];
for (const concurrency of LEVELS) {
  // The same games continue from level to level: opening a game costs two calls, and the thing
  // being measured is the move path, not the lobby.
  const row = await level(games, concurrency);
  rows.push(row);
  console.log(
    `${String(concurrency).padStart(4)} concurrent games: ${String(row.moves).padStart(5)} moves, ${row.failed} failed, ` +
    `p50 ${String(row.p50).padStart(5)} ms, p95 ${String(row.p95).padStart(5)} ms, ${row.perSecond}/s` +
    (row.failed ? ` (${JSON.stringify(row.failures)})` : ""),
  );
}

const firstBreak = rows.find((row) => row.failed > 0);
const slowest = rows.reduce((worst, row) => (row.p95 > (worst?.p95 ?? 0) ? row : worst), null);
console.log("");
if (slowest) console.log(`Worst p95: ${slowest.p95} ms at ${slowest.concurrency} concurrent games.`);
console.log(firstBreak
  ? `First failure at ${firstBreak.concurrency} concurrent games: ${firstBreak.failed} of ${firstBreak.moves} moves failed (${JSON.stringify(firstBreak.failures)}).`
  : `No move failed up to ${Math.max(...LEVELS)} concurrent games.`);
await cleanup([host.email, guest.email]);
process.exit(firstBreak ? 1 : 0);
