/**
 * The whole test suite in named chunks, with one honest verdict.
 *
 * A single `node --test` run no longer fits in the command budget on this box, and a killed run
 * says nothing about what passed. This runs every test file in fixed chunks, keeps going when a
 * chunk fails, and prints one summary line plus the name of every failing test. Exit code is
 * non-zero if anything failed or if a chunk could not run at all.
 */
import { readdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

const STATE = "/tmp/naqla-test-ci-state.json";
const LOG = "/tmp/naqla-test-ci.log";

const CHUNKS = 7;
const CONCURRENCY = "4";
const files = readdirSync(new URL("../tests/", import.meta.url))
  .filter((name) => name.endsWith(".test.mjs"))
  .sort()
  .map((name) => "tests/" + name);

const chunks = Array.from({ length: CHUNKS }, (_, index) => files.filter((_, position) => position % CHUNKS === index));
const fileSetHash = createHash("sha1").update(files.join("\n")).digest("hex");
let state = { fileSetHash, done: {} };
if (!process.argv.includes("--fresh")) {
  try {
    const previous = JSON.parse(readFileSync(STATE, "utf8"));
    if (previous.fileSetHash === fileSetHash) state = previous;
  } catch {
    // No usable state: start from the first chunk.
  }
}

let pass = 0;
let fail = 0;
const failures = [];
const started = Date.now();
const write = (line) => {
  process.stdout.write(line);
  try {
    writeFileSync(LOG, line, { flag: "a" });
  } catch {
    // The verdict still prints when the log cannot be written.
  }
};

function runChunk(chunk, index) {
  return new Promise((resolve) => {
    if (chunk.length === 0) {
      resolve({ index, pass: 0, fail: 0, failures: [], broken: null });
      return;
    }
    const child = spawn(process.execPath, ["--test", "--test-concurrency=" + CONCURRENCY, ...chunk], { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    child.on("close", (status) => {
      const passMatch = output.match(/^# pass (\d+)$/m);
      const failMatch = output.match(/^# fail (\d+)$/m);
      const failures = output
        .split("\n")
        .filter((line) => /^not ok \d+ - /.test(line))
        .map((line) => line.replace(/^not ok \d+ - /, "").trim());
      const broken = passMatch ? null : { index: index + 1, status, tail: output.trim().split("\n").slice(-6).join(" | ") };
      write(`chunk ${index + 1}/${CHUNKS}: ${chunk.length} files, ${passMatch?.[1] ?? "?"} pass, ${failMatch?.[1] ?? "?"} fail, ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
      resolve({ index, files: chunk.length, pass: Number(passMatch?.[1] ?? 0), fail: Number(failMatch?.[1] ?? 0), failures, broken });
    });
  });
}

// The chunks run one after another on purpose. Side by side they collide: two suites using the
// same test accounts against the live database turn green tests red (measured: chunk 2 reported
// 71 pass 2 fail in parallel and 80 pass 0 fail on its own), so a parallel verdict is not honest.
const results = [];
for (const [index, chunk] of chunks.entries()) {
  const saved = state.done[index];
  if (saved) {
    write(`chunk ${index + 1}/${CHUNKS}: ${chunk.length} files, ${saved.pass} pass, ${saved.fail} fail (already run)\n`);
    results.push({ index, files: chunk.length, ...saved, broken: null });
    continue;
  }
  const result = await runChunk(chunk, index);
  state.done[index] = { pass: result.pass, fail: result.fail, failures: result.failures, broken: result.broken };
  writeFileSync(STATE, JSON.stringify(state));
  results.push(result);
}
const brokenChunks = [];
for (const result of results) {
  pass += result.pass;
  fail += result.fail;
  failures.push(...result.failures);
  if (result.broken) brokenChunks.push(result.broken);
}

const seconds = ((Date.now() - started) / 1000).toFixed(1);
const verdict = fail === 0 && brokenChunks.length === 0 ? "GREEN" : "RED";
write(`SUITE ${verdict}: ${pass} pass, ${fail} fail, ${brokenChunks.length} chunk(s) without a result, ${files.length} files, ${seconds}s\n`);
if (failures.length > 0) process.stdout.write("failing: " + [...new Set(failures)].join(" | ") + "\n");
for (const chunk of brokenChunks) process.stdout.write(`chunk ${chunk.index} produced no summary (exit ${chunk.status}): ${chunk.tail}\n`);
try {
  rmSync(STATE, { force: true });
} catch {
  // A leftover state file only means the next run repeats a chunk.
}
write(`log: ${LOG}\n`);
process.exit(verdict === "GREEN" ? 0 : 1);
