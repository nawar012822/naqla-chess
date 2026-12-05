import test from "node:test";
import assert from "node:assert/strict";
import { shapeReport, createReporter } from "../src/lib/errorReport.ts";

test("shapeReport drops the query string and truncates", () => {
  const r = shapeReport({ message: "m".repeat(900), stack: "s" }, "/play?token=abc#x", "ua");
  assert.equal(r.route, "/play");
  assert.equal(r.message.length, 500);
});

test("shapeReport ignores empty messages and browser noise", () => {
  assert.equal(shapeReport({ message: "" }, "/", "ua"), null);
  assert.equal(shapeReport({ message: "ResizeObserver loop completed with undelivered notifications." }, "/", "ua"), null);
  assert.equal(shapeReport({ message: "Script error." }, "/", "ua"), null);
  assert.equal(shapeReport({ message: "boom", stack: "at chrome-extension://abc/x.js" }, "/", "ua"), null);
});

test("the reporter sends each error once and at most five per visit", async () => {
  const sent = [];
  const report = createReporter(async (r) => { sent.push(r.message); return true; });
  const make = (m) => shapeReport({ message: m }, "/", "ua");
  await report(make("a")); await report(make("a"));
  for (const m of ["b", "c", "d", "e", "f", "g"]) await report(make(m));
  assert.deepEqual(sent, ["a", "b", "c", "d", "e"]);
});

test("a failing send switches reporting off for the visit", async () => {
  let calls = 0;
  const report = createReporter(async () => { calls += 1; return false; });
  await report(shapeReport({ message: "x" }, "/", "ua"));
  await report(shapeReport({ message: "y" }, "/", "ua"));
  assert.equal(calls, 1);
  const thrower = createReporter(async () => { throw new Error("net"); });
  await thrower(shapeReport({ message: "x" }, "/", "ua"));
  await thrower(shapeReport({ message: "y" }, "/", "ua"));
});
