import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

const REPO_URL = "https://github.com/nawar012822/naqla-chess";

export function Footer({ version }: { version: string }) {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="footer-brand"><span>{t("brand.name")} <b>✦</b> NAQLA</span><p>{t("footer.tagline")}</p></div>
      <p className="footer-status">{t("footer.status")}</p>
      <nav className="footer-links" aria-label={t("nav.main")}>
        <Link to="/privacy">{t("legal.privacy")}</Link>
        <Link to="/terms">{t("legal.terms")}</Link>
        <Link to="/licenses">{t("legal.licenses")}</Link>
        <a href={REPO_URL} target="_blank" rel="noreferrer">{t("footer.rights")}</a>
      </nav>
      <span className="footer-version">{t("footer.version")} {version}</span>
    </footer>
  );
}
