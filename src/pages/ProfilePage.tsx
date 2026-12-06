import { useCallback, useEffect, useState } from "react";
import { AccountPanel } from "../components/AccountPanel.tsx";
import { Avatar } from "../components/Avatar.tsx";
import { AchievementsPanel, achievementTitle } from "../components/AchievementsPanel.tsx";
import { PlayerDashboard } from "../components/PlayerDashboard.tsx";
import { BadgesBlock } from "../components/profile/BadgesBlock.tsx";
import { loadLearningLevel, shownLevel } from "../features/profile/learningLevel.ts";
import { lessonCountText } from "../features/profile/counts.ts";
import { PrivacyPanel } from "../components/PrivacyPanel.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { ProfileEditor } from "../components/ProfileEditor.tsx";
import { RoleBadge } from "../components/RoleBadge.tsx";
import { SavedReviews } from "../components/SavedReviews.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { DevelopmentNotice } from "../components/PlannedList.tsx";
import { Link } from "../lib/router.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import { levels, lessons } from "../content/lessons.ts";
import {
  EMPTY_ACTIVITY,
  learningSummary,
  readActivity,
  summariseReviews,
  type ActivitySummary,
  type ReviewStats,
} from "../features/account/profile.ts";
import { SessionSkeleton } from "../components/SessionSkeleton.tsx";
import {
  isConfigured,
  loadActivitySummary,
  loadEarnedAchievements,
  loadMyProfile,
  loadReviewStats,
  refreshAchievements,
  type ProfileRow,
} from "../lib/supabase.ts";

