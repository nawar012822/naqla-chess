import test from "node:test";
import assert from "node:assert/strict";
import {
  clearPendingOfflineGame,
  offlineFileName,
  offlineGameForSave,
  offlinePgnOf,
  readPendingOfflineGame,
  stashPendingOfflineGame,
} from "../src/features/game/offline-save.ts";

const base = {
  mode: "computer",
  moves: ["f3", "e5", "g4", "Qh4#"],
  result: "0-1",
  whiteName: "You",
  blackName: "Stockfish",
  timeControlLabel: "600+0",
  timeClass: "rapid",
  playedAt: "2026-12-06T08:30:00.000Z",
};

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
    size: () => map.size,
  };
}

test("the exported PGN carries real tags, never chess.js's question marks", () => {
  const pgn = offlinePgnOf(base);
  assert.match(pgn, /\[Event "NAQLA computer game"\]/);
  assert.match(pgn, /\[Site "naqla-chess-test\.pages\.dev"\]/);
  assert.match(pgn, /\[Date "2026\.12\.06"\]/);
  assert.match(pgn, /\[White "You"\]/);
  assert.match(pgn, /\[Black "Stockfish"\]/);
  assert.match(pgn, /\[Result "0-1"\]/);
  assert.match(pgn, /\[TimeControl "600\+0"\]/);
  assert.match(pgn, /\[NAQLAMode "computer"\]/);
  assert.doesNotMatch(pgn, /"\?"/);
  assert.doesNotMatch(pgn, /\?\?\?\?/);
  assert.match(pgn, /1\. f3 e5 2\. g4 Qh4#/);
});

test("a local game says so, so the two offline modes stay apart", () => {
  const pgn = offlinePgnOf({ ...base, mode: "local", whiteName: "White", blackName: "Black" });
  assert.match(pgn, /\[Event "NAQLA local game"\]/);
  assert.match(pgn, /\[NAQLAMode "local"\]/);
});

test("the saved row is a local game the review page can open, with a stable id", () => {
  const game = offlineGameForSave({ ...base, externalId: "row-1" });
  assert.equal(game.source, "local");
  assert.equal(game.externalId, "row-1");
  assert.equal(game.result, "0-1");
  assert.equal(game.timeClass, "rapid");
  assert.equal(game.playedAt, base.playedAt);
  assert.match(game.pgn, /\[Result "0-1"\]/);
});

test("a move list chess.js cannot replay is refused instead of stored", () => {
  assert.throws(() => offlinePgnOf({ ...base, moves: ["f3", "Qh9"] }));
});

test("the download is named after the game, so two games never share a file name", () => {
  const one = offlineFileName({ playedAt: "2026-12-06T08:30:00.000Z", whiteName: "You", blackName: "Stockfish" });
  assert.equal(one, "naqla-2026-12-06-0830-you-vs-stockfish.pgn");
  // Two games of the same day stay apart by the time in the name.
  const later = offlineFileName({ playedAt: "2026-12-06T09:45:00.000Z", whiteName: "You", blackName: "Stockfish" });
  assert.notEqual(one, later);
  const messy = offlineFileName({ playedAt: "not-a-date", whiteName: "a/b c", blackName: "  " });
  assert.match(messy, /^naqla-\d{4}-\d{2}-\d{2}-\d{4}-a-b-c-vs-black\.pgn$/);
});

test("a file name is ASCII, because Chrome saves an Arabic name as \"download\"", () => {
  const arabic = offlineFileName({ playedAt: "2026-12-06T09:45:00.000Z", whiteName: "الأبيض", blackName: "الأسود" });
  assert.equal(arabic, "naqla-2026-12-06-0945-white-vs-black.pgn");
  assert.match(arabic, /^[\x20-\x7E]+$/);
  for (const name of ["You", "الأسود", "Игрок", "玩家", "a b"]) {
    const file = offlineFileName({ playedAt: "2026-12-06T10:00:00.000Z", whiteName: name, blackName: name });
    assert.match(file, /^[\x20-\x7E]+$/, name);
  }
});

test("a finished game played signed out waits for the sign-in instead of being lost", () => {
  const storage = fakeStorage();
  const game = offlineGameForSave({ ...base, externalId: "row-2" });
  stashPendingOfflineGame(game, storage);
  const pending = readPendingOfflineGame(storage);
  assert.equal(pending?.externalId, "row-2");
  assert.equal(pending?.pgn, game.pgn);
  clearPendingOfflineGame(storage);
  assert.equal(readPendingOfflineGame(storage), null);
  assert.equal(storage.size(), 0);
});

test("junk in storage is not handed back as a game", () => {
  const storage = fakeStorage();
  storage.setItem("naqla.offline.pending", "not json");
  assert.equal(readPendingOfflineGame(storage), null);
  storage.setItem("naqla.offline.pending", JSON.stringify({ source: "online", externalId: "x", pgn: "1. e4" }));
  assert.equal(readPendingOfflineGame(storage), null);
  storage.setItem("naqla.offline.pending", JSON.stringify({ source: "local", externalId: "x", pgn: "   " }));
  assert.equal(readPendingOfflineGame(storage), null);
});
