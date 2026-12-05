import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { disablePush, enablePush, pushState, type PushState } from "../features/push/client.ts";

/** On-device switch for browser push. Reminders reach this phone even when the app is closed. */
export function PushToggle() {
  const { t } = useI18n();
  const [state, setState] = useState<PushState | "checking">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    pushState().then((s) => { if (!cancelled) setState(s); }).catch(() => { if (!cancelled) setState("unsupported"); });
    return () => { cancelled = true; };
  }, []);

  async function toggle(on: boolean) {
    setBusy(true);
    setError(false);
    try {
      if (on) await enablePush(); else await disablePush();
    } catch {
      setError(true);
    }
    setState(await pushState().catch(() => "unsupported" as const));
    setBusy(false);
  }

  const hint = state === "unsupported" ? t("notif.push.unsupported") : state === "denied" ? t("notif.push.denied") : t("notif.push.hint");
  return (
    <div className="setting-row notif-switch">
      <div><strong>{t("notif.push")}</strong><small>{hint}</small></div>
      <input
        type="checkbox"
        aria-label={t("notif.push")}
        checked={state === "on"}
        disabled={busy || state === "checking" || state === "unsupported" || state === "denied"}
        onChange={(e) => void toggle(e.target.checked)}
      />
      {error ? <p className="notif-status" role="alert">{t("notif.push.failed")}</p> : null}
    </div>
  );
}
