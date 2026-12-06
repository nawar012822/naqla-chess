import { useEffect, useState } from "react";
import { EMPTY_ACTIVITY } from "../features/account/profile.ts";
import { AchievementsPanel } from "./AchievementsPanel.tsx";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import { levels } from "../content/lessons.ts";
import { loadPublicLearningLevel, shownLevel, type LearningLevelRow } from "../features/profile/learningLevel.ts";
import { gamesCountText, lessonsDoneText } from "../features/profile/counts.ts";
import type { PublicProfile } from "../lib/supabase.ts";

const RATING_LABELS: Record<string, "social.categoryBullet" | "social.categoryBlitz" | "social.categoryRapid" | "social.categoryClassical"> = {
  bullet: "social.categoryBullet",
  blitz: "social.categoryBlitz",
  rapid: "social.categoryRapid",
  classical: "social.categoryClassical",
};

const ENTRY_LABELS: Record<string, "player.entryRegistered" | "player.entryWithdrawn"> = {
  registered: "player.entryRegistered",
  withdrawn: "player.entryWithdrawn",
};

/**
 * Everything a visitor may see of a player (5.14), in one place so both entry points show the
 * same page: the shared link at /player?u=<handle> and the player page at /players/:id.
 * The database already removed the blocks the owner kept private, so nothing here decides
 * what is visible.
 */
export function PublicProfileBlocks({ profile }: { profile: PublicProfile }) {
  const { t, locale } = useI18n();
  const lessonsDone = profile.learning?.lessons ?? 0;
  // The level comes from the database's own view, keyed by handle, so a private or hidden-learning
  // profile simply has none and the block stays off the page.
  const [publicLevel, setPublicLevel] = useState<LearningLevelRow | null>(null);
  useEffect(() => {
    let alive = true;
    if (!profile.handle) return;
    loadPublicLearningLevel(profile.handle)
      .then((row) => { if (alive) setPublicLevel(row); })
      .catch(() => {});
    return () => { alive = false; };
  }, [profile.handle]);
  // An entry the organiser removed is not part of anyone's record.
  const tournaments = (profile.tournaments ?? []).filter((row) => row.entry_status !== "removed");
  const ratings = profile.ratings ?? [];

  return (
    <>
      {/* The RPC row is the source of truth: the panel shows whenever the database publishes a level. */}
      {publicLevel && (
        <section className="learning-panel">
          <div className="card-heading">
            <div>
              <span className="card-kicker">{t("kicker.learning")}</span>
              <h2>{t("player.learning")}</h2>
            </div>
            <span className="level-pill">{t("profile.learningLevel", { n: shownLevel(publicLevel.completed, levels.length) })}</span>
          </div>
          <p className="panel-intro">{lessonsDoneText(t, locale, publicLevel.lessons)}</p>
        </section>
      )}

      {profile.stats && (
        <section className="profile-stats" aria-label={t("player.stats")}>
          <div className="profile-stat"><strong>{profile.stats.games}</strong><span>{t("profile.statGames")}</span></div>
          <div className="profile-stat"><strong>{profile.stats.reviews}</strong><span>{t("profile.statReviews")}</span></div>
          <div className="profile-stat"><strong>{profile.achievements.length}</strong><span>{t("profile.statAchievements")}</span></div>
        </section>
      )}

      {ratings.length > 0 && (
        <section className="ratings-panel">
          <div className="card-heading">
            <div>
              <span className="card-kicker">{t("kicker.ratings")}</span>
              <h2>{t("player.ratings")}</h2>
            </div>
          </div>
          <ul className="rating-grid">
            {ratings.map((rating) => (
              <li key={rating.category}>
                <span>{RATING_LABELS[rating.category] ? t(RATING_LABELS[rating.category]) : rating.category}</span>
                <strong>{rating.rating}</strong>
                <small>{gamesCountText(t, locale, rating.games)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tournaments.length > 0 && (
        <section className="public-games">
          <div className="card-heading">
            <div>
              <span className="card-kicker">{t("kicker.tournaments")}</span>
              <h2>{t("player.tournaments")}</h2>
            </div>
          </div>
          <ul className="public-game-list">
            {tournaments.map((row, index) => (
              <li key={row.name + "-" + index}>
                <strong>{row.name}</strong>
                <span className="public-game-meta">
                  {row.starts_at ? formatDate(locale, new Date(row.starts_at)) : ""}
                  {ENTRY_LABELS[row.entry_status ?? ""] ? " · " + t(ENTRY_LABELS[row.entry_status ?? ""]) : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The panel carries its own heading, so a wrapper here would print it twice. */}
      <AchievementsPanel
        activity={{
          ...EMPTY_ACTIVITY,
          games: profile.stats?.games ?? 0,
          reviews: profile.stats?.reviews ?? 0,
          tournaments: tournaments.length,
          activeDays: 0,
          lessons: lessonsDone,
          quizPassed: profile.learning?.quiz_passed ?? false,
          progress: [],
        }}
        earned={profile.achievements.map((item) => item.code)}
        earnedOnly
      />

      <section className="public-games">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.games")}</span>
            <h2>{t("player.gamesTitle")}</h2>
          </div>
        </div>
        {profile.games.length === 0 ? (
          <p className="panel-empty">{t("player.noGames")}</p>
        ) : (
          <ul className="public-game-list">
            {profile.games.map((game) => (
              <li key={game.id}>
                <strong dir="ltr">
                  {game.white_name || "?"} <span aria-hidden="true">·</span> {game.black_name || "?"}
                </strong>
                <span className="public-game-meta">
                  {game.result || "?"} {game.played_at ? "· " + formatDate(locale, new Date(game.played_at)) : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
