import { useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { loadOwnerStats, type OwnerStats } from "../features/admin/owner.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";

/** Owner-only page. The database decides who may read these numbers; the page only shows them. */
export function AdminPage() {
  const { t } = useI18n();
  const auth = useAuth();
  const [state, setState] = useState<"loading" | "owner" | "notOwner">("loading");
  const [stats, setStats] = useState<OwnerStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await loadOwnerStats();
      if (cancelled) return;
      setStats(result);
      setState(result ? "owner" : "notOwner");
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.status]);

  return (
    <section className="content-page admin-page">
      <PageHeading eyebrow={t("admin.eyebrow")} title={t("admin.title")} intro={t("admin.intro")} />
      {state === "loading" && <p className="account-note">{t("admin.loading")}</p>}
      {state === "notOwner" && <p className="account-note">{t("admin.notOwner")}</p>}
      {state === "owner" && stats && (
        <>
          <p className="owner-badge">{t("admin.ownerBadge")}</p>
          <ul className="owner-stats">
            <li><strong>{stats.profiles}</strong><span>{t("admin.profiles")}</span></li>
            <li><strong>{stats.games}</strong><span>{t("admin.games")}</span></li>
            <li><strong>{stats.reviews}</strong><span>{t("admin.reviews")}</span></li>
            <li><strong>{stats.admins}</strong><span>{t("admin.admins")}</span></li>
          </ul>
          <p className="account-note">{t("admin.realNote")}</p>
        </>
      )}
    </section>
  );
}
