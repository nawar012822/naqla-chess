#!/usr/bin/env node
/**
 * Is NAQLA up, and is it erroring?
 *
 *   node scripts/health-check.mjs [--base https://naqla-chess-test.pages.dev] [--json]
 *
 * Runs from anywhere with nothing installed: Node's own fetch, no dependencies. Exits 0 when
 * every check passes and 1 when any check fails, so a scheduler, a cron, or a person can all use
 * it. Each failing line says what broke, not just that something did.
 *
 * Optional environment, each check skipped (not failed) when it is missing:
 *   SUPABASE_URL, SUPABASE_ANON_KEY   proves the database answers the same signed-out query the app makes
 *                                     (the leaderboard view, which is what a visitor's first page reads)
 *   SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF   counts client_errors in the last hour
 *   SUPABASE_ERROR_BUDGET             failures above this many client errors (default 25)
 */

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith("--") ? args[index + 1] : fallback;
};
const asJson = args.includes("--json");
const BASE = (flag("base", process.env.NAQLA_BASE_URL ?? "https://naqla-chess-test.pages.dev")).replace(/\/+$/, "");
const TIMEOUT_MS = Number(flag("timeout", "15000"));

const results = [];
const record = (name, ok, detail) => results.push({ name, ok, detail });

async function get(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "follow" });
  const body = await response.text();
  return { status: response.status, headers: response.headers, body };
}

async function checkSite() {
  try {
    const { status, body } = await get(`${BASE}/`);
    const hasShell = /id="root"/.test(body);
    record("site loads", status === 200 && hasShell, status === 200 ? (hasShell ? "200, app shell present" : "200 but the page has no #root") : `status ${status}`);
    return body;
  } catch (error) {
    record("site loads", false, `request failed: ${error.message}`);
    return "";
  }
}

async function checkDeepRoute() {
  try {
    const { status, body } = await get(`${BASE}/tournaments`);
    const hasShell = /id="root"/.test(body);
    record("a deep route answers", status === 200 && hasShell, status === 200 ? (hasShell ? "200, app shell present" : "200 but the page has no #root") : `status ${status}`);
  } catch (error) {
    record("a deep route answers", false, `request failed: ${error.message}`);
  }
}

async function checkAssets(html) {
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]).slice(0, 3);
  if (assets.length === 0) {
    record("the built assets load", false, "the page references no /assets/ file");
    return;
  }
  const broken = [];
  for (const asset of assets) {
    try {
      const { status } = await get(`${BASE}${asset}`);
      if (status !== 200) broken.push(`${asset} -> ${status}`);
    } catch (error) {
      broken.push(`${asset} -> ${error.message}`);
    }
  }
  record("the built assets load", broken.length === 0, broken.length === 0 ? `${assets.length} files 200` : broken.join(", "));
}

async function checkCsp(html) {
  try {
    const { headers } = await get(`${BASE}/`);
    const csp = headers.get("content-security-policy");
    record("the security policy is served", !!csp, csp ? "content-security-policy present" : "no content-security-policy header");
  } catch (error) {
    record("the security policy is served", false, `request failed: ${error.message}`);
  }
}

async function checkDatabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    record("the database answers", true, "skipped: SUPABASE_URL and SUPABASE_ANON_KEY not set");
    return;
  }
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/leaderboard?select=*&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.text();
    const isArray = body.trim().startsWith("[");
    record("the database answers", response.status === 200 && isArray, response.status === 200 ? (isArray ? "leaderboard view answered with a row set" : `200 but not a row set: ${body.slice(0, 80)}`) : `status ${response.status}`);
  } catch (error) {
    record("the database answers", false, `request failed: ${error.message}`);
  }
}

async function checkErrorRate() {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!token || !ref) {
    record("clients are not erroring", true, "skipped: SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF not set");
    return;
  }
  const budget = Number(process.env.SUPABASE_ERROR_BUDGET ?? "25");
  try {
    const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: "select count(*)::int as n from public.client_errors where last_seen > now() - interval '1 hour'" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await response.text();
    if (!response.ok) {
      record("clients are not erroring", false, `query failed (${response.status}): ${text.slice(0, 120)}`);
      return;
    }
    const count = JSON.parse(text)?.[0]?.n ?? 0;
    record("clients are not erroring", count <= budget, `${count} client errors in the last hour (budget ${budget})`);
  } catch (error) {
    record("clients are not erroring", false, `request failed: ${error.message}`);
  }
}

const html = await checkSite();
await checkDeepRoute();
if (html) await checkAssets(html);
await checkCsp(html);
await checkDatabase();
await checkErrorRate();

const failed = results.filter((result) => !result.ok);
if (asJson) {
  console.log(JSON.stringify({ base: BASE, ok: failed.length === 0, checks: results }, null, 2));
} else {
  for (const result of results) console.log(`${result.ok ? "ok  " : "FAIL"} ${result.name}: ${result.detail}`);
  console.log(failed.length === 0 ? `\n${BASE} is up.` : `\n${failed.length} check(s) failed on ${BASE}.`);
}
process.exit(failed.length === 0 ? 0 : 1);
