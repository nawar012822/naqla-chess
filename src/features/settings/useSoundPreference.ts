import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth.ts";
import { readExperience, writeExperience } from "../../lib/experience.ts";
import { loadSoundPreference, saveSoundPreference } from "./sound-prefs.ts";

/**
 * The sound switch: instant on this device, saved to the account when signed in, and applied to
 * the device again on the next visit so a phone and a laptop agree.
 */
export function useSoundPreference(): { sound: boolean; setSound: (next: boolean) => void } {
  const auth = useAuth();
  const [sound, setSoundState] = useState<boolean>(() => readExperience().sound);

  useEffect(() => {
    if (auth.status !== "signedIn" || !auth.userId) return;
    let alive = true;
    void loadSoundPreference(auth.userId).then((value) => {
      if (!alive || value === null) return;
      setSoundState(value);
      writeExperience({ ...readExperience(), sound: value });
    });
    return () => {
      alive = false;
    };
  }, [auth.status, auth.userId]);

  const setSound = useCallback(
    (next: boolean) => {
      setSoundState(next);
      writeExperience({ ...readExperience(), sound: next });
      if (auth.status === "signedIn" && auth.userId) {
        void saveSoundPreference(auth.userId, next).catch(() => null);
      }
    },
    [auth.status, auth.userId],
  );

  return { sound, setSound };
}
