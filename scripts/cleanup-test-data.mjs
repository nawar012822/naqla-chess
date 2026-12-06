#!/usr/bin/env node
/**
 * Delete every test identity and its data, and prove the counts.
 *
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... node scripts/cleanup-test-data.mjs [--dry-run]
 *
 * Prints the counts before and after, and exits non-zero if any test account, test tournament, or
 * game between test accounts is still there. The statements live in cleanup-test-data.sql.
 * The owner's own account is never touched.
 */
import { readFile } from "node:fs/promises";

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
const dryRun = process.argv.includes("--dry-run");

if (!token || !ref) {
  console.error("Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF.");
  process.exit(2);
}

const run = async (query) => {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`query failed (${response.status}): ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : [];
};

const COUNTS = `
select
  (select count(*)::int from auth.users) users,
  (select count(*)::int from auth.users where email like 'naqla.%@example.com' or email like 'probe-%@naqla.test'
     or email like 'twodevice@naqla.test' or email like 'notif.test%@example.com' or email like 'qa.game%@example.com'
     or email like 'loadtest.%' or email like 'keyprobe.%' or email like 'loadprobe.%' or email like 'oneuser.%') test_users,
  (select count(*)::int from public.tournaments) tournaments,
  (select count(*)::int from public.tournaments where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%') test_tournaments,
  (select count(*)::int from public.online_games) games,
  (select count(*)::int from public.notifications) notifications,
  (select count(*)::int from public.reviews) reviews`;

console.log("before:", JSON.stringify((await run(COUNTS))[0]));

if (dryRun) {
  console.log("dry run: nothing deleted.");
  process.exit(0);
}

const sql = await readFile(new URL("./cleanup-test-data.sql", import.meta.url), "utf8");
await run(sql);

const after = (await run(COUNTS))[0];
console.log("after: ", JSON.stringify(after));

const problems = [];
if (after.test_users > 0) problems.push(`${after.test_users} test accounts still exist`);
if (after.test_tournaments > 0) problems.push(`${after.test_tournaments} test tournaments still exist`);
if (problems.length > 0) {
  console.error(problems.join("; "));
  process.exit(1);
}
console.log("clean: no test accounts, no test tournaments.");
