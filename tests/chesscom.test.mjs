import test from "node:test";
import assert from "node:assert/strict";
import {
  ChessComError,
  CACHE_TTL_MS,
  archivesCacheKey,
  colourFor,
  errorForStatus,
  fetchRecentGames,
  monthCacheKey,
  normalizeUsername,
  parseArchives,
  parseMonth,
  readCache,
  resultFor,
  summarize,
  ttlForMonth,
  writeCache,
} from "../src/lib/chesscom.ts";

const PGN = '[Event "Live Chess"]\n[Site "Chess.com"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 1-0';

function game(overrides = {}) {
  const base = {
    url: "https://www.chess.com/game/live/1",
    pgn: PGN,
    time_control: "300",
    end_time: 1000,
    rated: true,
    time_class: "blitz",
    rules: "chess",
    white: { username: "Alice", rating: 1500, result: "win" },
    black: { username: "Bob", rating: 1480, result: "resigned" },
  };
  return { ...base, ...overrides };
}

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function memoryStore() {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
  };
}

test("usernames are normalized the way Chess.com treats them", () => {
  assert.equal(normalizeUsername("  Hikaru "), "hikaru");
  assert.equal(normalizeUsername("@Alice_99"), "alice_99");
  assert.equal(normalizeUsername("a"), null);
  assert.equal(normalizeUsername("has space"), null);
  assert.equal(normalizeUsername("لاعب"), null);
  assert.equal(normalizeUsername("x".repeat(31)), null);
});

test("archive months are parsed and sorted newest first", () => {
  const months = parseArchives({
    archives: [
      "https://api.chess.com/pub/player/alice/games/2026/10",
      "not a month",
      "https://api.chess.com/pub/player/alice/games/2026/12",
      "https://api.chess.com/pub/player/alice/games/2025/12",
      "https://api.chess.com/pub/player/alice/games/2026/13",
    ],
  });
  assert.deepEqual(
    months.map((month) => `${month.year}-${month.month}`),
    ["2026-12", "2026-10", "2025-12"],
  );
  assert.deepEqual(parseArchives({}), []);
  assert.deepEqual(parseArchives(null), []);
});

test("a month keeps standard games with a PGN and drops the rest", () => {
  const games = parseMonth({
    games: [
      game({ url: "a", end_time: 100 }),
      game({ url: "b", end_time: 300 }),
      game({ url: "variant", rules: "chess960" }),
      game({ url: "nopgn", pgn: "   " }),
      game({ url: "noside", black: {} }),
      "junk",
    ],
  });
  assert.deepEqual(games.map((entry) => entry.url), ["b", "a"]);
  assert.equal(games[0].white.username, "Alice");
  assert.equal(games[0].timeClass, "blitz");
  assert.equal(games[0].rated, true);
});

test("colour and result come from the player's own side", () => {
  const whiteWin = parseMonth({ games: [game()] })[0];
  assert.equal(colourFor(whiteWin, "alice"), "w");
  assert.equal(colourFor(whiteWin, "ALICE"), "w");
  assert.equal(colourFor(whiteWin, "bob"), "b");
  assert.equal(colourFor(whiteWin, "carol"), null);
  assert.equal(resultFor(whiteWin, "alice"), "win");
  assert.equal(resultFor(whiteWin, "bob"), "loss");
  assert.equal(resultFor(whiteWin, "carol"), "unknown");

  const draw = parseMonth({ games: [game({ white: { username: "Alice", result: "agreed" }, black: { username: "Bob", result: "agreed" } })] })[0];
  assert.equal(resultFor(draw, "alice"), "draw");
  assert.equal(resultFor(draw, "bob"), "draw");

  const timeout = parseMonth({ games: [game({ black: { username: "Bob", result: "timeout" } })] })[0];
  assert.equal(resultFor(timeout, "bob"), "loss");

  const fifty = parseMonth({ games: [game({ white: { username: "Alice", result: "50move" } })] })[0];
  assert.equal(resultFor(fifty, "alice"), "draw");
});

test("a summary names the opponent and the player's colour", () => {
  const parsed = parseMonth({ games: [game({ eco: "C50" })] })[0];
  const summary = summarize(parsed, "bob");
  assert.equal(summary.opponent.username, "Alice");
  assert.equal(summary.opponent.rating, 1500);
  assert.equal(summary.colour, "b");
  assert.equal(summary.result, "loss");
  assert.equal(summary.eco, "C50");
});

test("HTTP statuses map to the errors the UI can explain", () => {
  assert.equal(errorForStatus(404), "notFound");
  assert.equal(errorForStatus(429), "rateLimited");
  assert.equal(errorForStatus(403), "blocked");
  assert.equal(errorForStatus(500), "server");
  assert.equal(errorForStatus(400), "server");
});

