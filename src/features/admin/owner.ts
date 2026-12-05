import { supabaseClient } from "../../lib/supabase.ts";

export type OwnerStats = { profiles: number; games: number; reviews: number; admins: number };

/**
 * The owner check lives in the database: `admin_stats()` is a security-definer function that
 * returns null unless the caller is in `public.app_admins`. The browser cannot fake it, and no
 * secret is involved. Nothing here decides who is an owner; it only reads the database's answer.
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
