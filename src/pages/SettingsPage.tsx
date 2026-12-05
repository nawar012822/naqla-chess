import { useI18n } from "../i18n/index.tsx";
import { useTheme } from "../lib/theme.tsx";
import { useGame } from "../features/game/GameProvider.tsx";
import { PageHeading } from "../components/PageHeading.tsx";

export function SettingsPage() {
  const { t, isRtl, locale, setLocale } = useI18n();
  const { dark, setTheme } = useTheme();
  const game = useGame();

  return (
    <section className="content-page settings-page">
      <PageHeading eyebrow={t("settings.eyebrow")} title={t("settings.title")} intro={t("settings.intro")} />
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
          <div><strong>{t("settings.orientation")}</strong><small>{t("settings.orientationHint")}</small></div>
          <div className="segmented-control">
            <button type="button" className={!game.flipped ? "chosen" : ""} onClick={() => game.setFlipped(false)}>{t("settings.whiteBottom")}</button>
            <button type="button" className={game.flipped ? "chosen" : ""} onClick={() => game.setFlipped(true)}>{t("settings.blackBottom")}</button>
          </div>
        </div>
      </div>
      <div className="settings-card settings-note-card">
        <div className="setting-row">
          <div><strong>{t("settings.moreTitle")}</strong><small>{t("settings.moreBody")}</small></div>
          <span className="coming-tag">{t("common.inDevelopment")}</span>
        </div>
      </div>
      <div className="privacy-note">
        <span>⌑</span>
        <div><strong>{t("settings.privacyTitle")}</strong><p>{t("settings.privacyBody")}</p></div>
      </div>
      <p className="settings-dir-note">{isRtl ? "RTL · العربية" : "LTR · English"}</p>
    </section>
  );
}
