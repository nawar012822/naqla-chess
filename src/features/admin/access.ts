import { useEffect, useState } from "react";
import { loadCapabilities } from "./owner.ts";

/**
 * Whether the signed-in account may open the admin area. The answer comes from
 * my_capabilities() in the database, so the menu never decides a permission itself;
 * a false answer only hides a link, and the page refuses on its own.
 */
let cache: Promise<boolean> | null = null;

export function fetchStaffAccess(): Promise<boolean> {
  if (!cache) {
    cache = loadCapabilities()
      .then((caps) => Boolean(caps && (caps.isAdmin || caps.canModerate || caps.canManageContent || caps.canOrganize)))
      .catch(() => false);
  }
  return cache;
}

export function useStaffAccess(signedIn: boolean): boolean {
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    if (!signedIn) { setStaff(false); return; }
    let live = true;
    void fetchStaffAccess().then((value) => { if (live) setStaff(value); });
    return () => { live = false; };
  }, [signedIn]);
  return staff;
}
