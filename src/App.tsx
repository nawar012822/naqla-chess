import { useI18n } from "./i18n/index.tsx";
import { useTheme } from "./lib/theme.tsx";
import { useRouter } from "./lib/router.tsx";
import { usePageMeta } from "./lib/seo.ts";
import { Header } from "./components/Header.tsx";
import { EmailVerifyBanner } from "./components/EmailVerifyBanner.tsx";
import { AnnouncementBanner } from "./components/AnnouncementBanner.tsx";
import { MaintenanceBanner } from "./components/MaintenanceBanner.tsx";
import { usePublicSettings, isOn } from "./features/settings/public.ts";
import { useAuth } from "./features/auth/useAuth.ts";
import { useSoundPreference } from "./features/settings/useSoundPreference.ts";
import { startDueTournaments } from "./features/tournaments/api.ts";
import { startPresenceHeartbeat } from "./features/social/presence.ts";
import { Footer } from "./components/Footer.tsx";
import { Toast } from "./components/Toast.tsx";
import { useGame } from "./features/game/GameProvider.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { lazy, Suspense } from "react";

/**
 * Every page except the home page is its own chunk.
 *
 * A visitor on a phone on a slow connection was waiting for the puzzle set, the lesson content and
 * the admin panel before the home page could paint, because one bundle carried all 25 pages. Each
 * page is now fetched when its route is opened, and the home page stays in the entry bundle so the
 * first screen never waits on a second request.
 */
