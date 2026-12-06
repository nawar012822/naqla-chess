import { Chess } from "chess.js";
import { levelForRating } from "../rating.ts";

/**
 * Authoring checks for a puzzle an administrator types in.
 *
 * The bank's own rules are applied here before anything is written: a FEN that parses, a solution
 * line whose every move is legal in the position it is played from, a line that ends on the
 * solver's move, and a mate puzzle that really ends in mate. The database re-checks the shape of
 * all of this on its own; this is the part that needs a chess engine.
 *
 * What this cannot do is prove a puzzle is good the way the shipped bank is proven (a depth-20
 * engine pass on every line). That is reported as a warning, never silently skipped.
 */

export const AUTHORING_THEMES = ["tactic", "mate", "attack", "defense", "endgame"] as const;
export type AuthoringTheme = (typeof AUTHORING_THEMES)[number];

export type PuzzleDraft = {
  id: string;
  theme: string;
  rating: string;
  fen: string;
  moves: string;
  titleAr: string;
  titleEn: string;
  goalAr: string;
  goalEn: string;
  explainAr: string;
  explainEn: string;
};

export type Problem = { code: string; detail?: string };

export type DraftCheck = {
  ok: boolean;
  problems: Problem[];
  warnings: Problem[];
  line: string[];
  level: number;
  sideToMove: "w" | "b" | null;
};

export const EMPTY_DRAFT: PuzzleDraft = {
  id: "",
  theme: "mate",
  rating: "800",
  fen: "",
  moves: "",
  titleAr: "",
  titleEn: "",
  goalAr: "",
  goalEn: "",
  explainAr: "",
  explainEn: "",
};

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** Split a typed line into moves. Commas and stray spaces are tolerated; nothing else is. */
export function splitMoves(text: string): string[] {
  return text
    .replace(/,/g, " ")
    .split(/\s+/)
    .map((move) => move.trim().toLowerCase())
    .filter((move) => move.length > 0);
}

/**
 * Replay the line on the position. Returns the first ply that cannot be played, if any.
 * Index 0 is the solver's move, index 1 the reply the puzzle plays back, and so on.
 */
export function replay(fen: string, line: string[]): { ok: boolean; failedAt?: number; finalFen?: string } {
  let game: Chess;
  try {
    game = new Chess(fen);
  } catch {
    return { ok: false, failedAt: 0 };
  }
  for (let index = 0; index < line.length; index += 1) {
    const move = line[index];
    try {
      game.move({ from: move.slice(0, 2), to: move.slice(2, 4), ...(move.length > 4 ? { promotion: move.slice(4, 5) } : {}) });
    } catch {
      return { ok: false, failedAt: index };
    }
  }
  return { ok: true, finalFen: game.fen() };
}

/** The position a player sees, and the side they play, or null when the FEN is unusable. */
export function previewPosition(fen: string): { board: ReturnType<Chess["board"]>; sideToMove: "w" | "b" } | null {
  try {
    const game = new Chess(fen);
    return { board: game.board(), sideToMove: game.turn() };
  } catch {
    return null;
  }
}

