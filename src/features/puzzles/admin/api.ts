import { supabaseClient } from "../../../lib/supabase.ts";

/**
 * Puzzle management for the admin panel. Every call goes to a security-definer function in the
 * database: the browser never decides who may read or change a puzzle, it only shows what the
 * server allowed. A refusal arrives as 42501 and is reported as "forbidden".
 */
export type AdminFail = "forbidden" | "invalid" | "offline" | "failed";
export type AdminResult<T> = { ok: true; value: T } | { ok: false; reason: AdminFail };

export type PuzzleRow = {
  id: string;
  theme: string;
  level: number;
  rating: number;
  active: boolean;
  attempts: number;
  solved: number;
  lastAttempt: string | null;
};

export type PuzzleSummary = {
  total: number;
  active: number;
  inactive: number;
  attempts: number;
  solved: number;
  byTheme: Record<string, number>;
};

export type PuzzleStatusFilter = "all" | "active" | "inactive";

function reasonFor(error: { code?: string; message?: string } | null): AdminFail {
  const code = String(error?.code ?? "");
  const message = String(error?.message ?? "");
  if (code === "42501" || /forbidden|sign in required/i.test(message)) return "forbidden";
  if (code === "22023" || /unknown|bad puzzle/i.test(message)) return "invalid";
  if (/offline/i.test(message)) return "offline";
  return "failed";
}

async function call<T>(name: string, args: Record<string, unknown>): Promise<AdminResult<T>> {
  try {
    const client = await supabaseClient();
    if (!client) return { ok: false, reason: "offline" };
    const { data, error } = await client.rpc(name, args);
    if (error) return { ok: false, reason: reasonFor(error) };
    return { ok: true, value: data as T };
  } catch {
    return { ok: false, reason: "offline" };
  }
}

export function loadPuzzleRows(query: string, theme: string | null, status: PuzzleStatusFilter): Promise<AdminResult<PuzzleRow[]>> {
  return call<PuzzleRow[]>("admin_puzzle_list", {
    p_query: query.trim() === "" ? null : query.trim(),
    p_theme: theme,
    p_status: status,
  });
}

export function loadPuzzleSummary(): Promise<AdminResult<PuzzleSummary>> {
  return call<PuzzleSummary>("admin_puzzle_summary", {});
}

export function setPuzzleActive(id: string, active: boolean): Promise<AdminResult<{ id: string; active: boolean }>> {
  return call<{ id: string; active: boolean }>("admin_puzzle_set_active", { p_puzzle_id: id, p_active: active });
}

// ---------------------------------------------------------------------------
// authoring: create, edit, delete, and the read the site itself uses
// ---------------------------------------------------------------------------

export type AuthoredPuzzle = {
  id: string;
  theme: string;
  level: number;
  rating: number;
  fen: string;
  line: string[];
  active: boolean;
  titleAr: string | null;
  titleEn: string | null;
  goalAr: string | null;
  goalEn: string | null;
  explainAr: string | null;
  explainEn: string | null;
  attempts?: number;
};

export type SavePuzzleInput = {
  id: string;
  theme: string;
  rating: number;
  fen: string;
  line: string[];
  titleAr: string;
  titleEn: string;
  goalAr: string;
  goalEn: string;
  explainAr: string;
  explainEn: string;
  active: boolean;
  creating: boolean;
};

export function loadAuthoredPuzzle(id: string): Promise<AdminResult<AuthoredPuzzle>> {
  return call<AuthoredPuzzle>("admin_puzzle_get", { p_id: id });
}

export function savePuzzle(input: SavePuzzleInput): Promise<AdminResult<{ id: string; level: number; rating: number; active: boolean; created: boolean }>> {
  return call("admin_puzzle_save", {
    p_id: input.id,
    p_theme: input.theme,
    p_rating: input.rating,
    p_fen: input.fen,
    p_line: input.line,
    p_title_ar: input.titleAr || null,
    p_title_en: input.titleEn || null,
    p_goal_ar: input.goalAr || null,
    p_goal_en: input.goalEn || null,
    p_explain_ar: input.explainAr || null,
    p_explain_en: input.explainEn || null,
    p_active: input.active,
    p_create: input.creating,
  });
}

export function deletePuzzle(id: string): Promise<AdminResult<{ id: string; deleted: boolean }>> {
  return call<{ id: string; deleted: boolean }>("admin_puzzle_delete", { p_id: id });
}

/**
 * The puzzles an administrator authored, as the site reads them. Public on purpose: it returns only
 * published rows that carry player-facing text, which is the same text a player reads on the card.
 */
export async function loadAuthoredBank(): Promise<AuthoredPuzzle[]> {
  try {
    const client = await supabaseClient();
    if (!client) return [];
    const { data, error } = await client.rpc("puzzle_authored");
    if (error || !Array.isArray(data)) return [];
    return data as AuthoredPuzzle[];
  } catch {
    return [];
  }
}