const PlayPage = lazy(() => import("./pages/PlayPage.tsx").then((m) => ({ default: m.PlayPage })));
const OnlineGamePage = lazy(() => import("./pages/OnlineGamePage.tsx").then((m) => ({ default: m.OnlineGamePage })));
const OnlineLobbyPage = lazy(() => import("./pages/OnlineLobbyPage.tsx").then((m) => ({ default: m.OnlineLobbyPage })));
const OnlineInvitePage = lazy(() => import("./pages/OnlineInvitePage.tsx").then((m) => ({ default: m.OnlineInvitePage })));
const CoachPage = lazy(() => import("./pages/CoachPage.tsx").then((m) => ({ default: m.CoachPage })));
const AnalysisPage = lazy(() => import("./pages/AnalysisPage.tsx").then((m) => ({ default: m.AnalysisPage })));
const AcademyPage = lazy(() => import("./pages/AcademyPage.tsx").then((m) => ({ default: m.AcademyPage })));
const PuzzlesPage = lazy(() => import("./pages/PuzzlesPage.tsx").then((m) => ({ default: m.PuzzlesPage })));
const TournamentsPage = lazy(() => import("./pages/TournamentsPage.tsx").then((m) => ({ default: m.TournamentsPage })));
const CommunityPage = lazy(() => import("./pages/CommunityPage.tsx").then((m) => ({ default: m.CommunityPage })));
const FriendsPage = lazy(() => import("./pages/FriendsPage.tsx").then((m) => ({ default: m.FriendsPage })));
const LeaderboardPage = lazy(() => import("./pages/LeaderboardPage.tsx").then((m) => ({ default: m.LeaderboardPage })));
const MessagesPage = lazy(() => import("./pages/MessagesPage.tsx").then((m) => ({ default: m.MessagesPage })));
const PlayerPage = lazy(() => import("./pages/PlayerPage.tsx").then((m) => ({ default: m.PlayerPage })));
const PublicProfilePage = lazy(() => import("./pages/PublicProfilePage.tsx").then((m) => ({ default: m.PublicProfilePage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage.tsx").then((m) => ({ default: m.ProfilePage })));
const AccountPage = lazy(() => import("./pages/AccountPage.tsx").then((m) => ({ default: m.AccountPage })));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage.tsx").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage.tsx").then((m) => ({ default: m.ResetPasswordPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage.tsx").then((m) => ({ default: m.SettingsPage })));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage.tsx").then((m) => ({ default: m.NotificationsPage })));
const AdminPage = lazy(() => import("./pages/AdminPage.tsx").then((m) => ({ default: m.AdminPage })));
const LegalPage = lazy(() => import("./pages/LegalPage.tsx").then((m) => ({ default: m.LegalPage })));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.tsx").then((m) => ({ default: m.NotFoundPage })));

import type { RouteId } from "./lib/routes.ts";
import { useEffect } from "react";

export const BUILD_VERSION = "0.3.0";

function SectionOff({ nameKey }: { nameKey: string }) {
  const { t } = useI18n();
  const name = t(nameKey as never);
  return (
    <section className="content-page">
      <div className="section-off">
        <h1>{t("settings.sectionOffTitle", { name }) as string}</h1>
        <p>{t("settings.sectionOffBody")}</p>
      </div>
    </section>
  );
}

function RouteView({ id, params }: { id: RouteId; params: Record<string, string> }) {
  const settings = usePublicSettings();
  switch (id) {
    case "home": return <HomePage />;
    case "play": return <PlayPage />;
    case "coach": return <CoachPage />;
    case "analysis": return <AnalysisPage />;
    case "academy": return isOn(settings, "academy_enabled") ? <AcademyPage /> : <SectionOff nameKey="nav.academy" />;
    case "puzzles": return isOn(settings, "puzzles_enabled") ? <PuzzlesPage /> : <SectionOff nameKey="puzzles.title" />;
    case "tournaments": return isOn(settings, "tournaments_enabled") ? <TournamentsPage /> : <SectionOff nameKey="nav.tournaments" />;
    case "community": return isOn(settings, "community_enabled") ? <CommunityPage /> : <SectionOff nameKey="nav.community" />;
    case "friends": return <FriendsPage />;
    case "leaderboard": return <LeaderboardPage />;
    case "messages": return <MessagesPage />;
    case "playerById": return <PlayerPage playerId={params.id ?? ""} />;
    case "onlineLobby": return <OnlineLobbyPage />;
    case "onlineInvite": return <OnlineInvitePage code={params.code ?? ""} />;
    case "onlineGame": return <OnlineGamePage gameId={params.id ?? ""} />;
    case "account": return <AccountPage />;
    case "forgotPassword": return <ForgotPasswordPage />;
    case "resetPassword": return <ResetPasswordPage />;
    case "profile": return <ProfilePage />;
    case "player": return <PublicProfilePage />;
    case "settings": return <SettingsPage />;
    case "notifications": return <NotificationsPage />;
    case "admin": return <AdminPage />;
    case "privacy": return <LegalPage kind="privacy" />;
    case "terms": return <LegalPage kind="terms" />;
    case "licenses": return <LegalPage kind="licenses" />;
    default: return <NotFoundPage />;
  }
}

export default function App() {
  const { route, params } = useRouter();
  const { uiLocale, dir, t } = useI18n();
  const { dark, toggleTheme } = useTheme();
  const { toast } = useGame();
  const auth = useAuth();
  // The account's sound choice follows the person onto this device.
  useSoundPreference();

  // The interface language drives the tab title and description, not the content language.
  usePageMeta(route, uiLocale);

  // A tournament starts when its time arrives. The database job does that every minute; this also
  // asks on every visit, so a site that has no cron job running still starts what is due.
  useEffect(() => {
    void startDueTournaments();
  }, []);

  // Keep this player's "last seen" fresh while they are on the site.
  useEffect(() => {
    if (auth.status !== "signedIn") return;
    return startPresenceHeartbeat();
  }, [auth.status]);

  return (
    <div className={`app-shell ${dark ? "theme-dark" : "theme-light"}`} dir={dir}>
      <a className="skip-link" href="#main-content">{t("a11y.skipToContent")}</a>
      <Header dark={dark} onToggleTheme={toggleTheme} />
      <EmailVerifyBanner />
      <MaintenanceBanner />
      <AnnouncementBanner />
      <main className="page-wrap" id="main-content" tabIndex={-1}>
        <Suspense fallback={<div className="route-loading" aria-busy="true" />}>
          <RouteView id={route.id} params={params} />
        </Suspense>
      </main>
      <Footer version={BUILD_VERSION} />
      <Toast message={toast} />
    </div>
  );
}
