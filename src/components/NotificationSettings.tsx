import { useEffect, useState } from "react";
import { PushToggle } from "./PushToggle.tsx";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/translate.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { loadPrefs, savePrefs } from "../features/notifications/api.ts";
import { defaultPrefs, switchable, type NotificationPrefs, type SwitchableCategory } from "../features/notifications/types.ts";

type Phase = "loading" | "ready" | "failed";

export function NotificationSettings() {
  const { t } = useI18n();
  const auth = useAuth();
  const [prefs, setPrefs] = useState<NotificationPrefs>(defaultPrefs);
  const [phase, setPhase] = useState<Phase>("loading");
  const [saved, setSaved] = useState<"" | "ok" | "fail">("");

  useEffect(() => {
    if (auth.status !== "signedIn") return;
    let cancelled = false;
    setPhase("loading");
    loadPrefs().then((p) => { if (!cancelled) { setPrefs(p); setPhase("ready"); } }).catch(() => { if (!cancelled) setPhase("failed"); });
    return () => { cancelled = true; };
  }, [auth.status, auth.userId]);

  if (auth.status !== "signedIn") {
    return <div className="notif-empty"><p>{t("notif.prefsNeedAccount")}</p></div>;
  }
  if (phase === "loading") return <div className="notif-empty"><p>{t("notif.loading")}</p></div>;
  if (phase === "failed") return <div className="notif-empty"><p>{t("notif.prefsFailed")}</p></div>;

  async function update(next: NotificationPrefs) {
    const previous = prefs;
    setPrefs(next);
    setSaved("");
    try {
      await savePrefs(auth.userId!, next);
      setSaved("ok");
    } catch {
      setPrefs(previous);
      setSaved("fail");
    }
  }

  const hours = Array.from({ length: 24 }, (_, h) => h);
  return (
    <div className="settings-card notif-prefs">
      <label className="setting-row notif-switch">
        <div><strong>{t("notif.muteAll")}</strong><small>{t("notif.muteAllHint")}</small></div>
        <input type="checkbox" checked={prefs.muted} onChange={(e) => void update({ ...prefs, muted: e.target.checked })} />
      </label>
      <PushToggle />
      {switchable.map((c: SwitchableCategory) => (
        <label className="setting-row notif-switch" key={c}>
          <div><strong>{t(`notif.cat.${c}` as MessageKey)}</strong><small>{t(`notif.cat.${c}.hint` as MessageKey)}</small></div>
          <input type="checkbox" checked={prefs[c]} disabled={prefs.muted} onChange={(e) => void update({ ...prefs, [c]: e.target.checked })} />
        </label>
      ))}
      <div className="setting-row">
        <div><strong>{t("notif.reminderHour")}</strong><small>{t("notif.reminderHourHint")}</small></div>
        <select
          className="notif-select"
          aria-label={t("notif.reminderHour")}
          value={prefs.learning_reminder_hour ?? ""}
          disabled={prefs.muted || !prefs.learning}
          onChange={(e) => void update({ ...prefs, learning_reminder_hour: e.target.value === "" ? null : Number(e.target.value) })}
        >
          <option value="">{t("notif.reminderOff")}</option>
          {hours.map((h) => <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>)}
        </select>
      </div>
      <p className="notif-note">{t("notif.moderationAlways")}</p>
      <p className="notif-status" role="status" aria-live="polite">{saved === "ok" ? t("notif.saved") : saved === "fail" ? t("notif.saveFailed") : ""}</p>
    </div>
  );
}
