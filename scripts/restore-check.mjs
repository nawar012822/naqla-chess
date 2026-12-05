#!/usr/bin/env node
/**
 * Proves a backup can be restored, WITHOUT touching production.
 *
 *   node scripts/restore-check.mjs backups/<timestamp>
 *
 * It builds an empty in-memory Postgres (PGlite, runs locally, nothing to install or pay for),
 * recreates every table from schema.json, loads every data file, then checks each table's row
 * count and each file's sha256 against manifest.json. It exits non-zero on any mismatch.
 * Foreign keys, defaults and policies are not recreated: this checks the data round trip.
 */
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const q = (id) => `"${id.replace(/"/g, '""')}"`;
const sha = (text) => createHash("sha256").update(text).digest("hex");

export function createTableSql(table) {
  const cols = table.columns.map((c) => `${q(c.name)} ${c.type}${c.notnull ? " not null" : ""}`);
  if (table.pk?.length) cols.push(`primary key (${table.pk.map(q).join(", ")})`);
  return `create table ${q(table.table_name)} (${cols.join(", ")})`;
}

export async function restoreInto(db, dir) {
  const read = (name) => readFile(path.join(dir, name), "utf8");
  const manifest = JSON.parse(await read("manifest.json"));
  const problems = [];
  for (const [name, hash] of Object.entries(manifest.files)) {
    if (sha(await read(name)) !== hash) problems.push(`checksum mismatch: ${name}`);
  }
  const schema = JSON.parse(await read("schema.json"));
  for (const table of schema) {
    await db.exec(createTableSql(table));
    const rows = JSON.parse(await read(`data/${table.table_name}.json`));
    if (rows.length) {
      await db.query(
        `insert into ${q(table.table_name)} select * from jsonb_populate_recordset(null::${q(table.table_name)}, $1::jsonb)`,
        [JSON.stringify(rows)],
      );
    }
    const { rows: counted } = await db.query(`select count(*)::int as n from ${q(table.table_name)}`);
    if (counted[0].n !== manifest.rows[table.table_name]) {
      problems.push(`${table.table_name}: restored ${counted[0].n} rows, backup has ${manifest.rows[table.table_name]}`);
    }
  }
  return { tables: schema.length, rows: Object.values(manifest.rows).reduce((a, b) => a + b, 0), problems };
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("Usage: node scripts/restore-check.mjs <backup directory>");
    process.exit(2);
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  const result = await restoreInto(db, dir);
  if (result.problems.length) {
    console.error(result.problems.join("\n"));
    process.exit(1);
  }
  console.log(`Restore OK into a scratch database: ${result.tables} tables, ${result.rows} rows, all counts and checksums match.`);
}
