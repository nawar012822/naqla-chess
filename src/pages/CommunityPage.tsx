import { useI18n } from "../i18n/index.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { DevelopmentNotice } from "../components/PlannedList.tsx";

export function CommunityPage() {
  const { t } = useI18n();
  return (
    <section className="content-page">
      <PageHeading eyebrow={t("community.eyebrow")} title={t("community.title")} intro={t("community.intro")} />
      <DevelopmentNotice
        title={t("community.planned")}
        body={t("community.intro")}
        badge={t("common.inDevelopment")}
        items={[t("community.planned1"), t("community.planned2"), t("community.planned3"), t("community.planned4")]}
        dependsOn={t("community.depends")}
      />
    </section>
  );
}
