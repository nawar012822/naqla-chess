import test from "node:test";
import assert from "node:assert/strict";
import { categoryFor, customTimeControl, CUSTOM_LIMITS } from "../src/features/online/time-control.ts";

test("the category matches the database thresholds", () => {
  assert.equal(categoryFor(60000, 0), "bullet"); // 1+0 = 60s
  assert.equal(categoryFor(120000, 1000), "bullet"); // 2+1 = 160s
  assert.equal(categoryFor(180000, 2000), "blitz"); // 3+2 = 260s
  assert.equal(categoryFor(600000, 0), "rapid"); // 10+0 = 600s, the boundary is not blitz
  assert.equal(categoryFor(900000, 10000), "rapid"); // 15+10 = 1300s
  assert.equal(categoryFor(1800000, 0), "classical"); // 30+0 = 1800s
});

test("each boundary second belongs to the slower category", () => {
  assert.equal(categoryFor(179000, 0), "bullet"); // just under 180s
  assert.equal(categoryFor(180000, 0), "blitz"); // exactly 180s
  assert.equal(categoryFor(599000, 0), "blitz");
  assert.equal(categoryFor(600000, 0), "rapid");
  assert.equal(categoryFor(1799000, 0), "rapid");
  assert.equal(categoryFor(1800000, 0), "classical");
});

test("a custom control carries its category and label", () => {
  assert.deepEqual(customTimeControl(30, 0), { initialMs: 1800000, incrementMs: 0, category: "classical", label: "30+0" });
  assert.equal(customTimeControl(3, 2)?.category, "blitz");
  assert.equal(customTimeControl(1, 0)?.category, "bullet");
  assert.equal(customTimeControl(10, 5)?.label, "10+5");
});

test("out of range numbers are refused instead of sent to the server", () => {
  assert.equal(customTimeControl(0, 0), null);
  assert.equal(customTimeControl(CUSTOM_LIMITS.maxMinutes + 1, 0), null);
  assert.equal(customTimeControl(10, CUSTOM_LIMITS.maxIncrementSeconds + 1), null);
  assert.equal(customTimeControl(10, -1), null);
  assert.equal(customTimeControl(Number.NaN, 0), null);
});
