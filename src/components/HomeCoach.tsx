import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/translate.ts";
import { Link } from "../lib/router.tsx";

/**
 * What the coach and the analysis actually do, in more than one card's worth of words: the review
 * (every move graded, the better move beside yours, an explanation for each mistake) and the
 * analysis (engine evaluation move by move, the graph, PGN in and out).
 */
type Panel = { title: MessageKey; body: MessageKey; points: MessageKey[]; cta: MessageKey; to: string };

const PANELS: Panel[] = [
  {
    title: "home.coachCardTitle",
    body: "home.coachCardBody",
    points: ["home.coachPoint1", "home.coachPoint2", "home.coachPoint3"],
    cta: "home.coachCta",
    to: "/coach",
  },
  {
    title: "home.analysisCardTitle",
    body: "home.analysisCardBody",
    points: ["home.analysisPoint1", "home.analysisPoint2", "home.analysisPoint3"],
    cta: "home.analysisCta",
    to: "/analysis",
  },
];

export function HomeCoach() {
  const { t } = useI18n();
  return (
    <section className="home-coach" aria-labelledby="home-coach-heading">
      <div className="section-head">
        <span className="card-kicker">{t("home.coachKicker")}</span>
        <h2 id="home-coach-heading">{t("home.coachTitle")}</h2>
        <p>{t("home.coachLead")}</p>
      </div>
      <div className="coach-cards">
        {PANELS.map((panel) => (
          <article className="coach-card" key={panel.to}>
            <h3>{t(panel.title)}</h3>
            <p>{t(panel.body)}</p>
            <ul className="check-list">
              {panel.points.map((point) => <li key={point}>{t(point)}</li>)}
            </ul>
            <Link className="secondary-button" to={panel.to}>{t(panel.cta)}</Link>
          </article>
        ))}
      </div>
    </section>
  );
}
