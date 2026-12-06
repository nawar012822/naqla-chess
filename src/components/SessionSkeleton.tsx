import { useI18n } from "../i18n/index.tsx";

/**
 * A page-shaped placeholder for the moment between opening a page and knowing whether someone is
 * signed in. Without it, a slow phone shows the signed-out gate first and tells a signed-in person
 * to sign in, which reads as being logged out.
 */
export function SessionSkeleton() {
  const { t } = useI18n();
  return (
    <div className="session-skeleton" role="status" aria-live="polite" aria-label={t("account.loading")}>
      <span className="session-skeleton-bar" />
      <span className="session-skeleton-bar session-skeleton-short" />
      <span className="session-skeleton-block" />
    </div>
  );
}
