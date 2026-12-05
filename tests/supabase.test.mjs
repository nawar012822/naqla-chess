import test from "node:test";
import assert from "node:assert/strict";
import {
  chessComGameIdFromUrl,
  gameForSave,
  gameRowFor,
  isConfigured,
  moveRowsFor,
  playedAtFromHeaders,
  readSupabaseConfig,
  reviewRowFor,
} from "../src/lib/supabase.ts";

test("accounts stay off until both variables are present and the url is sane", () => {
  assert.equal(readSupabaseConfig({}), null);
  assert.equal(readSupabaseConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co" }), null);
  assert.equal(readSupabaseConfig({ VITE_SUPABASE_ANON_KEY: "sb_publishable_x" }), null);
  assert.equal(readSupabaseConfig({ VITE_SUPABASE_URL: "not a url", VITE_SUPABASE_ANON_KEY: "k" }), null);
  assert.equal(readSupabaseConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: "  " }), null);
});

test("a configured project is read with its trailing slash removed", () => {
  const config = readSupabaseConfig({
    VITE_SUPABASE_URL: "  https://abcdefghijkl.supabase.co/  ",
    VITE_SUPABASE_ANON_KEY: " sb_publishable_Qz8 ",
  });
  assert.deepEqual(config, { url: "https://abcdefghijkl.supabase.co", anonKey: "sb_publishable_Qz8" });
  assert.equal(isConfigured({ VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_ANON_KEY: "k" }), true);
  assert.equal(isConfigured({}), false);
});

test("a game row carries the owner and keeps unknown fields as null", () => {
  const row = gameRowFor("user-1", { source: "chesscom", externalId: "https://www.chess.com/game/live/1", pgn: "1. e4 *" });
  assert.equal(row.owner_id, "user-1");
  assert.equal(row.source, "chesscom");
  assert.equal(row.external_id, "https://www.chess.com/game/live/1");
  assert.equal(row.white_name, null);
  assert.equal(row.result, null);
  assert.equal(row.played_at, null);

  const local = gameRowFor("user-1", { source: "local", pgn: "1. e4 *", whiteName: "A", blackName: "B", result: "1-0" });
  assert.equal(local.external_id, null);
  assert.equal(local.result, "1-0");
});

test("a review row mirrors the summary the coach produced", () => {
  const row = reviewRowFor("user-1", "game-9", { plies: 41, blunders: 2, mistakes: 3, inaccuracies: 5, truncated: true });
  assert.deepEqual(row, {
    owner_id: "user-1",
    game_id: "game-9",
    plies: 41,
    blunders: 2,
    mistakes: 3,
    inaccuracies: 5,
    truncated: true,
    depth: null,
  });
});

test("a review stores the depth it was made at, and an old one without it stays valid", () => {
  assert.equal(reviewRowFor("user-1", "game-9", { plies: 20, blunders: 0, mistakes: 1, inaccuracies: 2, truncated: false, depth: 12 }).depth, 12);
  assert.equal(reviewRowFor("user-1", "game-9", { plies: 20, blunders: 0, mistakes: 1, inaccuracies: 2, truncated: false }).depth, null);
});

test("every move is stored with its evaluation, and the loss is never negative", () => {
  const rows = moveRowsFor("user-1", "review-9", [
    { ply: 1, moveNumber: 1, color: "w", san: "e4", bestMoveUci: "e2e4", lossCp: 0, category: "good" },
    { ply: 2, moveNumber: 1, color: "b", san: "Nf6", bestMoveUci: "d8e7", lossCp: 100.7, category: "blunder", evalCp: -180, bestCp: 20 },
    { ply: 3, moveNumber: 2, color: "w", san: "Bc4", bestMoveUci: "", lossCp: -5, category: "inaccuracy" },
  ]);
  assert.equal(rows.length, 3, "quiet moves are stored too, so a saved review can draw its graph");
  assert.equal(rows[0].ply, 1);
  assert.equal(rows[0].category, "good");
  assert.deepEqual(rows[1], {
    owner_id: "user-1",
    review_id: "review-9",
    ply: 2,
    move_number: 1,
    colour: "b",
    san: "Nf6",
    best_uci: "d8e7",
    loss_cp: 101,
    category: "blunder",
    eval_cp: -180,
    best_cp: 20,
  });
  assert.equal(rows[2].best_uci, null);
  assert.equal(rows[2].loss_cp, 0);
  assert.equal(rows[2].eval_cp, null, "a move with no stored evaluation stays null, never zero");
  assert.equal(rows[2].best_cp, null);
});

test("a chess.com pgn is filed as an imported game with its numeric id", () => {
  const game = gameForSave(undefined, {
    Site: "https://www.chess.com/game/live/160000000001",
    Link: "https://www.chess.com/game/live/160000000001",
    White: "nawar012822",
    Black: "hikaru",
    Result: "0-1",
    TimeControl: "180",
    UTCDate: "2026.11.30",
    UTCTime: "21:45:12",
  }, "1. e4 e5 *");
  assert.equal(game.source, "chesscom");
  assert.equal(game.externalId, "160000000001");
  assert.equal(game.whiteName, "nawar012822");
  assert.equal(game.result, "0-1");
  assert.equal(game.playedAt, "2026-11-30T21:45:12.000Z");
  assert.equal(game.pgn, "1. e4 e5 *");
});

test("an imported game keeps its own identity over the pgn headers", () => {
  const game = gameForSave(
    { source: "chesscom", externalId: "42", pgn: "1. d4 *", timeClass: "blitz", playedAt: "2026-12-01T10:00:00.000Z" },
    { White: "nawar012822", Black: "someone", Result: "1-0" },
    "1. d4 *",
  );
  assert.equal(game.externalId, "42");
  assert.equal(game.timeClass, "blitz");
  assert.equal(game.result, "1-0", "missing fields fall back to the headers");
  assert.equal(game.blackName, "someone");
});

test("a pasted pgn is not filed as a local game, and a bare game is", () => {
  assert.equal(gameForSave(undefined, { Event: "Casual", White: "a" }, "1. e4 *").source, "pgn");
  const bare = gameForSave(undefined, {}, "1. e4 *");
  assert.equal(bare.source, "local");
  assert.equal(bare.externalId, undefined);
  assert.equal(bare.playedAt, undefined);
});

test("an impossible pgn date is dropped instead of being invented", () => {
  assert.equal(playedAtFromHeaders({ UTCDate: "2026.13.45", UTCTime: "99:99:99" }), undefined);
  assert.equal(playedAtFromHeaders({}), undefined);
});

test("a game url yields the same id the pgn link header carries", () => {
  assert.equal(chessComGameIdFromUrl("https://www.chess.com/game/live/160000000001"), "160000000001");
  assert.equal(chessComGameIdFromUrl("https://www.chess.com/game/daily/998877"), "998877");
  assert.equal(chessComGameIdFromUrl("https://www.chess.com/member/hikaru"), undefined);
});
