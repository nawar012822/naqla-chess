import { supabaseClient } from "../../lib/supabase.ts";

/**
 * The achievements side of the admin panel (spec 5.16, user management). The product grants
 * achievements only from stored events; these calls let an administrator correct a record, and
 * the database writes every change to audit_log with the reason.
 */

export type AchievementUser = {
  id: string;
  handle: string;
  display_name: string | null;
  earned_count: number;
  last_earned_at: string | null;
};

export type AchievementHeld = { code: string; earned_at: string };

export type AchievementHistoryEntry = {
  at: string;
  action: string;
  target_email: string | null;
  code: string | null;
  reason: string | null;
  handle: string | null;
  /** Who did it, copied into the row so it survives the deletion of that staff account. */
  actor?: string | null;
  changed: boolean;
};

export type AdminAchievementFailure = "not-admin" | "unknown-achievement" | "missing-user" | "offline" | "failed";

type Result<T> = { ok: true; data: T } | { ok: false; reason: AdminAchievementFailure };

function reasonFor(message: string | undefined): AdminAchievementFailure {
  const text = (message ?? "").toLowerCase();
  if (text.includes("not-admin")) return "not-admin";
  if (text.includes("unknown-achievement")) return "unknown-achievement";
  if (text.includes("missing-user")) return "missing-user";
  return "failed";
}

async function call<T>(name: string, args: Record<string, unknown>): Promise<Result<T>> {
  const client = await supabaseClient();
  if (!client) return { ok: false, reason: "offline" };
  const { data, error } = await client.rpc(name, args);
  if (error) return { ok: false, reason: reasonFor(error.message) };
  return { ok: true, data: data as T };
}

export async function searchAchievementUsers(query: string, limit = 20): Promise<Result<AchievementUser[]>> {
  const result = await call<AchievementUser[]>("admin_achievement_search", {
    p_query: query.trim() === "" ? null : query.trim(),
    p_limit: limit,
  });
  if (!result.ok) return result;
  const rows = Array.isArray(result.data) ? result.data : [];
  return { ok: true, data: rows.filter((row) => row && typeof row.id === "string" && typeof row.handle === "string") };
}

export async function loadHeldAchievements(userId: string): Promise<Result<AchievementHeld[]>> {
  const result = await call<AchievementHeld[]>("admin_achievement_of", { p_user: userId });
  if (!result.ok) return result;
  const rows = Array.isArray(result.data) ? result.data : [];
  return { ok: true, data: rows.filter((row) => row && typeof row.code === "string") };
}

export async function grantAchievement(userId: string, code: string, reason: string): Promise<Result<{ changed: boolean }>> {
  const result = await call<{ ok?: boolean; changed?: boolean; error?: string }>("admin_achievement_grant", {
    p_user: userId,
    p_code: code,
    p_reason: reason.trim() === "" ? null : reason.trim(),
  });
  if (!result.ok) return result;
  return { ok: true, data: { changed: result.data?.changed === true } };
}

export async function revokeAchievement(userId: string, code: string, reason: string): Promise<Result<{ changed: boolean }>> {
  const result = await call<{ ok?: boolean; changed?: boolean; error?: string }>("admin_achievement_revoke", {
    p_user: userId,
    p_code: code,
    p_reason: reason.trim() === "" ? null : reason.trim(),
  });
  if (!result.ok) return result;
  return { ok: true, data: { changed: result.data?.changed === true } };
}

export async function loadAchievementHistory(limit = 20): Promise<Result<AchievementHistoryEntry[]>> {
  const result = await call<AchievementHistoryEntry[]>("admin_achievement_history", { p_limit: limit });
  if (!result.ok) return result;
  return { ok: true, data: Array.isArray(result.data) ? result.data : [] };
}
