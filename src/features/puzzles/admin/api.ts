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
