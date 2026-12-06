/** Accessibility and comfort settings kept on the device: text size, contrast, motion, sound. */
export type TextSize = "normal" | "large" | "xlarge";
export type MotionPref = "system" | "reduced";
export type Experience = { textSize: TextSize; highContrast: boolean; motion: MotionPref; sound: boolean };

const KEY = "naqla-experience";
export const defaultExperience: Experience = { textSize: "normal", highContrast: false, motion: "system", sound: true };

export function parseExperience(raw: string | null): Experience {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<Experience>) : {};
    return {
      textSize: v.textSize === "large" || v.textSize === "xlarge" ? v.textSize : "normal",
      highContrast: v.highContrast === true,
      motion: v.motion === "reduced" ? "reduced" : "system",
      // Anything but an explicit "off" keeps sound on, so a stored setting from before this
      // preference existed does not silence the board for someone who never chose that.
      sound: v.sound !== false,
    };
  } catch {
    return defaultExperience;
  }
}

export function readExperience(): Experience {
  try { return parseExperience(window.localStorage.getItem(KEY)); } catch { return defaultExperience; }
}

export function applyExperience(value: Experience) {
  const root = document.documentElement;
  root.dataset.textSize = value.textSize;
  root.dataset.contrast = value.highContrast ? "high" : "normal";
  root.dataset.motion = value.motion;
}

export function writeExperience(value: Experience) {
  try { window.localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* kept in memory only */ }
  applyExperience(value);
}

/** Called once at startup so the first paint already uses the saved choice. */
export function initExperience() {
  applyExperience(readExperience());
}
