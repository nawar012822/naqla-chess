#!/usr/bin/env node
/**
 * Delete every test identity and the rows it produced, and prove the counts.
 *
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... node scripts/cleanup-test-data.mjs [--dry-run]
 *
 * Prints the counts before and after. Exits non-zero if a test account, a test tournament, or the
 * owner's own account is missing afterwards, so a sweep that deleted too little and a sweep that
 * deleted too much both fail loudly. The statements live in cleanup-test-data.sql.
 *
 * --dry-run runs that file for real and rolls it back: every statement is executed by Postgres, so
 * a missing column or a view that cannot be deleted from shows up now instead of at the moment you
 * meant to clean up. Nothing is deleted in a dry run.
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
  if (!response.ok) throw new Error(`query failed (${response.status}): ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : [];
};

const TEST_PATTERN = `(email like 'naqla.%@example.com' or email like 'probe-%@naqla.test'
     or email like 'twodevice@naqla.test' or email like 'notif.test%@example.com'
     or email like 'qa.game%@example.com' or email like 'loadtest.%' or email like 'keyprobe.%'
     or email like 'loadprobe.%' or email like 'oneuser.%' or email like 'coach.check.%@example.com')`;
const TEST_TOURNAMENT = `(name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%')`;

const COUNTS = `
select
  (select count(*)::int from auth.users) users,
  (select count(*)::int from auth.users where ${TEST_PATTERN}) test_users,
  (select count(*)::int from auth.users where email in ('ahmadnawar012822@gmail.com', 'ahmadnawar012822+mostafa@gmail.com')) real_accounts,
  (select count(*)::int from public.profiles) profiles,
  (select count(*)::int from public.notifications) notifications,
  (select count(*)::int from public.posts) posts,
  (select count(*)::int from public.online_games) games,
  (select count(*)::int from public.tournaments) tournaments,
  (select count(*)::int from public.tournaments where ${TEST_TOURNAMENT}) test_tournaments,
  (select count(*)::int from public.reviews) reviews,
  (select count(*)::int from storage.objects) storage_objects`;

const before = (await run(COUNTS))[0];
console.log("before:", JSON.stringify(before));

const sql = await readFile(new URL("./cleanup-test-data.sql", import.meta.url), "utf8");
if (!sql.includes("commit;")) {
  console.error("cleanup-test-data.sql must end in commit; for the real run.");
  process.exit(2);
}

if (dryRun) {
  // Every statement runs; the transaction is thrown away at the end.
  await run(sql.replace(/commit;\s*$/, "rollback;"));
  const unchanged = (await run(COUNTS))[0];
  const same = JSON.stringify(unchanged) === JSON.stringify(before);
  console.log("dry run: every statement executed and rolled back; counts", same ? "unchanged" : "CHANGED - do not trust this run");
  process.exit(same ? 0 : 1);
}

await run(sql);

const after = (await run(COUNTS))[0];
console.log("after: ", JSON.stringify(after));

const problems = [];
if (after.test_users > 0) problems.push(`${after.test_users} test accounts still exist`);
if (after.test_tournaments > 0) problems.push(`${after.test_tournaments} test tournaments still exist`);
if (after.real_accounts < 2) problems.push(`only ${after.real_accounts} of the owner's 2 real accounts are still there - stop and check`);
if (problems.length > 0) {
  console.error(problems.join("; "));
  process.exit(1);
}

if (after.storage_objects > 0) {
  console.log(`${after.storage_objects} storage object(s) remain; they cannot be deleted without the service_role key (see the handover note).`);
}
console.log("clean: no test accounts, no test tournaments, both real accounts intact.");
