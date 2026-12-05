import test from "node:test";
import assert from "node:assert/strict";
import {
  gameRowFor,
  isConfigured,
  moveRowsFor,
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
  });
});

test("only the flagged moves are stored, with the loss never negative", () => {
  const rows = moveRowsFor("user-1", "review-9", [
    { ply: 1, moveNumber: 1, color: "w", san: "e4", bestMoveUci: "e2e4", lossCp: 0, category: "good" },
    { ply: 2, moveNumber: 1, color: "b", san: "Nf6", bestMoveUci: "d8e7", lossCp: 100.7, category: "blunder" },
    { ply: 3, moveNumber: 2, color: "w", san: "Bc4", bestMoveUci: "", lossCp: -5, category: "inaccuracy" },
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    owner_id: "user-1",
    review_id: "review-9",
    ply: 2,
    move_number: 1,
    colour: "b",
    san: "Nf6",
    best_uci: "d8e7",
    loss_cp: 101,
    category: "blunder",
  });
  assert.equal(rows[1].best_uci, null);
  assert.equal(rows[1].loss_cp, 0);
});
