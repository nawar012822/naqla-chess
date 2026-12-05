import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { DevelopmentNotice } from "../components/PlannedList.tsx";

export function AnalysisPage() {
  const { t } = useI18n();
  return (
    <section className="content-page">
      <PageHeading eyebrow={t("analysis.eyebrow")} title={t("analysis.title")} intro={t("analysis.intro")}>
        <Link className="primary-button" to="/coach">{t("analysis.goCoach")} <span>↗</span></Link>
      </PageHeading>
      <DevelopmentNotice
        title={t("analysis.planned")}
        body={t("analysis.intro")}
        badge={t("common.inDevelopment")}
        items={[t("analysis.planned1"), t("analysis.planned2"), t("analysis.planned3"), t("analysis.planned4")]}
      />
    </section>
  );
}
