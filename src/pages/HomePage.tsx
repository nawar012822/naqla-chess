import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { FeatureCard } from "../components/PlannedList.tsx";
import { DestinationGrid } from "../components/DestinationGrid.tsx";
import { listTournaments, type TournamentRow } from "../features/tournaments/api.ts";
import { supabaseClient } from "../lib/supabase.ts";
import { HomeLesson } from "../components/HomeLesson.tsx";
import { HomeCoach } from "../components/HomeCoach.tsx";
import { HomeCommunity } from "../components/HomeCommunity.tsx";
import { loadHomeCommunity, type HomeCommunity as HomeCommunityData } from "../features/home/community.ts";

/** The counts the home page is allowed to show. Every one comes back from the database. */
type PlatformStats = {
  puzzles_active: number;
  puzzle_themes: number;
  lessons: number;
  accounts: number;
};

/**
 * The numbers block.
 *
 * Nothing here is typed in: the page asks the database for its own counts through
 * `platform_stats()` (docs/migrations/2026-12-06-platform-stats.sql) and prints what comes back.
 * If the function is missing, or the read fails, or accounts are off in this build, the block does
 * not render at all - a page that cannot count says nothing rather than showing a zero or a guess.
 *
 * What is shown is content depth: puzzles, puzzle themes, lessons. The function also returns the
 * account count, the saved games and the puzzle attempts, and none of them is on the page yet - a
 * visitor reading "3 accounts" next to 179 puzzles learns only that the site is new, which is a
 * choice about which true numbers a first-time visitor sees, not a way of hiding one. Adding any of
 * them back is one tile here.
 */
function usePlatformStats(): PlatformStats | null {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const client = await supabaseClient();
      if (!client) return;
      const { data, error } = await client.rpc("platform_stats");
      if (cancelled || error || !data) return;
      const row = data as Partial<PlatformStats>;
      const nums = [row.puzzles_active, row.puzzle_themes, row.lessons, row.accounts];
      if (nums.some((value) => typeof value !== "number" || !Number.isFinite(value))) return;
      setStats(row as PlatformStats);
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return stats;
}

export function HomePage() {
  const { t, locale } = useI18n();
  const [next, setNext] = useState<TournamentRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const stats = usePlatformStats();
  const number = (value: number) => new Intl.NumberFormat(locale === "ar-EG" ? "ar-EG" : "en").format(value);
  const [community, setCommunity] = useState<HomeCommunityData | null>(null);
  const [communityFailed, setCommunityFailed] = useState(false);

  // The strip shows a real tournament from the database, or says there is none. Never a placeholder card.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await listTournaments("open");
      if (cancelled) return;
      setNext(result.ok ? result.rows[0] ?? null : null);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // The community section reads the same feed and the same topic counts as the community page, so
  // it can never show a discussion that page would hide. A failed read says so instead of showing
  // an empty community that looks like a quiet one.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const summary = await loadHomeCommunity(3);
      if (cancelled) return;
      if (summary) setCommunity(summary);
      else setCommunityFailed(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const startsAt = next
    ? new Intl.DateTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(next.starts_at))
    : "";

  return (
    <div className="home-page">
      <section className="page-hero">
        <span className="eyebrow"><span className="eyebrow-dot" /> {t("home.eyebrow")}</span>
        <h1>{t("home.title")}</h1>
        <p className="hero-lead">{t("home.subtitle")}</p>
        <div className="hero-actions">
          <Link className="primary-button" to="/play">{t("home.ctaPlay")} <span>↗</span></Link>
          <Link className="secondary-button" to="/academy">{t("home.ctaLearn")}</Link>
          <Link className="secondary-button" to="/coach">{t("home.ctaCoach")}</Link>
        </div>
        <div className="hero-art" aria-hidden="true"><span>♞</span><i /></div>
      </section>

      <DestinationGrid />

      {stats && (
        <section className="home-stats" aria-labelledby="home-stats-heading">
          <div className="section-head">
            <span className="card-kicker">{t("home.statsKicker")}</span>
            <h2 id="home-stats-heading">{t("home.statsTitle")}</h2>
          </div>
          <dl className="home-stats-grid">
            <div className="home-stat">
              <dt>{t("home.statPuzzles")}</dt>
              <dd>{number(stats.puzzles_active)}</dd>
            </div>
            <div className="home-stat">
              <dt>{t("home.statThemes")}</dt>
              <dd>{number(stats.puzzle_themes)}</dd>
            </div>
            <div className="home-stat">
              <dt>{t("home.statLessons")}</dt>
              <dd>{number(stats.lessons)}</dd>
            </div>
          </dl>
          <p className="home-stats-note">{t("home.statsNote")}</p>
        </section>
      )}

      <section className="features-section" aria-labelledby="features-heading">
        <div className="section-head">
          <h2 id="features-heading">{t("home.featuresKicker")}</h2>
        </div>
        <div className="principle-grid">
          <FeatureCard index="01" icon="♟" title={t("home.featurePlayTitle")} body={t("home.featurePlayBody")} />
          <FeatureCard index="03" icon="✣" title={t("home.featureLearnTitle")} body={t("home.featureLearnBody")} />
        </div>
      </section>

      <HomeLesson lessonCount={stats ? stats.lessons : null} />

      <HomeCoach />

      <HomeCommunity data={community} failed={communityFailed} />

      <section className="home-tournaments" aria-labelledby="home-tournaments-heading">
        <div className="section-head">
          <h2 id="home-tournaments-heading">{t("home.tournamentsTitle")}</h2>
          <Link className="secondary-button" to="/tournaments">{t("home.tournamentsCta")}</Link>
        </div>
        {next ? (
          <Link className="home-tournament-card" to="/tournaments">
            <strong>{next.name}</strong>
            <span className="home-tournament-meta">
              {t("home.tournamentsNext", { date: startsAt, n: next.players, max: next.max_players })}
            </span>
          </Link>
        ) : (
          <p className="home-note">{loaded ? t("home.tournamentsEmpty") : t("home.tournamentsLoading")}</p>
        )}
      </section>
    </div>
  );
}
