import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { Link, useRouter } from "../lib/router.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { NotificationSettings } from "../components/NotificationSettings.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { useNotifications } from "../features/notifications/useNotifications.ts";
import { renderNotification, safeLink } from "../features/notifications/format.ts";
import { categories, type AppNotification, type NotificationCategory } from "../features/notifications/types.ts";
import { catalogs, type MessageKey } from "../i18n/translate.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { SessionSkeleton } from "../components/SessionSkeleton.tsx";

const KIND_ICON: Partial<Record<string, string>> = { achievement: "★", reaction: "♥", challenge_accepted: "✓", challenge_declined: "✗" };
const ICON: Record<NotificationCategory, string> = { social: "☺", tournament: "♜", learning: "✎", moderation: "⚑", system: "✦" };

function BubbleIcon() {
  return <svg viewBox="0 0 24 24" width="1em" height="1em" focusable="false" style={{ verticalAlign: "-0.125em" }}><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="currentColor"/></svg>;
}

function ago(locale: string, iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", { numeric: "auto" });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, "second");
}

export function NotificationsPage() {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const auth = useAuth();
  const n = useNotifications();
  const [filter, setFilter] = useState<NotificationCategory | "all">("all");
  const [showPrefs, setShowPrefs] = useState(false);

  // Opening the page is what "seeing" them means: the bell and its number go away immediately,
  // without a reload and without tapping each row. A notification that arrives while the page is
  // already open still badges the bell, and coming back to the page clears it again.
  const cleared = useRef(false);
  useEffect(() => {
    if (cleared.current || !n.signedIn || n.loading || n.unread === 0) return;
    cleared.current = true;
    void n.readAll();
  }, [n.signedIn, n.loading, n.unread, n.readAll]);

  const shown = n.items.filter((item) => filter === "all" || item.category === filter);

  function open(item: AppNotification) {
    void n.read([item.id]);
    const link = safeLink(item.link);
    if (link) navigate(link);
  }

  return (
    <section className="content-page notif-page">
      <PageHeading eyebrow={t("notif.eyebrow")} title={t("notif.title")} intro={t("notif.intro")} />
      {auth.status === "loading" ? (
        <SessionSkeleton />
      ) : !n.signedIn ? (
        <div className="notif-empty">
          <p>{t("notif.needAccount")}</p>
          <Link className="primary-button" to="/account">{t("nav.account")}</Link>
        </div>
      ) : (
        <>
          <div className="notif-toolbar">
            <div className="notif-filters" role="group" aria-label={t("notif.filter")}>
              {(["all", ...categories] as const).map((c) => (
                <button key={c} type="button" aria-pressed={filter === c} className={filter === c ? "chosen" : ""} onClick={() => setFilter(c)}>
                  {c === "all" ? t("notif.all") : t(`notif.cat.${c}` as MessageKey)}
                </button>
              ))}
            </div>
            <div className="notif-actions">
              <button type="button" className="secondary-button" disabled={n.unread === 0} onClick={() => void n.readAll()}>{t("notif.markAll")}</button>
              <button type="button" className="secondary-button" disabled={n.items.length === 0} onClick={() => void n.removeAll()}>{t("notif.clear")}</button>
              <button type="button" className="secondary-button" aria-expanded={showPrefs} onClick={() => setShowPrefs((v) => !v)}>{t("notif.prefs")}</button>
            </div>
          </div>
          {showPrefs && <NotificationSettings />}
          {n.loading ? (
            <div className="notif-empty"><p>{t("notif.loading")}</p></div>
          ) : n.failed ? (
            <div className="notif-empty"><p>{t("notif.loadFailed")}</p><button type="button" className="secondary-button" onClick={() => void n.reload()}>{t("notif.retry")}</button></div>
          ) : shown.length === 0 ? (
            n.items.length === 0 ? (
              <EmptyState
                title={t("notif.empty")}
                body={t("empty.notifWhy")}
                action={{ label: t("empty.playGame"), to: "/play/online" }}
              />
            ) : (
              <div className="notif-empty"><p>{t("notif.emptyFilter")}</p></div>
            )
          ) : (
            <ul className="notif-list" aria-label={t("notif.title")}>
              {shown.map((item) => {
                const text = renderNotification(item, t, (k) => k in (catalogs["ar-EG"] ?? {}), locale);
                const unread = !item.read_at;
                return (
                  <li key={item.id} className={`notif-item ${unread ? "unread" : ""}`}>
                    <button type="button" className="notif-main" onClick={() => open(item)}>
                      <span className="notif-icon" aria-hidden="true">{item.kind === "comment" ? <BubbleIcon /> : (KIND_ICON[item.kind] ?? ICON[item.category])}</span>
                      <span className="notif-text">
                        <strong>{unread && <span className="notif-new">{t("notif.new")} · </span>}{text.title}</strong>
                        <span>{text.body}</span>
                        <small>{ago(locale, item.created_at)}</small>
                      </span>
                    </button>
                    <button type="button" className="notif-delete" aria-label={t("notif.delete")} title={t("notif.delete")} onClick={() => void n.remove(item.id)}>✕</button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
