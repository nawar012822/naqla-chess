import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { Link, useRouter } from "../lib/router.tsx";
import { navRoutes } from "../lib/routes.ts";
import { NotificationBell } from "./NotificationBell.tsx";
import { useAuth } from "../features/auth/useAuth.ts";

export function Header({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const { t, isRtl, toggleLocale } = useI18n();
  const { path } = useRouter();
  const auth = useAuth();
  const accountLabel = auth.status === "signedIn" ? t("nav.accountIn") : t("nav.account");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  return (
    <header className="topbar">
      <Link className="brand" to="/" aria-label="NAQLA">
        <span className="brand-mark">ن</span>
        <span className="brand-copy"><strong>{t("brand.name")}</strong><small>{t("brand.sub")}</small></span>
      </Link>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={menuOpen}
        aria-controls="phone-menu"
        aria-label={t("nav.menu")}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
      </button>
      <nav className="main-nav nav-scroll" aria-label={t("nav.main")}>
        {navRoutes.map((route) => (
          <Link
            key={route.id}
            to={route.path}
            className={path === route.path ? "nav-link active" : "nav-link"}
            aria-current={path === route.path ? "page" : undefined}
          >
            {t(route.navKey!)}
          </Link>
        ))}
      </nav>
      <div className="top-actions">
        <button type="button" className="icon-button language-button" onClick={toggleLocale} aria-label={t("nav.switchLanguage")}>
          {isRtl ? "EN" : "عربي"}
        </button>
        <button type="button" className="icon-button" onClick={onToggleTheme} aria-label={t("common.appearance")}>
          {dark ? "☼" : "☾"}
        </button>
        <NotificationBell />
        <Link className={`settings-button account-button ${auth.status === "signedIn" ? "account-button-in" : ""}`} to="/account" aria-label={accountLabel} title={accountLabel}>
          <span aria-hidden="true">{auth.status === "signedIn" ? "◉" : "◎"}</span>
          <span className="account-long">{accountLabel}</span>
          <span className="account-short">{auth.status === "signedIn" ? t("nav.accountIn") : t("nav.accountShort")}</span>
        </Link>
        <Link className="settings-button" to="/settings">⚙ <span>{t("nav.settings")}</span></Link>
      </div>
      {menuOpen && (
        <div className="phone-menu" id="phone-menu">
          <nav className="phone-menu-nav" aria-label={t("nav.main")}>
            {navRoutes.map((route) => (
              <Link key={route.id} to={route.path} className={path === route.path ? "phone-menu-link active" : "phone-menu-link"}>
                {t(route.navKey!)}
              </Link>
            ))}
          </nav>
          <div className="phone-menu-actions">
            <Link to="/account" className="phone-menu-link">{accountLabel}</Link>
            {auth.status === "signedIn" && <Link to="/notifications" className="phone-menu-link">{t("nav.notifications")}</Link>}
            <button type="button" className="phone-menu-link" onClick={toggleLocale}>{t("nav.switchLanguage")}</button>
            <button type="button" className="phone-menu-link" onClick={onToggleTheme}>{dark ? t("common.light") : t("common.dark")}</button>
          </div>
        </div>
      )}
    </header>
  );
}
