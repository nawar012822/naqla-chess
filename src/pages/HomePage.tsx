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

      <section className="status-section" aria-labelledby="status-heading">
        <div className="section-head">
          <span className="card-kicker">{t("home.statusKicker")}</span>
          <h2 id="status-heading">{t("home.statusTitle")}</h2>
          <p>{t("home.statusBody")}</p>
        </div>
        <div className="status-grid">
          <article className="status-card status-now">
            <h3><span className="status-dot" aria-hidden="true" /> {t("home.workingTitle")}</h3>
            <ul className="check-list">
              <li>{t("home.working1")}</li>
              <li>{t("home.working2")}</li>
              <li>{t("home.working3")}</li>
              <li>{t("home.working4")}</li>
              <li>{t("home.working5")}</li>
            </ul>
          </article>
          <article className="status-card status-later">
            <h3><span className="status-dot status-dot-later" aria-hidden="true" /> {t("home.pendingTitle")}</h3>
            <ul className="check-list muted-list">
              <li>{t("home.pending1")}</li>
              <li>{t("home.pending2")}</li>
              <li>{t("home.pending3")}</li>
              <li>{t("home.pending4")}</li>
            </ul>
          </article>
        </div>
        <p className="home-note">{t("home.note")}</p>
      </section>

      <section className="features-section" aria-labelledby="features-heading">
        <div className="section-head">
          <span className="card-kicker">{t("home.featuresKicker")}</span>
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
