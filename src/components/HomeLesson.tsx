import { useI18n } from "../i18n/index.tsx";
import { formatNumber } from "../i18n/translate.ts";
import { Link } from "../lib/router.tsx";
import { featuredLesson } from "../content/featured-lesson.ts";

/**
 * One real lesson from the academy, shown as the academy teaches it: its title, what the learner
 * can do after it, and how long it takes. The text is the lesson's own (held in
 * featured-lesson.ts so the entry bundle does not carry the whole academy), and the link opens the
 * academy itself, which starts a newcomer at this lesson.
 */
export function HomeLesson({ lessonCount }: { lessonCount: number | null }) {
  const { t, locale, uiLocale } = useI18n();
  const lesson = featuredLesson;
  return (
    <section className="home-lesson" aria-labelledby="home-lesson-heading">
      <div className="section-head">
        <span className="card-kicker">{t("home.lessonKicker")}</span>
        <h2 id="home-lesson-heading">{t("home.lessonTitle")}</h2>
      </div>
      <article className="lesson-teaser">
        <span className="lesson-teaser-icon" aria-hidden="true">{lesson.icon}</span>
        <div className="lesson-teaser-copy">
          <h3>{lesson.title[locale]}</h3>
          <p>{lesson.can[locale]}</p>
          <span className="lesson-teaser-meta">
            <span>{t("home.lessonMinutes", { n: formatNumber(uiLocale, lesson.minutes) })}</span>
            {lessonCount !== null && <span>{t("home.lessonCount", { n: formatNumber(uiLocale, lessonCount) })}</span>}
          </span>
        </div>
        <Link className="primary-button" to="/academy">{t("home.lessonCta")}</Link>
      </article>
    </section>
  );
}
