#!/usr/bin/env node
/**
 * Where does the site break, and at what number?
 *
 *   node scripts/load-pages.mjs [--base URL] [--levels 10,25,50,100,200] [--seconds 8]
 *
 * Two things are measured, and they are different: the page path (Cloudflare serving the built
 * app, which is what a reviewer opening the site hits) and one API path (a Cloudflare function
 * that has to start up and answer). No dependencies, no accounts, nothing to install.
 *
 * Default target is a local preview of dist/, so the numbers describe this machine and this
 * build, not production. Point --base at the live site only when you mean to load it.
 */

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith("--") ? args[index + 1] : fallback;
};

const BASE = flag("base", "http://127.0.0.1:4173").replace(/\/+$/, "");
const LEVELS = flag("levels", "10,25,50,100,200").split(",").map(Number);
const SECONDS = Number(flag("seconds", "8"));
const PATHS = ["/", "/play", "/tournaments", "/leaderboard"];
// One row from one table: the smallest honest request that still proves the database answered.
// Set --api with SUPABASE_ANON_KEY in the environment to measure that path instead of the pages.
const API = flag("api", "");
const TIMEOUT_MS = 20_000;

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;

async function one(path) {
  const started = performance.now();
  const url = API || `${BASE}${path}`;
  const headers = API ? { apikey: process.env.SUPABASE_ANON_KEY ?? "", Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY ?? ""}` } : {};
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "follow" });
    const body = await response.text();
    return { ms: performance.now() - started, ok: response.ok && body.length > 0, status: response.status };
  } catch (error) {
    return { ms: performance.now() - started, ok: false, status: error.name === "TimeoutError" ? "timeout" : "error" };
  }
}

/** Keep `concurrency` requests in flight for `seconds`, and report what came back. */
async function level(concurrency) {
  const latencies = [];
  const failures = new Map();
  let requests = 0;
  const deadline = performance.now() + SECONDS * 1000;
  let cursor = 0;

  const worker = async () => {
    while (performance.now() < deadline) {
      const path = PATHS[cursor++ % PATHS.length];
      const result = await one(path);
      requests += 1;
      if (result.ok) latencies.push(result.ms);
      else failures.set(String(result.status), (failures.get(String(result.status)) ?? 0) + 1);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, worker));
  latencies.sort((a, b) => a - b);
  return {
    concurrency,
    requests,
    failed: [...failures.values()].reduce((a, b) => a + b, 0),
    failures: Object.fromEntries(failures),
    p50: Math.round(percentile(latencies, 50)),
    p95: Math.round(percentile(latencies, 95)),
    throughput: Math.round((requests / SECONDS) * 10) / 10,
  };
}

const rows = [];
for (const concurrency of LEVELS) {
  const row = await level(concurrency);
  rows.push(row);
  console.log(
    `${String(concurrency).padStart(4)} concurrent: ${String(row.requests).padStart(5)} requests, ` +
    `${row.failed} failed, p50 ${String(row.p50).padStart(5)} ms, p95 ${String(row.p95).padStart(5)} ms, ` +
    `${row.throughput}/s${row.failed ? ` (${JSON.stringify(row.failures)})` : ""}`,
  );
}

const clean = rows.filter((row) => row.failed === 0);
const firstBreak = rows.find((row) => row.failed > 0);
const worst = clean.reduce((best, row) => (row.throughput > (best?.throughput ?? 0) ? row : best), null);
const slowestClean = clean.reduce((best, row) => (row.p95 > (best?.p95 ?? 0) ? row : best), null);

console.log("");
console.log(`Target: ${API || BASE}`);
if (worst) console.log(`Highest clean throughput: ${worst.throughput}/s at ${worst.concurrency} concurrent, p95 ${worst.p95} ms.`);
if (slowestClean && slowestClean !== worst) console.log(`Worst clean p95: ${slowestClean.p95} ms at ${slowestClean.concurrency} concurrent.`);
console.log(firstBreak
  ? `First failure at ${firstBreak.concurrency} concurrent: ${firstBreak.failed} of ${firstBreak.requests} requests failed (${JSON.stringify(firstBreak.failures)}).`
  : `No failures up to ${Math.max(...LEVELS)} concurrent. The limit here is this harness or this machine, not the site.`);
process.exit(firstBreak ? 1 : 0);
