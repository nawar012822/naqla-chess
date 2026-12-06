/**
 * Compact badge strip for a profile (spec 5.14: الشارات). Renders nothing when the player has no
 * badge yet, shows at most six and folds the rest into a "+N" chip so it never crowds the page.
 */
import { useEffect, useState } from "react";
import { useI18n } from "../../i18n/index.tsx";
import { achievementTitle } from "../AchievementsPanel.tsx";
import { loadBadges, type Badge } from "../../features/profile/badges.ts";

const SHOWN = 6;

export function BadgesBlock({ userId }: { userId: string }) {
  const { t } = useI18n();
  const [badges, setBadges] = useState<Badge[] | null>(null);

  useEffect(() => {
    let alive = true;
    loadBadges(userId)
      .then((list) => { if (alive) setBadges(list); })
      .catch(() => { if (alive) setBadges([]); });
    return () => { alive = false; };
  }, [userId]);

  if (!badges || badges.length === 0) return null;
  const shown = badges.slice(0, SHOWN);
  const rest = badges.length - shown.length;

  return (
    <section className="badges-block" aria-labelledby="badges-title">
      <div className="card-heading">
        <div>
          <span className="card-kicker">{t("kicker.badges")}</span>
          <h2 id="badges-title">{t("profile.badgesTitle")}</h2>
        </div>
      </div>
      <ul className="badge-list">
        {shown.map((badge) => (
          <li key={badge.code} className="badge" title={badge.label ? achievementTitle(badge.label, t) : t(`profile.badge.${badge.code}` as never)}>
            <span className="badge-icon" aria-hidden="true">{badge.icon}</span>
            <span>{badge.label ? achievementTitle(badge.label, t) : t(`profile.badge.${badge.code}` as never)}</span>
          </li>
        ))}
        {rest > 0 ? <li className="badge badge-more">{t("profile.badgesMore", { n: rest })}</li> : null}
      </ul>
    </section>
  );
}
