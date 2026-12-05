import { useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { AchievementsPanel } from "../components/AchievementsPanel.tsx";
import { Link } from "../lib/router.tsx";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import { levels, lessons } from "../content/lessons.ts";
import { loadPublicProfile, type PublicProfile } from "../lib/supabase.ts";

/** The handle from ?u=..., read straight from the address bar so a shared link always works. */
function handleFromLocation(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get("u") ?? "").trim().toLowerCase();
}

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

/** What a visitor sees: only the parts the owner published, decided by the database. */
export function PublicProfilePage() {
  const { t, locale } = useI18n();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const handle = handleFromLocation();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = handle ? await loadPublicProfile(handle) : null;
      if (cancelled) return;
      setProfile(result);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [handle]);

  if (loading) {
    return (
      <section className="content-page narrow-page">
        <PageHeading eyebrow={t("player.eyebrow")} title={t("player.title")} intro="" />
        <p className="field-hint" role="status">{t("account.loading")}</p>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="content-page narrow-page">
        <PageHeading eyebrow={t("player.eyebrow")} title={t("player.missing")} intro={t("player.missingBody")} />
        <Link className="secondary-button" to="/">{t("player.back")}</Link>
      </section>
    );
  }

  const lessonsDone = profile.learning?.lessons ?? 0;
  const levelIndex = levelFromLessonsDone(lessonsDone);
  // An entry the organiser removed is not part of anyone's record.
  const tournaments = (profile.tournaments ?? []).filter((row) => row.entry_status !== "removed");

  return (
    <section className="content-page narrow-page player-page">
      <div className="profile-hero">
        <div className="avatar-large profile-avatar" aria-hidden="true">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" />
          ) : (
            <span>{(profile.display_name || profile.handle).charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="profile-identity">
          <h2>{profile.display_name || profile.handle}</h2>
          <p className="profile-handle" dir="ltr">@{profile.handle}</p>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          {profile.joined_at && (
            <p className="profile-meta">{t("player.joined", { date: formatDate(locale, new Date(profile.joined_at)) })}</p>
          )}
        </div>
      </div>

      {profile.learning && (
        <section className="learning-panel">
          <div className="card-heading">
            <div>
              <span className="card-kicker">NAQLA / LEARNING</span>
              <h2>{t("player.learning")}</h2>
            </div>
            <span className="level-pill">{t("profile.learningLevel", { n: levelIndex })}</span>
          </div>
          <p className="panel-intro">{t("player.lessons", { count: lessonsDone })}</p>
        </section>
      )}

      {profile.stats && (
        <section className="profile-stats" aria-label={t("player.stats")}>
          <div className="profile-stat"><strong>{profile.stats.games}</strong><span>{t("profile.statGames")}</span></div>
          <div className="profile-stat"><strong>{profile.stats.reviews}</strong><span>{t("profile.statReviews")}</span></div>
          <div className="profile-stat"><strong>{profile.achievements.length}</strong><span>{t("profile.statAchievements")}</span></div>
        </section>
      )}

      {profile.ratings && profile.ratings.length > 0 && (
        <section className="ratings-panel">
          <div className="card-heading">
            <div>
              <span className="card-kicker">NAQLA / RATINGS</span>
              <h2>{t("player.ratings")}</h2>
            </div>
          </div>
          <ul className="rating-grid">
            {profile.ratings.map((rating) => (
              <li key={rating.category}>
                <span>{RATING_LABELS[rating.category] ? t(RATING_LABELS[rating.category]) : rating.category}</span>
                <strong>{rating.rating}</strong>
                <small>{t("social.boardGamesShort", { count: rating.games })}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tournaments.length > 0 && (
        <section className="public-games">
          <div className="card-heading">
            <div>
              <span className="card-kicker">NAQLA / TOURNAMENTS</span>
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

      <section className="achievements-panel">
        <div className="card-heading">
          <div>
            <span className="card-kicker">NAQLA / ACHIEVEMENTS</span>
            <h2>{t("player.achievementsTitle")}</h2>
          </div>
        </div>
        <AchievementsPanel
          activity={{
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
      </section>

      <section className="public-games">
        <div className="card-heading">
          <div>
            <span className="card-kicker">NAQLA / GAMES</span>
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
    </section>
  );
}

/**
 * The public profile only knows how many lessons are finished, not which ones, so the level is
 * the last one whose lessons are all inside that count.
 */
function levelFromLessonsDone(lessonsDone: number): number {
  let covered = 0;
  let reached = 1;
  for (const level of levels) {
    covered += lessons.filter((lesson) => lesson.level === level.id).length;
    if (lessonsDone >= covered) reached = Math.min(levels.length, levels.indexOf(level) + 2);
    else break;
  }
  return reached;
}