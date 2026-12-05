import { supabaseClient } from "../../lib/supabase.ts";

export async function loadMyRoles(): Promise<StaffRole[]> {
  try {
    const client = await supabaseClient();
    if (!client) return [];
    const { data, error } = await client.rpc("my_roles");
    if (error || !data) return [];
    return (data as string[]).filter((role): role is StaffRole => typeof role === "string") as StaffRole[];
  } catch {
    return [];
  }
}

export type OwnerStats = { profiles: number; games: number; reviews: number; admins: number };
export type StaffRole = "owner" | "admin" | "moderator" | "coach" | "user";
export type ManagedUser = { id: string; email: string; role: StaffRole; status: string; games: number };
export type AuditEntry = { id: number; action: string; target_email: string | null; detail: Record<string, unknown>; created_at: string; actor_id: string | null };

/**
 * Every check here is the database's answer, not the browser's: `admin_stats()` and
 * `owner_user_list()` are security-definer functions that refuse anyone without the role,
 * and `set_user_role()` raises a permission error for anyone but the owner.
 */
export async function loadOwnerStats(): Promise<OwnerStats | null> {
  try {
    const client = await supabaseClient();
    if (!client) return null;
    const { data: auth } = await client.auth.getUser();
    if (!auth.user) return null;
    const { data, error } = await client.rpc("admin_stats");
    if (error || !data) return null;
    const stats = data as Record<string, unknown>;
    const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));
    return { profiles: num(stats.profiles), games: num(stats.games), reviews: num(stats.reviews), admins: num(stats.admins) };
  } catch {
    return null;
  }
}

export async function loadManagedUsers(): Promise<ManagedUser[]> {
  try {
    const client = await supabaseClient();
    if (!client) return [];
    const { data, error } = await client.rpc("owner_user_list");
    if (error || !data) return [];
    return (data as ManagedUser[]).map((row) => ({ ...row, games: Number(row.games ?? 0) }));
  } catch {
    return [];
  }
}

export async function loadAuditLog(limit = 20): Promise<AuditEntry[]> {
  try {
    const client = await supabaseClient();
    if (!client) return [];
    const { data, error } = await client.from("audit_log").select("id, action, target_email, detail, created_at, actor_id").order("id", { ascending: false }).limit(limit);
    if (error || !data) return [];
    return data as AuditEntry[];
  } catch {
    return [];
  }
}

export type RoleChangeResult = { ok: true; role: string } | { ok: false; reason: "forbidden" | "noAccount" | "failed" };

export async function setUserRole(email: string, role: StaffRole): Promise<RoleChangeResult> {
  try {
    const client = await supabaseClient();
    if (!client) return { ok: false, reason: "failed" };
    const { data, error } = await client.rpc("set_user_role", { target_email: email, new_role: role });
    if (error) {
      const code = String((error as { code?: string }).code ?? "");
      const message = String(error.message ?? "");
      if (code === "42501") return { ok: false, reason: "forbidden" };
      if (code === "P0002" || message.includes("no account")) return { ok: false, reason: "noAccount" };
      return { ok: false, reason: "failed" };
    }
    return { ok: true, role: String((data as { role?: string })?.role ?? role) };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export type ModContent = { kind: "game" | "review"; id: string; owner_email: string | null; label: string; created_at: string; hidden: boolean; reason: string | null };
export type ModUser = { id: string; email: string; role: StaffRole; status: string; suspended_until: string | null; games: number };

/** Moderation queue and member list. Both functions refuse anyone the database does not rate. */
export async function loadModeration(): Promise<{ content: ModContent[]; users: ModUser[] } | null> {
  try {
    const client = await supabaseClient();
    if (!client) return null;
    const [content, users] = await Promise.all([client.rpc("mod_content_list", { max_rows: 20 }), client.rpc("mod_user_list", { max_rows: 30 })]);
    if (content.error || users.error) return null;
    return {
      content: ((content.data ?? []) as ModContent[]).map((row) => ({ ...row, hidden: Boolean(row.hidden) })),
      users: ((users.data ?? []) as ModUser[]).map((row) => ({ ...row, games: Number(row.games ?? 0) })),
    };
  } catch {
    return null;
  }
}

export async function setContentHidden(kind: string, id: string, hide: boolean, note?: string): Promise<boolean> {
  try {
    const client = await supabaseClient();
    if (!client) return false;
    const { error } = await client.rpc("mod_set_content_hidden", { target_kind: kind, target_id: id, hide, note: note ?? null });
    return !error;
  } catch {
    return false;
  }
}

export async function setUserStatus(email: string, status: "active" | "suspended", reason?: string, untilAt?: string | null): Promise<boolean> {
  try {
    const client = await supabaseClient();
    if (!client) return false;
    const { error } = await client.rpc("mod_set_user_status", { target_email: email, new_status: status, reason: reason ?? null, until_at: untilAt ?? null });
    return !error;
  } catch {
    return false;
  }
}
