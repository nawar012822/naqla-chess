import { useI18n } from "../i18n/index.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { DevelopmentNotice } from "../components/PlannedList.tsx";

export function TournamentsPage() {
  const { t } = useI18n();
  return (
    <section className="content-page">
      <PageHeading eyebrow={t("tournaments.eyebrow")} title={t("tournaments.title")} intro={t("tournaments.intro")} />
      <DevelopmentNotice
        title={t("tournaments.planned")}
        body={t("tournaments.intro")}
        badge={t("common.inDevelopment")}
        items={[t("tournaments.planned1"), t("tournaments.planned2"), t("tournaments.planned3"), t("tournaments.planned4")]}
        dependsOn={t("tournaments.depends")}
      />
    </section>
  );
}
