#!/usr/bin/env node
/**
 * Free backup of the NAQLA Supabase project (the free plan has no automatic backups).
 *
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... node scripts/backup.mjs [outDir]
 *
 * It only READS. For every public table it writes the rows as JSON, plus a schema snapshot
 * (columns, primary keys), the row level security flags and policies, and the source of the
 * public functions. A manifest records row counts and a sha256 per file, so a restore can prove
 * nothing was lost. Tables listed in SKIP_TABLES hold secrets and are never written.
 *
 * Backups contain players' personal data. They are written under backups/ (git-ignored): keep
 * them private and never commit or upload them to a public place.
 * Not covered: auth.users (emails and password hashes) and storage files. For a full database
 * dump use pg_dump with the database connection string (see docs/operations.md).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

export const SKIP_TABLES = new Set(["push_config"]);

export async function runQuery(token, ref, query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`query failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const SCHEMA_SQL = `
select c.relname as table_name, c.relrowsecurity as rls,
  (select json_agg(json_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'notnull', a.attnotnull) order by a.attnum)
     from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as columns,
  (select json_agg(a.attname order by array_position(i.indkey::int2[], a.attnum))
     from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
     where i.indrelid = c.oid and i.indisprimary) as pk
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' order by 1`;

const POLICIES_SQL = `select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2`;
const FUNCTIONS_SQL = `select p.proname as name, pg_get_functiondef(p.oid) as source from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f' order by 1`;

const sha = (text) => createHash("sha256").update(text).digest("hex");

export async function backup({ token, ref, outDir }) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(outDir, stamp);
  await mkdir(path.join(dir, "data"), { recursive: true });
  const manifest = { createdAt: new Date().toISOString(), project: ref, files: {}, rows: {}, skipped: [...SKIP_TABLES] };
  const put = async (name, value) => {
    const text = JSON.stringify(value, null, 1);
    await writeFile(path.join(dir, name), text);
    manifest.files[name] = sha(text);
  };

  const tables = (await runQuery(token, ref, SCHEMA_SQL)).filter((t) => !SKIP_TABLES.has(t.table_name));
  await put("schema.json", tables);
  await put("policies.json", await runQuery(token, ref, POLICIES_SQL));
  await put("functions.json", await runQuery(token, ref, FUNCTIONS_SQL));
  for (const table of tables) {
    const name = table.table_name;
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`unexpected table name ${name}`);
    const rows = await runQuery(token, ref, `select * from public."${name}"`);
    manifest.rows[name] = rows.length;
    await put(`data/${name}.json`, rows);
  }
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 1));
  return { dir, manifest };
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!token || !ref) {
    console.error("Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF.");
    process.exit(2);
  }
  const { dir, manifest } = await backup({ token, ref, outDir: process.argv[2] ?? "backups" });
  const total = Object.values(manifest.rows).reduce((a, b) => a + b, 0);
  console.log(`Backup written to ${dir}: ${Object.keys(manifest.rows).length} tables, ${total} rows.`);
}