test("the cache honours its age and survives broken storage", () => {
  const store = memoryStore();
  writeCache(store, "k", { hello: "world" }, 1000);
  assert.deepEqual(readCache(store, "k", 500, 1400), { hello: "world" });
  assert.equal(readCache(store, "k", 500, 1600), null);
  assert.equal(readCache(store, "missing", 500, 1400), null);

  store.setItem("broken", "{not json");
  assert.equal(readCache(store, "broken", 500, 1400), null);

  const throwing = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readCache(throwing, "k", 500, 1400), null);
  writeCache(throwing, "k", "value", 1000);
});

test("the current month expires faster than a closed month", () => {
  const now = new Date("2026-12-05T10:00:00Z");
  assert.equal(ttlForMonth({ year: 2026, month: 12 }, now), CACHE_TTL_MS.currentMonth);
  assert.equal(ttlForMonth({ year: 2026, month: 11 }, now), CACHE_TTL_MS.pastMonth);
  assert.equal(archivesCacheKey("alice"), "naqla-chesscom-v1:archives:alice");
  assert.equal(monthCacheKey("alice", { year: 2026, month: 3 }), "naqla-chesscom-v1:month:alice:2026-03");
});

test("recent games come from the newest months only, one request at a time", async () => {
  const store = memoryStore();
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.endsWith("/games/archives")) {
      return jsonResponse({
        archives: [
          "https://api.chess.com/pub/player/alice/games/2026/12",
          "https://api.chess.com/pub/player/alice/games/2026/11",
          "https://api.chess.com/pub/player/alice/games/2026/10",
        ],
      });
    }
    if (url.endsWith("/2026/12")) return jsonResponse({ games: [game({ url: "dec-1", end_time: 300 }), game({ url: "dec-2", end_time: 200 })] });
    if (url.endsWith("/2026/11")) return jsonResponse({ games: [game({ url: "nov-1", end_time: 100 })] });
    if (url.endsWith("/2026/10")) return jsonResponse({ games: [game({ url: "oct-1", end_time: 50 })] });
    throw new Error(`unexpected url ${url}`);
  };

  const games = await fetchRecentGames("alice", { months: 2, maxGames: 10, fetchImpl, store });
  assert.deepEqual(games.map((entry) => entry.url), ["dec-1", "dec-2", "nov-1"]);
  assert.deepEqual(calls, [
    "https://api.chess.com/pub/player/alice/games/archives",
    "https://api.chess.com/pub/player/alice/games/2026/12",
    "https://api.chess.com/pub/player/alice/games/2026/11",
  ]);

  calls.length = 0;
  const again = await fetchRecentGames("alice", { months: 2, maxGames: 10, fetchImpl, store });
  assert.deepEqual(again.map((entry) => entry.url), ["dec-1", "dec-2", "nov-1"]);
  assert.deepEqual(calls, [], "a second load inside the cache window makes no requests");
});

test("the game limit is respected", async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith("/games/archives")) return jsonResponse({ archives: ["https://api.chess.com/pub/player/alice/games/2026/12"] });
    return jsonResponse({ games: [game({ url: "a", end_time: 3 }), game({ url: "b", end_time: 2 }), game({ url: "c", end_time: 1 })] });
  };
  const games = await fetchRecentGames("alice", { months: 1, maxGames: 2, fetchImpl, store: null });
  assert.deepEqual(games.map((entry) => entry.url), ["a", "b"]);
});

test("a missing account and a rate limit raise errors the page can name", async () => {
  const missing = async () => jsonResponse({ code: 0, message: 'User "nobody" not found.' }, 404);
  await assert.rejects(
    () => fetchRecentGames("nobody", { fetchImpl: missing, store: null }),
    (error) => error instanceof ChessComError && error.code === "notFound",
  );

  const limited = async () => jsonResponse({}, 429);
  await assert.rejects(
    () => fetchRecentGames("alice", { fetchImpl: limited, store: null }),
    (error) => error instanceof ChessComError && error.code === "rateLimited",
  );

  const offline = async () => {
    throw new TypeError("Failed to fetch");
  };
  await assert.rejects(
    () => fetchRecentGames("alice", { fetchImpl: offline, store: null }),
    (error) => error instanceof ChessComError && error.code === "network",
  );
});

test("games already fetched are kept when a later month fails", async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith("/games/archives")) {
      return jsonResponse({
        archives: [
          "https://api.chess.com/pub/player/alice/games/2026/12",
          "https://api.chess.com/pub/player/alice/games/2026/11",
        ],
      });
    }
    if (url.endsWith("/2026/12")) return jsonResponse({ games: [game({ url: "dec-1" })] });
    return jsonResponse({}, 429);
  };
  const games = await fetchRecentGames("alice", { months: 2, fetchImpl, store: null });
  assert.deepEqual(games.map((entry) => entry.url), ["dec-1"]);
});
