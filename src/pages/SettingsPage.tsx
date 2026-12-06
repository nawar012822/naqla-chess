import { useI18n } from "../i18n/index.tsx";
import { useTheme } from "../lib/theme.tsx";
import { useBoardStyle } from "../lib/boardStyle.tsx";
import { BOARD_THEMES } from "../lib/boardThemes.ts";
import { useGame } from "../features/game/GameProvider.tsx";
import { NotificationSettings } from "../components/NotificationSettings.tsx";
import { ExperienceSettings } from "../components/ExperienceSettings.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { SecurityPanel } from "../components/SecurityPanel.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { SessionSkeleton } from "../components/SessionSkeleton.tsx";

export function SettingsPage() {
  const { t, isRtl, locale, setLocale } = useI18n();
  const { dark, setTheme } = useTheme();
  const { pieceSet, boardStyle, boardTheme, setPieceSet, setBoardStyle, setBoardTheme } = useBoardStyle();
  const game = useGame();
  const auth = useAuth();

  return (
    <section className="content-page settings-page">
      <PageHeading eyebrow={t("settings.eyebrow")} title={t("settings.title")} intro={auth.status === "signedIn" ? t("settings.introSignedIn") : t("settings.intro")} />
      <div className="settings-card">
        <div className="setting-row">
          <div><strong>{t("settings.language")}</strong><small>{t("settings.languageHint")}</small></div>
          <div className="segmented-control">
            <button type="button" className={locale === "ar-EG" ? "chosen" : ""} onClick={() => setLocale("ar-EG")}>{t("common.arabic")}</button>
            <button type="button" className={locale === "en" ? "chosen" : ""} onClick={() => setLocale("en")}>{t("common.english")}</button>
          </div>
        </div>
        <div className="setting-row">
          <div><strong>{t("settings.appearance")}</strong><small>{t("settings.appearanceHint")}</small></div>
          <div className="segmented-control">
            <button type="button" className={!dark ? "chosen" : ""} onClick={() => setTheme("light")}>☼ {t("common.light")}</button>
            <button type="button" className={dark ? "chosen" : ""} onClick={() => setTheme("dark")}>☾ {t("common.dark")}</button>
          </div>
        </div>
        <div className="setting-row">
          <div><strong>{t("settings.pieceSet")}</strong><small>{t("settings.pieceSetHint")}</small></div>
          <div className="segmented-control">
            <button type="button" className={pieceSet === "classic" ? "chosen" : ""} onClick={() => setPieceSet("classic")}>{t("settings.setClassic")}</button>
            <button type="button" className={pieceSet === "outline" ? "chosen" : ""} onClick={() => setPieceSet("outline")}>{t("settings.setOutline")}</button>
            <button type="button" className={pieceSet === "solid" ? "chosen" : ""} onClick={() => setPieceSet("solid")}>{t("settings.setSolid")}</button>
          </div>
        </div>
        <div className="setting-row">
          <div><strong>{t("settings.display")}</strong><small>{t("settings.displayHint")}</small></div>
          <div className="segmented-control">
            <button type="button" className={boardStyle === "2d" ? "chosen" : ""} onClick={() => setBoardStyle("2d")}>{t("settings.display2d")}</button>
            <button type="button" className={boardStyle === "3d" ? "chosen" : ""} onClick={() => setBoardStyle("3d")}>{t("settings.display3d")}</button>
          </div>
        </div>
        <div className="setting-row">
          <div><strong>{t("settings.boardTheme")}</strong></div>
          <div className="segmented-control theme-options">
            {BOARD_THEMES.map((theme) => (
              <button
                type="button"
                key={theme.id}
                className={boardTheme === theme.id ? "chosen" : ""}
                aria-pressed={boardTheme === theme.id}
                onClick={() => setBoardTheme(theme.id)}
              >
                <span className="theme-swatch" style={{ "--sw-light": theme.light, "--sw-dark": theme.dark } as React.CSSProperties} aria-hidden="true" />
                {t(theme.labelKey)}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <div><strong>{t("settings.orientation")}</strong><small>{t("settings.orientationHint")}</small></div>
          <div className="segmented-control">
            <button type="button" className={!game.flipped ? "chosen" : ""} onClick={() => game.setFlipped(false)}>{t("settings.whiteBottom")}</button>
            <button type="button" className={game.flipped ? "chosen" : ""} onClick={() => game.setFlipped(true)}>{t("settings.blackBottom")}</button>
          </div>
        </div>
      </div>
      <h2 className="settings-subhead">{t("exp.title")}</h2>
      <ExperienceSettings />
      <h2 className="settings-subhead">{t("notif.settingsTitle")}</h2>
      <NotificationSettings />
      <div className="privacy-note">
        <span>⌑</span>
        <div>
          <strong>{t("settings.privacyTitle")}</strong>
          <p>{auth.status === "signedOut" ? t("settings.privacyBody") : t("settings.privacyBodySignedIn")}</p>
        </div>
      </div>
      {auth.status === "loading" ? (
        <SessionSkeleton />
      ) : auth.status === "signedIn" ? (
        <>
          <h2 className="security-section-title">{t("security.title")}</h2>
          <SecurityPanel email={auth.email} />
        </>
      ) : (
        <p className="settings-dir-note">{t("security.signInNeeded")}</p>
      )}
      <p className="settings-dir-note">{isRtl ? "RTL · العربية" : "LTR · English"}</p>
    </section>
  );
}
