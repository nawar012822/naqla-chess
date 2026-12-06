import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

test("no rendered copy shows a template artefact or an unresolved placeholder", () => {
  // Runs the copy audit over the puzzle bank, lessons, quizzes, legal pages and all ten locale
  // catalogs: no "${", no "{{placeholder}}", no "%s", no printed undefined or NaN, and no key
  // rendered in place of its message.
  const output = execFileSync(process.execPath, ["scripts/audit-copy.mjs"], { encoding: "utf8" });
  const problems = output.split("\n").filter((line) => /^\s{2}\S/.test(line));
  assert.deepEqual(problems, [], output);
  assert.match(output, /0 copy artefacts found/);
});
