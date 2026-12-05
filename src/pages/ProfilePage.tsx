import { AccountPanel } from "../components/AccountPanel.tsx";
import { RoleBadge } from "../components/RoleBadge.tsx";
import { SavedReviews } from "../components/SavedReviews.tsx";
import { useI18n } from "../i18n/index.tsx";
import { isConfigured } from "../lib/supabase.ts";
import { PageHeading } from "../components/PageHeading.tsx";
import { DevelopmentNotice } from "../components/PlannedList.tsx";

export function ProfilePage() {
  const { t } = useI18n();
  return (
    <section className="content-page">
      <PageHeading eyebrow={t("profile.eyebrow")} title={t("profile.title")} intro={t("profile.intro")} />
      <AccountPanel />
      <RoleBadge />
      <SavedReviews />
      {isConfigured() ? null : (
        <DevelopmentNotice
          title={t("profile.planned")}
          body={t("profile.intro")}
          badge={t("common.inDevelopment")}
          items={[t("profile.planned1"), t("profile.planned2"), t("profile.planned3"), t("profile.planned4")]}
          dependsOn={t("profile.depends")}
        />
      )}
      <div className="privacy-note">
        <span>⌑</span>
        <div><strong>{t("profile.localTitle")}</strong><p>{t("profile.localBody")}</p></div>
      </div>
    </section>
  );
}
