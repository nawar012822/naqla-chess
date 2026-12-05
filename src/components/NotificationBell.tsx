import { useEffect } from "react";
import { useI18n } from "../i18n/index.tsx";
import { formatNumber } from "../i18n/translate.ts";
import { Link } from "../lib/router.tsx";
import { useNotifications } from "../features/notifications/useNotifications.ts";
import { emitNotification, loadPrefs } from "../features/notifications/api.ts";
import { reminderDue, todayKey } from "../features/notifications/format.ts";

/** Creates today's study reminder once the chosen hour has passed and the app is open. */
function useLearningReminder(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      try {
        const prefs = await loadPrefs();
        if (cancelled || prefs.muted || !prefs.learning || !reminderDue(prefs.learning_reminder_hour)) return;
        await emitNotification(userId, "learning_reminder", {}, "/academy", `learning-${todayKey()}`);
      } catch {
        // A reminder that cannot be created is skipped quietly.
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);
}

export function NotificationBell() {
  const { t, locale } = useI18n();
  const { signedIn, userId, unread } = useNotifications();
  useLearningReminder(userId);
  if (!signedIn) return null;
  const label = unread > 0 ? t("notif.bellUnread", { count: formatNumber(locale, unread) }) : t("notif.bell");
  return (
    <Link className="bell-button" to="/notifications" aria-label={label} title={label}>
      <svg className="bell-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.5 16h15L18 12.6V9a6 6 0 0 0-6-6zm-2 15a2 2 0 0 0 4 0z" fill="currentColor"/></svg>
      {unread > 0 && <span className="bell-badge" aria-hidden="true">{unread > 9 ? "9+" : formatNumber(locale, unread)}</span>}
    </Link>
  );
}