/** The owner's own page: picture, name, level, achievements, privacy and saved reviews. */
export function ProfilePage() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [academyLevel, setAcademyLevel] = useState<{ completed: number; lessons: number } | null>(null);
  const [activity, setActivity] = useState<ActivitySummary>(EMPTY_ACTIVITY);
  const [earned, setEarned] = useState<string[]>([]);
  const [newAchievement, setNewAchievement] = useState<string | null>(null);
  const [reviewStats, setReviewStats] = useState<ReviewStats | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    // Grant whatever the stored events already prove, then read the result.
    const fresh = await refreshAchievements();
    const [row, summary, earnedRows, reviews] = await Promise.all([
      loadMyProfile(),
      loadActivitySummary(),
      loadEarnedAchievements(),
      loadReviewStats(),
    ]);
    setReviewStats(summariseReviews(reviews));
    setProfile(row);
    setActivity(readActivity(summary));
    setEarned(earnedRows.map((item) => item.code));
    setNewAchievement(fresh.length > 0 ? fresh[0] : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;
    if (!auth.userId) {
      setAcademyLevel(null);
      return;
    }
    loadLearningLevel(auth.userId)
      .then((row) => { if (alive) setAcademyLevel(row); })
      .catch(() => {});
    return () => { alive = false; };
  }, [auth.userId]);

  useEffect(() => {
    if (auth.status !== "signedIn") {
      setProfile(null);
      setLoading(false);
      return;
    }
    void load();
  }, [auth.status, auth.userId, load]);

  if (!isConfigured()) {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("profile.eyebrow")} title={t("profile.title")} intro={t("profile.intro")} />
        <AccountPanel />
        <DevelopmentNotice
          title={t("profile.planned")}
          body={t("profile.intro")}
          badge={t("common.inDevelopment")}
          items={[t("profile.planned1"), t("profile.planned2"), t("profile.planned3"), t("profile.planned4")]}
          dependsOn={t("profile.depends")}
        />
      </section>
    );
  }

  if (auth.status === "loading") {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("profile.eyebrow")} title={t("profile.title")} intro={t("profile.intro")} />
        <SessionSkeleton />
      </section>
    );
  }

  if (auth.status !== "signedIn") {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("profile.eyebrow")} title={t("profile.title")} intro={t("profile.intro")} />
        <AccountPanel />
      </section>
    );
  }

  const learning = learningSummary(activity.progress, levels, lessons);
  const levelNumber = learning.currentLevel ? learning.levelIndex + 1 : levels.length;
  // The Academy view counts levels completed; the pill shows the level the player is on.
  const shown = academyLevel ? shownLevel(academyLevel.completed, levels.length) : levelNumber;
  const displayName = profile?.display_name?.trim() || t("dash.player");

  return (
    <section className="content-page profile-page">
      <PageHeading eyebrow={t("profile.eyebrow")} title={t("profile.title")} intro={t("profile.intro")} />

      <div className="profile-hero">
        <Avatar url={profile?.avatar_url} name={displayName} className="avatar-large profile-avatar" />
        <div className="profile-identity">
          <h2>{displayName}</h2>
          {profile?.handle && <p className="profile-handle" dir="ltr">@{profile.handle}</p>}
          {profile?.bio && <p className="profile-bio">{profile.bio}</p>}
          <p className="profile-meta">
            {profile?.created_at && t("profile.joined", { date: formatDate(locale, new Date(profile.created_at)) })}
            {activity.quizPassed && <span className="profile-flag">{t("profile.quizPassed")}</span>}
          </p>
        </div>
        <button type="button" className="secondary-button profile-edit-toggle" onClick={() => setEditing((open) => !open)}>
          {editing ? t("profile.cancel") : t("profile.edit")}
        </button>
      </div>

      {newAchievement && (
        <p className="achievement-banner" role="status">
          <span aria-hidden="true">★</span> {t("profile.achievementNew", { title: achievementTitle(newAchievement, t) })}
        </p>
      )}

      {editing && profile && (
        <ProfileEditor
          profile={profile}
          onSaved={(next) => {
            setProfile(next);
            setEditing(false);
          }}
        />
      )}

      <section className="profile-stats" aria-label={t("profile.statsTitle")}>
        <div className="profile-stat"><strong>{activity.games}</strong><span>{t("profile.statGames")}</span></div>
        <div className="profile-stat"><strong>{activity.reviews}</strong><span>{t("profile.statReviews")}</span></div>
        <div className="profile-stat"><strong>{activity.lessons}</strong><span>{t("profile.statLessons")}</span></div>
        <div className="profile-stat"><strong>{earned.length}</strong><span>{t("profile.statAchievements")}</span></div>
      </section>

      {auth.userId && <PlayerDashboard userId={auth.userId} />}

      {auth.userId && <BadgesBlock userId={auth.userId} />}

      <section className="learning-panel" aria-labelledby="learning-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.learning")}</span>
            <h2 id="learning-title">{t("profile.learningTitle")}</h2>
          </div>
          <span className="level-pill">{t("profile.learningLevel", { n: shown })}</span>
        </div>
        <p className="panel-intro">
          {learning.currentLevel
            ? learning.levelLessonsTotal > 0
              ? t("profile.learningDone", { done: learning.levelLessonsDone, total: lessonCountText(t, locale, learning.levelLessonsTotal) })
              : t("profile.learningNone")
            : t("profile.learningAll")}
        </p>
        <div className="learning-bar" role="presentation">
          <span style={{ width: `${learning.totalLessons ? Math.round((learning.lessonsDone / learning.totalLessons) * 100) : 0}%` }} />
        </div>
        <p className="field-hint">{learning.lessonsDone}/{learning.totalLessons}</p>
        {learning.nextLesson && (
          <p className="learning-next">
            {t("profile.learningNext", { title: learning.nextLesson.title[locale] })}
          </p>
        )}
        <div className="account-actions">
          <Link className="secondary-button" to="/academy">{t("profile.learningGo")}</Link>
        </div>
      </section>

      <section className="performance-panel" aria-labelledby="performance-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.performance")}</span>
            <h2 id="performance-title">{t("perf.title")}</h2>
          </div>
        </div>
        {reviewStats && reviewStats.games > 0 ? (
          <>
            <p className="panel-intro">{t("perf.intro", { count: reviewStats.games })}</p>
            <div className="profile-stats performance-stats">
              <div className="profile-stat"><strong>{reviewStats.games}</strong><span>{t("perf.games")}</span></div>
              <div className="profile-stat"><strong>{reviewStats.blundersPerGame}</strong><span>{t("perf.blunders")}</span></div>
              <div className="profile-stat"><strong>{reviewStats.flaggedPerGame}</strong><span>{t("perf.flagged")}</span></div>
            </div>
            <p className="field-hint">
              {reviewStats.trend === "better"
                ? t("perf.better")
                : reviewStats.trend === "worse"
                  ? t("perf.worse")
                  : reviewStats.trend === "steady"
                    ? t("perf.steady")
                    : t("perf.unknown")}
            </p>
          </>
        ) : (
          <EmptyState body={t("perf.empty")} action={{ label: t("empty.profileAction"), to: "/coach" }} />
        )}
      </section>

      <AchievementsPanel activity={activity} earned={earned} />

      {profile && <PrivacyPanel profile={profile} onSaved={setProfile} />}

      <RoleBadge />
      <SavedReviews />
      {loading && <p className="field-hint" role="status">{t("account.loading")}</p>}
    </section>
  );
}
