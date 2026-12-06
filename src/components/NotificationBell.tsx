import { useEffect } from "react";
import { useI18n } from "../i18n/index.tsx";
import { formatNumber } from "../i18n/translate.ts";
import { Link, useRouter } from "../lib/router.tsx";
import { renderNotification, tournamentReminderDue } from "../features/notifications/format.ts";
import { catalogs } from "../i18n/translate.ts";
import { supabaseClient } from "../lib/supabase.ts";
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

/** One hour before a tournament the person registered for starts, remind them once (in-app). */
function useTournamentReminders(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    async function check() {
      try {
        const client = await supabaseClient();
        if (!client || cancelled) return;
        const { data } = await client
          .from("tournament_entries")
          .select("tournament_id, tournaments(name, starts_at, status)")
          .eq("user_id", userId)
          .eq("status", "registered");
        const now = Date.now();
        for (const row of (data ?? []) as unknown as { tournament_id: string; tournaments: { name: string; starts_at: string; status: string } | null }[]) {
          const t = row.tournaments;
          if (!t || t.status !== "published") continue;
          if (tournamentReminderDue(t.starts_at, now)) {
            await emitNotification(userId!, "tournament_reminder", { tournament: t.name.slice(0, 80) }, "/tournaments", `treminder-${row.tournament_id}`);
          }
        }
      } catch {
        // Reminders are best effort.
      }
    }
    void check();
    const timer = window.setInterval(() => { void check(); }, 300_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [userId]);
}

/** A short banner when something new arrives while the app is open. */
function FreshToast() {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { fresh, dismissFresh, read } = useNotifications();
  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(dismissFresh, 7000);
    return () => window.clearTimeout(timer);
  }, [fresh, dismissFresh]);
  if (!fresh) return null;
  const text = renderNotification(fresh, t, (k) => k in (catalogs["ar-EG"] ?? {}), locale);
  return (
    <div className="notif-toast" role="status" aria-live="polite">
      <button type="button" className="notif-toast-main" onClick={() => { void read([fresh.id]); dismissFresh(); navigate("/notifications"); }}>
        <strong>{text.title}</strong>
        <span>{text.body}</span>
      </button>
      <button type="button" className="notif-toast-close" aria-label={t("notif.dismiss")} onClick={dismissFresh}>✕</button>
    </div>
  );
}

export function NotificationBell() {
  const { t, locale } = useI18n();
  const { userId, unread } = useNotifications();
  useLearningReminder(userId);
  useTournamentReminders(userId);
  // The bell stays visible in every state; only the number on it depends on unread notifications.
  const label = unread > 0 ? t("notif.bellUnread", { count: formatNumber(locale, unread) }) : t("notif.bell");
  return (
    <>
    <FreshToast />
    <Link className="bell-button" to="/notifications" aria-label={label} title={label}>
      <svg className="bell-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.5 16h15L18 12.6V9a6 6 0 0 0-6-6zm-2 15a2 2 0 0 0 4 0z" fill="currentColor"/></svg>
      {unread > 0 && <span className="bell-badge" aria-hidden="true">{unread > 9 ? "9+" : formatNumber(locale, unread)}</span>}
    </Link>
    </>
  );
}
