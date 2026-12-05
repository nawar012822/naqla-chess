// Prints the puzzle catalogue as SQL, so the database copy of the bank is generated from the
// shipped content instead of being typed twice. docs/migrations/2026-12-05-puzzles.sql embeds
// this block, and tests/puzzles.test.mjs fails when the two drift apart.
// Usage: node scripts/puzzle-seed.mjs
import { puzzles } from "../src/content/puzzles.ts";

const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";

const rows = puzzles.map((puzzle) => {
  const line = JSON.stringify(puzzle.line);
  return `  (${quote(puzzle.id)}, ${quote(puzzle.theme)}, ${puzzle.level}, ${puzzle.rating}, ${quote(puzzle.fen)}, ${quote(line)}::jsonb, true)`;
});

console.log("insert into public.puzzles (id, theme, level, rating, fen, line, active) values");
console.log(rows.join(",\n"));
console.log("on conflict (id) do update set");
console.log("  theme = excluded.theme,");
console.log("  level = excluded.level,");
console.log("  rating = excluded.rating,");
console.log("  fen = excluded.fen,");
console.log("  line = excluded.line,");
console.log("  active = excluded.active;");
