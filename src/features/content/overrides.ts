import { useEffect, useState } from "react";
import { loadContentOverrides, type ContentOverride } from "../admin/owner.ts";

export type { ContentOverride };

/**
 * Pure: drop the items staff hid, and apply an explicit order when one was set.
 * Items with no override keep their catalog position, so publishing a lesson never reshuffles
 * the rest of the path.
 */
export function applyOverrides<T extends { id: string }>(items: T[], overrides: ContentOverride[]): T[] {
  const byKey = new Map(overrides.map((row) => [row.key, row]));
  const kept = items.filter((item) => !byKey.get(item.id)?.hidden);
  const ranked = kept
    .map((item, position) => ({ item, position, order: byKey.get(item.id)?.sort_order ?? null }))
    .sort((a, b) => {
      if (a.order === null && b.order === null) return a.position - b.position;
      if (a.order === null) return 1;
      if (b.order === null) return -1;
      return a.order - b.order || a.position - b.position;
    });
  return ranked.map((entry) => entry.item);
}

/**
 * The published part of a catalog, read from the database once per mount.
 * A failed or missing read means "show everything": a network hiccup must never empty the academy.
 */
export function useVisibleContent<T extends { id: string }>(items: T[], kind: "lesson" | "puzzle"): T[] {
  const [overrides, setOverrides] = useState<ContentOverride[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadContentOverrides(kind).then((rows) => {
      if (!cancelled) setOverrides(rows);
    });
    return () => { cancelled = true; };
  }, [kind]);

  return applyOverrides(items, overrides);
}
