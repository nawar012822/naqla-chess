import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { FeatureCard } from "../components/PlannedList.tsx";
import { DestinationGrid } from "../components/DestinationGrid.tsx";
import { listTournaments, type TournamentRow } from "../features/tournaments/api.ts";

export function HomePage() {
  const { t, locale } = useI18n();
  const [next, setNext] = useState<TournamentRow | null>(null);
  const [loaded, setLoaded] = useState(false);

  // The strip shows a real tournament from the database, or says there is none. Never a placeholder card.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await listTournaments("open");
      if (cancelled) return;
      setNext(result.ok ? result.rows[0] ?? null : null);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const startsAt = next
    ? new Intl.DateTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(next.starts_at))
    : "";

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

      <DestinationGrid />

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

      <section className="home-tournaments" aria-labelledby="home-tournaments-heading">
        <div className="section-head">
          <h2 id="home-tournaments-heading">{t("home.tournamentsTitle")}</h2>
          <Link className="secondary-button" to="/tournaments">{t("home.tournamentsCta")}</Link>
        </div>
        {next ? (
          <Link className="home-tournament-card" to="/tournaments">
            <strong>{next.name}</strong>
            <span className="home-tournament-meta">
              {t("home.tournamentsNext", { date: startsAt, n: next.players, max: next.max_players })}
            </span>
          </Link>
        ) : (
          <p className="home-note">{loaded ? t("home.tournamentsEmpty") : t("home.tournamentsLoading")}</p>
        )}
      </section>
    </div>
  );
}