export function checkDraft(draft: PuzzleDraft, options: { creating: boolean; shippedIds: string[] }): DraftCheck {
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  const line = splitMoves(draft.moves);
  const rating = Number(draft.rating);
  const fen = draft.fen.trim();

  const id = draft.id.trim();
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(id)) problems.push({ code: "id-shape" });
  if (options.shippedIds.includes(id)) problems.push({ code: "id-taken" });
  if (!AUTHORING_THEMES.includes(draft.theme as AuthoringTheme)) problems.push({ code: "theme" });
  if (!Number.isFinite(rating) || rating < 400 || rating > 3000) problems.push({ code: "rating" });
  if (!draft.goalAr.trim() && !draft.goalEn.trim()) problems.push({ code: "goal-missing" });

  let sideToMove: "w" | "b" | null = null;
  let fenOk = false;
  if (fen === "") {
    problems.push({ code: "fen" });
  } else {
    try {
      const game = new Chess(fen);
      sideToMove = game.turn();
      fenOk = true;
      if (game.isCheckmate()) problems.push({ code: "fen-mated" });
      if (game.isStalemate()) problems.push({ code: "fen-stalemate" });
    } catch {
      problems.push({ code: "fen" });
    }
  }

  if (line.length === 0) {
    problems.push({ code: "line-empty" });
  } else {
    const badShape = line.find((move) => !UCI.test(move));
    if (badShape) problems.push({ code: "line-shape", detail: badShape });
    if (line.length % 2 === 0) problems.push({ code: "line-ends-on-reply" });
  }

  if (fenOk && line.length > 0 && line.every((move) => UCI.test(move))) {
    const result = replay(fen, line);
    if (!result.ok) problems.push({ code: "line-illegal", detail: String((result.failedAt ?? 0) + 1) });
    else if (draft.theme === "mate" && result.finalFen) {
      const final = new Chess(result.finalFen);
      if (!final.isCheckmate()) problems.push({ code: "mate-not-mate" });
    }
    if (result.ok && draft.theme !== "mate") warnings.push({ code: "no-deep-proof" });
  }

  return {
    ok: problems.length === 0,
    problems,
    warnings,
    line,
    level: Number.isFinite(rating) ? levelForRating(rating) : 1,
    sideToMove,
  };
}

/** One pasted puzzle. Pipe separated so a FEN keeps its spaces. */
export type ImportRow = { index: number; draft: PuzzleDraft | null; problem?: string };

export const IMPORT_COLUMNS =
  "id | fen | moves | theme | rating | title ar | title en | goal ar | goal en | explain ar | explain en";

export function parseImport(text: string): ImportRow[] {
  return text
    .split("\n")
    .map((raw, index) => ({ raw: raw.trim(), index }))
    .filter((row) => row.raw.length > 0 && !row.raw.startsWith("#"))
    .map((row) => {
      const cells = row.raw.split("|").map((cell) => cell.trim());
      if (cells.length < 5) return { index: row.index + 1, draft: null, problem: "columns" };
      const [id, fen, moves, theme, rating, titleAr, titleEn, goalAr, goalEn, explainAr, explainEn] = cells;
      return {
        index: row.index + 1,
        draft: {
          id: id ?? "",
          fen: fen ?? "",
          moves: moves ?? "",
          theme: theme ?? "",
          rating: rating ?? "",
          titleAr: titleAr ?? "",
          titleEn: titleEn ?? "",
          goalAr: goalAr ?? "",
          goalEn: goalEn ?? "",
          explainAr: explainAr ?? "",
          explainEn: explainEn ?? "",
        },
      };
    });
}

export type ImportReport = {
  total: number;
  valid: number;
  invalid: number;
  rows: { index: number; id: string; problems: Problem[] }[];
  drafts: PuzzleDraft[];
};

/** The dry run: everything is checked, nothing is written. */
export function dryRunImport(text: string, options: { shippedIds: string[] }): ImportReport {
  const parsed = parseImport(text);
  const rows: ImportReport["rows"] = [];
  const drafts: PuzzleDraft[] = [];
  const seen = new Set<string>();
  for (const row of parsed) {
    if (!row.draft) {
      rows.push({ index: row.index, id: "", problems: [{ code: row.problem ?? "columns" }] });
      continue;
    }
    const check = checkDraft(row.draft, { creating: true, shippedIds: options.shippedIds });
    const problems = [...check.problems];
    if (seen.has(row.draft.id.trim())) problems.push({ code: "id-duplicate" });
    seen.add(row.draft.id.trim());
    if (problems.length === 0) drafts.push(row.draft);
    rows.push({ index: row.index, id: row.draft.id.trim(), problems });
  }
  return {
    total: rows.length,
    valid: rows.filter((row) => row.problems.length === 0).length,
    invalid: rows.filter((row) => row.problems.length > 0).length,
    rows,
    drafts,
  };
}
