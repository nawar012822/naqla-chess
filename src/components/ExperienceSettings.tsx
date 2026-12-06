import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { readExperience, writeExperience, type Experience, type TextSize } from "../lib/experience.ts";
import { useSoundPreference } from "../features/settings/useSoundPreference.ts";

export function ExperienceSettings() {
  const { t } = useI18n();
  const [value, setValue] = useState<Experience>(() => readExperience());
  const { sound, setSound } = useSoundPreference();
  const change = (next: Experience) => { setValue(next); writeExperience(next); };
  const sizes: { id: TextSize; label: "exp.sizeNormal" | "exp.sizeLarge" | "exp.sizeXLarge" }[] = [
    { id: "normal", label: "exp.sizeNormal" }, { id: "large", label: "exp.sizeLarge" }, { id: "xlarge", label: "exp.sizeXLarge" },
  ];
  return (
    <div className="settings-card">
      <div className="setting-row">
        <div><strong>{t("exp.textSize")}</strong><small>{t("exp.textSizeHint")}</small></div>
        <div className="segmented-control" role="group" aria-label={t("exp.textSize")}>
          {sizes.map((s) => (
            <button key={s.id} type="button" aria-pressed={value.textSize === s.id} className={value.textSize === s.id ? "chosen" : ""} onClick={() => change({ ...value, textSize: s.id })}>{t(s.label)}</button>
          ))}
        </div>
      </div>
      <label className="setting-row notif-switch">
        <div><strong>{t("exp.sound")}</strong><small>{t("exp.soundHint")}</small></div>
        <input type="checkbox" checked={sound} onChange={(event) => setSound(event.target.checked)} />
      </label>
      <label className="setting-row notif-switch">
        <div><strong>{t("exp.contrast")}</strong><small>{t("exp.contrastHint")}</small></div>
        <input type="checkbox" checked={value.highContrast} onChange={(e) => change({ ...value, highContrast: e.target.checked })} />
      </label>
      <label className="setting-row notif-switch">
        <div><strong>{t("exp.reduceMotion")}</strong><small>{t("exp.reduceMotionHint")}</small></div>
        <input type="checkbox" checked={value.motion === "reduced"} onChange={(e) => change({ ...value, motion: e.target.checked ? "reduced" : "system" })} />
      </label>
    </div>
  );
}
