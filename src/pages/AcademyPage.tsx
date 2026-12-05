import { useI18n } from "../i18n/index.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { FeatureCard, DevelopmentNotice } from "../components/PlannedList.tsx";

export function AcademyPage() {
  const { t } = useI18n();
  return (
    <section className="content-page">
      <PageHeading eyebrow={t("academy.eyebrow")} title={t("academy.title")} intro={t("academy.intro")} />
      <div className="section-head compact-head">
        <span className="card-kicker">{t("academy.principles")}</span>
        <h2>{t("academy.principles")}</h2>
      </div>
      <div className="principle-grid">
        <FeatureCard index="01" icon="✣" title={t("academy.principle1")} body={t("academy.principle1Text")} />
        <FeatureCard index="02" icon="♞" title={t("academy.principle2")} body={t("academy.principle2Text")} />
        <FeatureCard index="03" icon="♔" title={t("academy.principle3")} body={t("academy.principle3Text")} />
        <FeatureCard index="04" icon="◉" title={t("academy.principle4")} body={t("academy.principle4Text")} />
      </div>
      <DevelopmentNotice
        title={t("academy.interactive")}
        body={t("academy.roadmapBody")}
        badge={t("common.comingSoon")}
        items={[t("academy.interactiveBody"), t("academy.roadmap")]}
      />
    </section>
  );
}
