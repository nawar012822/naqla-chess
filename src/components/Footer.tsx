import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

export function Footer({ version }: { version: string }) {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="footer-brand"><span>{t("brand.name")}</span><p>{t("footer.tagline")}</p></div>
      <nav className="footer-links" aria-label={t("nav.main")}>
        <Link to="/about">{t("about.nav")}</Link>
        <Link to="/privacy">{t("legal.privacy")}</Link>
        <Link to="/terms">{t("legal.terms")}</Link>
        <Link to="/licenses">{t("legal.licenses")}</Link>
      </nav>
      <span className="footer-version">{t("footer.version")} {version}</span>
    </footer>
  );
}
