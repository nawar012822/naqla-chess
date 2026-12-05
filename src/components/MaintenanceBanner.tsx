import { useI18n } from "../i18n/index.tsx";
import { usePublicSettings } from "../features/settings/public.ts";

/** Shown on every page while the owner has the site in maintenance mode. */
export function MaintenanceBanner() {
  const { t } = useI18n();
  const settings = usePublicSettings();
  if (settings.maintenance_mode !== true) return null;
  const text = typeof settings.maintenance_message === "string" && settings.maintenance_message.trim()
    ? settings.maintenance_message.trim()
    : t("settings.maintenanceDefault");
  return (
    <div className="maintenance-banner" role="status">
      <strong>{t("settings.maintenanceTitle")}</strong>
      <span>{text}</span>
    </div>
  );
}
