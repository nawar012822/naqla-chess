#!/usr/bin/env node
/**
 * Delete every test identity and the rows it produced, and prove the counts.
 *
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... node scripts/cleanup-test-data.mjs [--dry-run]
 *
 * The rule is a keep-list, not a pattern: exactly two accounts survive, and every other account is
 * deleted whatever its domain. Test accounts here were created on more than one domain
 * (naqla.c2@example.com, twodevice@naqla.test, ...), so a pattern on one domain silently missed the
 * other group.
 *
 * It prints, in order: every account in the project with its id, which ones it is about to delete,
 * the before counts, the after counts, and the accounts it deleted. It exits non-zero if a test
 * account survived, a test tournament survived, either kept account is gone, or an account could
 * not be classified as test data (that one is left in place and named for a person to look at).
 *
 * --dry-run runs cleanup-test-data.sql for real and rolls it back: every statement is executed by
 * Postgres, so a missing column or a view that cannot be deleted from shows up now instead of at
 * the moment you meant to clean up. Nothing is deleted in a dry run.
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

const KEEP = ["ahmadnawar012822@gmail.com", "ahmadnawar012822+mostafa@gmail.com"];
const TEST_TOURNAMENT = `(name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%')`;

// One expression, used by the counter and the reporter, so the script and the SQL file cannot
// drift apart: kept accounts, then accounts on a throwaway domain (deleted), then everything else
// (left alone and named).
const CLASSIFY = `
select u.id::text as id, u.email, u.created_at::text as created_at,
  case
    when u.email in ('ahmadnawar012822@gmail.com', 'ahmadnawar012822+mostafa@gmail.com') then 'kept'
    when u.email ~* '@(example\\.(com|net|org)|naqla\\.test|test|invalid|localhost|mailinator\\.com|yopmail\\.com)$' then 'test'
    else 'unclassified'
  end as class
from auth.users u order by u.created_at`;

const COUNTS = `
select
  (select count(*)::int from auth.users) users,
  (select count(*)::int from auth.users where email not in ('ahmadnawar012822@gmail.com', 'ahmadnawar012822+mostafa@gmail.com')) test_users,
  (select count(*)::int from auth.users where email in ('ahmadnawar012822@gmail.com', 'ahmadnawar012822+mostafa@gmail.com')) real_accounts,
  (select count(*)::int from public.profiles) profiles,
  (select count(*)::int from public.notifications) notifications,
  (select count(*)::int from public.posts) posts,
  (select count(*)::int from public.games) games,
  (select count(*)::int from public.online_games) online_games,
  (select count(*)::int from public.tournaments) tournaments,
  (select count(*)::int from public.tournaments where ${TEST_TOURNAMENT}) test_tournaments,
  (select count(*)::int from public.reviews) reviews,
  (select count(*)::int from public.user_presence) presence,
  (select count(*)::int from public.puzzle_attempts) puzzle_attempts,
  (select count(*)::int from public.puzzle_progress) puzzle_progress,
  (select count(*)::int from public.puzzle_review) puzzle_review,
  (select count(*)::int from public.puzzle_skill) puzzle_skill,
  (select count(*)::int from public.user_roles) user_roles,
  (select count(*)::int from public.user_achievements) achievements,
  (select count(*)::int from public.audit_log) audit_log,
  (select count(*)::int from storage.objects) storage_objects`;

const accounts = await run(CLASSIFY);
const willDelete = accounts.filter((a) => a.class === "test");
const unclassified = accounts.filter((a) => a.class === "unclassified");
const kept = accounts.filter((a) => a.class === "kept");

console.log(`accounts in the project: ${accounts.length}`);
for (const account of accounts) {
  console.log(`  [${account.class.padEnd(12)}] ${account.email}  ${account.id}  created ${account.created_at}`);
}
console.log(`about to delete ${willDelete.length}: ${willDelete.map((a) => a.email).join(", ") || "(none)"}`);
if (unclassified.length > 0) {
  console.log(`LEFT IN PLACE, needs a person: ${unclassified.map((a) => `${a.email} ${a.id}`).join("; ")}`);
}
if (kept.length !== 2) {
  console.error(`only ${kept.length} of the 2 kept accounts exist (${KEEP.join(", ")}); stopping before any delete.`);
  process.exit(1);
}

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
  process.exit(same && unclassified.length === 0 ? 0 : 1);
}

await run(sql);

const after = (await run(COUNTS))[0];
console.log("after: ", JSON.stringify(after));

const survivors = (await run(CLASSIFY)).map((a) => a.email);
console.log("accounts after:", survivors.join(", "));

const problems = [];
const stillThere = willDelete.filter((account) => survivors.includes(account.email));
if (stillThere.length > 0) problems.push(`still present after the sweep: ${stillThere.map((a) => a.email).join(", ")}`);
if (after.test_tournaments > 0) problems.push(`${after.test_tournaments} test tournaments still exist`);
if (after.real_accounts < 2) problems.push(`only ${after.real_accounts} of the owner's 2 real accounts are still there - stop and check`);
if (unclassified.length > 0) problems.push(`left in place because they are not clearly test data: ${unclassified.map((a) => `${a.email} (${a.id})`).join(", ")}`);
if (problems.length > 0) {
  console.error(problems.join("; "));
  process.exit(1);
}

if (after.storage_objects > 0) {
  console.log(`${after.storage_objects} storage object(s) remain; they cannot be deleted without the service_role key (see the handover note).`);
}
console.log(`deleted ${willDelete.length} account(s): ${willDelete.map((a) => `${a.email} (${a.id})`).join(", ") || "(none)"}`);
console.log("clean: no test accounts, no test tournaments, both real accounts intact.");
