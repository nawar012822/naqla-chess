import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";

test("ordinary legal moves update the position and turn", () => {
  const game = new Chess();
  game.move("e4");
  game.move("e5");
  game.move("Nf3");
  assert.equal(game.turn(), "b");
  assert.equal(game.history().join(" "), "e4 e5 Nf3");
  assert.equal(game.get("f3")?.type, "n");
});

test("castling moves the king and rook", () => {
  const game = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const kingMoves = game.moves({ square: "e1", verbose: true });
  assert.ok(kingMoves.some((move) => move.to === "g1" && move.flags.includes("k")));
  game.move({ from: "e1", to: "g1" });
  assert.equal(game.get("g1")?.type, "k");
  assert.equal(game.get("f1")?.type, "r");
});

test("en passant is offered and removes the captured pawn", () => {
  const game = new Chess("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  const pawnMoves = game.moves({ square: "e5", verbose: true });
  assert.ok(pawnMoves.some((move) => move.to === "d6" && move.flags.includes("e")));
  game.move({ from: "e5", to: "d6" });
  assert.equal(game.get("d6")?.type, "p");
  assert.equal(game.get("d5"), undefined);
});

test("promotion offers all piece choices and applies the selected piece", () => {
  const game = new Chess("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  const pawnMoves = game.moves({ square: "a7", verbose: true });
  assert.deepEqual(pawnMoves.filter((move) => move.promotion).map((move) => move.promotion).sort(), ["b", "n", "q", "r"]);
  game.move({ from: "a7", to: "a8", promotion: "n" });
  assert.equal(game.get("a8")?.type, "n");
});

test("checkmate is recognized from a legal move sequence", () => {
  const game = new Chess();
  for (const move of ["f3", "e5", "g4", "Qh4#"]) game.move(move);
  assert.equal(game.isCheckmate(), true);
  assert.equal(game.isGameOver(), true);
});

test("PGN export and import preserve the final position", () => {
  const original = new Chess();
  for (const move of ["e4", "e5", "Nf3", "Nc6", "Bc4"]) original.move(move);
  const imported = new Chess();
  imported.loadPgn(original.pgn());
  assert.equal(imported.fen(), original.fen());
  assert.deepEqual(imported.history(), original.history());
});

test("pinned Stockfish browser engine package includes its single-threaded assets and GPL notice", async () => {
  const { access } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const root = process.cwd();
  await access(join(root, "node_modules/stockfish/bin/stockfish-19-lite-single.js"));
  await access(join(root, "node_modules/stockfish/bin/stockfish-19-lite-single.wasm"));
  await access(join(root, "node_modules/stockfish/Copying.txt"));
});
