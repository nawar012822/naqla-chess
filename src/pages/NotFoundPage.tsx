import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <section className="content-page not-found">
      <span className="not-found-code">404</span>
      <h1>{t("notFound.title")}</h1>
      <p>{t("notFound.body")}</p>
      <Link className="primary-button" to="/">{t("common.backHome")}</Link>
    </section>
  );
}
