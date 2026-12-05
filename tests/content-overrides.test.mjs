import test from "node:test";
import assert from "node:assert/strict";
import { applyOverrides } from "../src/features/content/overrides.ts";

const catalog = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("no overrides keeps the catalog order", () => {
  assert.deepEqual(applyOverrides(catalog, []).map((item) => item.id), ["a", "b", "c"]);
});

test("a hidden item is dropped and the rest keep their order", () => {
  const shown = applyOverrides(catalog, [{ key: "b", hidden: true, sort_order: null }]);
  assert.deepEqual(shown.map((item) => item.id), ["a", "c"]);
});

test("an explicit order wins, unpinned items follow in catalog order", () => {
  const shown = applyOverrides(catalog, [
    { key: "c", hidden: false, sort_order: 1 },
    { key: "a", hidden: false, sort_order: 2 },
  ]);
  assert.deepEqual(shown.map((item) => item.id), ["c", "a", "b"]);
});

test("hiding everything gives an empty list, not an error", () => {
  const shown = applyOverrides(catalog, [
    { key: "a", hidden: true, sort_order: null },
    { key: "b", hidden: true, sort_order: null },
    { key: "c", hidden: true, sort_order: null },
  ]);
  assert.deepEqual(shown, []);
});

test("overrides for keys that are not in the catalog are ignored", () => {
  const shown = applyOverrides(catalog, [{ key: "gone", hidden: true, sort_order: 1 }]);
  assert.deepEqual(shown.map((item) => item.id), ["a", "b", "c"]);
});
