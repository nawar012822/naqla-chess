import { useEffect, useState } from "react";
import { loadPublicAnnouncements, type PublicAnnouncement } from "../features/admin/owner.ts";
import { useI18n } from "../i18n/index.tsx";

const DISMISS_KEY = "naqla.announcements.dismissed";

function readDismissed(): string[] {
  try {
    const raw = sessionStorage.getItem(DISMISS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function rememberDismissed(id: string) {
  try {
    sessionStorage.setItem(DISMISS_KEY, JSON.stringify([...readDismissed().slice(-9), id]));
  } catch {
    // storage blocked: the banner simply comes back on the next visit
  }
}

/** The newest live announcement, read through the database policy that only exposes active ones. */
export function AnnouncementBanner() {
  const { t } = useI18n();
  const [items, setItems] = useState<PublicAnnouncement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed());

  useEffect(() => {
    let cancelled = false;
    void loadPublicAnnouncements().then((next) => {
      if (!cancelled) setItems(next);
    });
    return () => { cancelled = true; };
  }, []);

  const visible = items.filter((item) => !dismissed.includes(item.id));
  if (visible.length === 0) return null;
  const item = visible[0];

  return (
    <div className={`ann-banner level-${item.level}`} role="status">
      <div className="ann-banner-body">
        <b>{item.title}</b>
        <p>{item.body}</p>
      </div>
      <button
        type="button"
        className="ann-banner-close"
        aria-label={t("common.close")}
        onClick={() => {
          rememberDismissed(item.id);
          setDismissed([...dismissed, item.id]);
        }}
      >
        ×
      </button>
    </div>
  );
}
