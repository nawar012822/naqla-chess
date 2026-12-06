import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { Link, useRouter } from "../lib/router.tsx";
import { navRoutes } from "../lib/routes.ts";
import { NotificationBell } from "./NotificationBell.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useStaffAccess } from "../features/admin/access.ts";

/**
 * Desktop header shows the eight oldest destinations inline; the rest (friends, profile, settings)
 * live in the same menu the phone uses, so the bar never scrolls anything off-screen.
 */
const DESKTOP_NAV_IDS = ["home", "play", "coach", "analysis", "academy", "puzzles", "tournaments"];

export function Header({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const { t, uiLocale, setLocale, languages, translationState } = useI18n();
  const { path } = useRouter();
  const auth = useAuth();
  const accountLabel = auth.status === "signedIn" ? t("nav.accountIn") : t("nav.account");
  // The admin link is for accounts the database says may administer; everyone else never sees it.
  const staff = useStaffAccess(auth.status === "signedIn");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  // The menu is the overflow for the desktop bar too, so it closes the way a dropdown should.
  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (target && menuRef.current && !menuRef.current.contains(target)) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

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
        {navRoutes.filter((route) => DESKTOP_NAV_IDS.includes(route.id)).map((route) => (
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
        <label className="language-picker" title={t("nav.switchLanguage")}>
          <select
            className="language-select"
            value={uiLocale}
            onChange={(event) => setLocale(event.target.value as typeof uiLocale)}
            aria-label={t("nav.switchLanguage")}
          >
            {languages.map((entry) => (
              <option key={entry.code} value={entry.code}>{entry.label}</option>
            ))}
          </select>
        </label>
        <button type="button" className="icon-button theme-button" onClick={onToggleTheme} aria-label={t("common.appearance")}>
          {dark ? "☼" : "☾"}
        </button>
        <NotificationBell />
        <Link className={`settings-button account-button ${auth.status === "signedIn" ? "account-button-in" : ""}`} to="/account" aria-label={accountLabel} title={accountLabel}>
          <span aria-hidden="true">{auth.status === "signedIn" ? "◉" : "◎"}</span>
          <span className="account-long">{accountLabel}</span>
          <span className="account-short">{auth.status === "signedIn" ? t("nav.accountIn") : t("nav.accountShort")}</span>
        </Link>
        <Link className="settings-button" to="/settings" aria-label={t("nav.settings")} title={t("nav.settings")}>⚙ <span>{t("nav.settings")}</span></Link>
      </div>
      {menuOpen && (
        <div className="phone-menu" id="phone-menu" ref={menuRef}>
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
            {auth.status === "signedIn" && <Link to="/messages" className="phone-menu-link">{t("social.dmTitle")}</Link>}
            {staff && <Link to="/admin" className="phone-menu-link phone-menu-admin">{t("nav.admin")}</Link>}
            <label className="phone-menu-language">
              <span>{t("nav.switchLanguage")}</span>
              <select
                className="language-select"
                value={uiLocale}
                onChange={(event) => setLocale(event.target.value as typeof uiLocale)}
                aria-label={t("nav.switchLanguage")}
              >
                {languages.map((entry) => (
                  <option key={entry.code} value={entry.code}>{entry.label}</option>
                ))}
              </select>
            </label>
            {translationState === "machine" && <p className="phone-menu-note">{t("lang.machineNote")}</p>}
            {translationState === "pending" && <p className="phone-menu-note">{t("lang.pending")}</p>}
            <button type="button" className="phone-menu-link" onClick={onToggleTheme}>{dark ? t("common.light") : t("common.dark")}</button>
          </div>
        </div>
      )}
    </header>
  );
}
