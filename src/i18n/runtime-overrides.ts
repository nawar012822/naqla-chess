import { supabaseClient } from "../lib/supabase.ts";
import type { UiLocale } from "./translate.ts";

type Row = { locale?: unknown; key?: unknown; value?: unknown };

/**
 * The text staff saved in the panel, as a map of locale to key to text.
 * Returns null when the read fails, which leaves the compiled catalogs in place.
 */
export async function loadRuntimeOverrides(): Promise<Partial<Record<UiLocale, Record<string, string>>> | null> {
  try {
    const client = await supabaseClient();
    if (!client) return null;
    const { data, error } = await client.rpc("translation_overrides_public");
    if (error || !Array.isArray(data)) return null;
    const out: Partial<Record<UiLocale, Record<string, string>>> = {};
    for (const row of data as Row[]) {
      if (typeof row.locale !== "string" || typeof row.key !== "string" || typeof row.value !== "string") continue;
      if (row.value.trim() === "") continue;
      (out[row.locale as UiLocale] ??= {})[row.key] = row.value;
    }
    return out;
  } catch {
    return null;
  }
}
