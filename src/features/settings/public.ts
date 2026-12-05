import { useEffect, useState } from "react";
import { loadPublicSettings } from "../admin/owner.ts";

/**
 * The switches the shell honors. They are read once per page load and shared, so a
 * navigation does not refetch them; the admin panel reloads the page after a change.
 */
let cache: Promise<Record<string, unknown>> | null = null;

export function fetchPublicSettings(): Promise<Record<string, unknown>> {
  if (!cache) cache = loadPublicSettings().catch(() => ({}));
  return cache;
}

export function usePublicSettings(): Record<string, unknown> {
  const [value, setValue] = useState<Record<string, unknown>>({});
  useEffect(() => {
    let live = true;
    void fetchPublicSettings().then((next) => { if (live) setValue(next); });
    return () => { live = false; };
  }, []);
  return value;
}

/** A switch that is missing counts as on: a broken read must not hide a feature. */
export function isOn(settings: Record<string, unknown>, key: string): boolean {
  return settings[key] !== false;
}
