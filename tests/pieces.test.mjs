import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { pieceSymbol, pieceSymbolFor } from "../src/lib/pieces.ts";

test("every piece on the starting board renders a glyph", () => {
  // Regression: chess.js reports lower-case types, which silently produced empty squares.
  const board = new Chess().board();
  let count = 0;
  for (const row of board) {
    for (const piece of row) {
      if (!piece) continue;
      count += 1;
      assert.ok(pieceSymbol(piece).length > 0, `no glyph for ${piece.color}${piece.type}`);
    }
  }
  assert.equal(count, 32);
});

test("piece symbols work for lower and upper case types", () => {
  assert.equal(pieceSymbol({ type: "k", color: "b" }), "♚");
  assert.equal(pieceSymbol({ type: "K", color: "b" }), "♚");
  assert.equal(pieceSymbol({ type: "q", color: "w" }), "♕");
  assert.equal(pieceSymbol(null), "");
  assert.equal(pieceSymbolFor("w", "n"), "♘");
  assert.equal(pieceSymbolFor("b", "n"), "♞");
});

test("every piece type has a glyph for both colours", () => {
  for (const color of ["w", "b"]) {
    for (const type of ["k", "q", "r", "b", "n", "p"]) {
      assert.ok(pieceSymbolFor(color, type).length > 0, `missing ${color}${type}`);
    }
  }
});
