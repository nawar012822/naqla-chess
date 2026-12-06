import test from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../src/lib/returnTo.ts";

test("an invite path comes back unchanged", () => {
  assert.equal(safeNextPath("?next=%2Fplay%2Fonline%2Finvite%2Fabc123"), "/play/online/invite/abc123");
});

test("no next parameter means no redirect", () => {
  assert.equal(safeNextPath(""), null);
  assert.equal(safeNextPath("?tab=challenges"), null);
});

test("an address that leaves the site is refused", () => {
  assert.equal(safeNextPath("?next=https%3A%2F%2Fevil.example"), null);
  assert.equal(safeNextPath("?next=%2F%2Fevil.example"), null);
  assert.equal(safeNextPath("?next=%2F%5Cevil.example"), null);
  assert.equal(safeNextPath("?next=evil"), null);
});
