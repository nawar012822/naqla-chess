import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { FeatureCard } from "../components/PlannedList.tsx";

export function HomePage() {
  const { t } = useI18n();

  return (
    <div className="home-page">
      <section className="page-hero">
        <span className="eyebrow"><span className="eyebrow-dot" /> {t("home.eyebrow")}</span>
        <h1>{t("home.title")}</h1>
        <p className="hero-lead">{t("home.subtitle")}</p>
        <div className="hero-actions">
          <Link className="primary-button" to="/play">{t("home.ctaPlay")} <span>↗</span></Link>
          <Link className="secondary-button" to="/academy">{t("home.ctaLearn")}</Link>
          <Link className="secondary-button" to="/coach">{t("home.ctaCoach")}</Link>
        </div>
        <div className="hero-art" aria-hidden="true"><span>♞</span><i /></div>
      </section>

      <section className="features-section" aria-labelledby="features-heading">
        <div className="section-head">
          <h2 id="features-heading">{t("home.featuresKicker")}</h2>
        </div>
        <div className="principle-grid">
          <FeatureCard index="01" icon="♟" title={t("home.featurePlayTitle")} body={t("home.featurePlayBody")} />
          <FeatureCard index="02" icon="♞" title={t("home.featureCoachTitle")} body={t("home.featureCoachBody")} />
          <FeatureCard index="03" icon="✣" title={t("home.featureLearnTitle")} body={t("home.featureLearnBody")} />
        </div>
      </section>
    </div>
  );
}
