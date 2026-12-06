import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

/**
 * A wrong address is a page someone lands on from a shared link, so it says where they are, what
 * probably happened, and offers the three places they were most likely heading.
 */
export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <section className="content-page not-found">
      <div className="not-found-card">
        <span className="not-found-mark" aria-hidden="true">ن</span>
        <span className="not-found-code">404</span>
        <h1>{t("notFound.title")}</h1>
        <p>{t("notFound.body")}</p>
        <div className="not-found-actions">
          <Link className="primary-button" to="/">{t("common.backHome")}</Link>
          <Link className="secondary-button" to="/play">{t("notFound.play")}</Link>
        </div>
        <div className="not-found-links">
          <span>{t("notFound.suggest")}</span>
          <Link to="/coach">{t("nav.coach")}</Link>
          <Link to="/puzzles">{t("nav.puzzles")}</Link>
          <Link to="/academy">{t("nav.academy")}</Link>
        </div>
      </div>
    </section>
  );
}
