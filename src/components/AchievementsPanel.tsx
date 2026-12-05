import { useI18n } from "../i18n/index.tsx";
import { achievementProgress, type ActivitySummary } from "../features/account/profile.ts";
import type { MessageKey } from "../i18n/translate.ts";

/** A code from the database turned into a sentence, with a safe fallback for an unknown code. */
export function achievementTitle(code: string, t: (key: MessageKey) => string): string {
  const key = ("ach." + code) as MessageKey;
  const text = t(key);
  return text === key ? code : text;
}

type Props = {
  activity: ActivitySummary;
  earned: string[];
  /** Hide the locked ones: the public profile shows only what was earned. */
  earnedOnly?: boolean;
};

export function AchievementsPanel({ activity, earned, earnedOnly = false }: Props) {
  const { t } = useI18n();
  const items = achievementProgress(activity, earned);
  const visible = earnedOnly ? items.filter((item) => item.earned) : items;
  const earnedCount = items.filter((item) => item.earned).length;

  return (
    <section className="achievements-panel" aria-labelledby="achievements-title">
      <div className="card-heading">
        <div>
          <span className="card-kicker">NAQLA / ACHIEVEMENTS</span>
          <h2 id="achievements-title">{t("profile.achievementsTitle")}</h2>
        </div>
        <span className="move-count">{earnedCount}/{items.length}</span>
      </div>
      {!earnedOnly && <p className="panel-intro">{t("profile.achievementsIntro")}</p>}
      {visible.length === 0 ? (
        <p className="panel-empty">{t("profile.achievementLocked")}</p>
      ) : (
        <ul className="achievement-grid">
          {visible.map((item) => (
            <li key={item.code} className={item.earned ? "achievement earned" : "achievement locked"}>
              <span className="achievement-icon" aria-hidden="true">{item.icon}</span>
              <div className="achievement-copy">
                <strong>{achievementTitle(item.code, t)}</strong>
                {!item.earned && (
                  <small>{t("profile.achievementProgress", { current: item.current, goal: item.goal })}</small>
                )}
              </div>
              {item.earned && <span className="achievement-tick" aria-hidden="true">✓</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
