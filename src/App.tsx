import { useI18n } from "./i18n/index.tsx";
import { useTheme } from "./lib/theme.tsx";
import { useRouter } from "./lib/router.tsx";
import { usePageMeta } from "./lib/seo.ts";
import { Header } from "./components/Header.tsx";
import { EmailVerifyBanner } from "./components/EmailVerifyBanner.tsx";
import { AnnouncementBanner } from "./components/AnnouncementBanner.tsx";
import { InstallPrompt } from "./components/InstallPrompt.tsx";
import { MaintenanceBanner } from "./components/MaintenanceBanner.tsx";
import { usePublicSettings, isOn } from "./features/settings/public.ts";
import { useAuth } from "./features/auth/useAuth.ts";
import { startDueTournaments } from "./features/tournaments/api.ts";
import { startPresenceHeartbeat } from "./features/social/presence.ts";
import { Footer } from "./components/Footer.tsx";
import { Toast } from "./components/Toast.tsx";
import { useGame } from "./features/game/GameProvider.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { PlayPage } from "./pages/PlayPage.tsx";
import { OnlineGamePage } from "./pages/OnlineGamePage.tsx";
import { OnlineLobbyPage } from "./pages/OnlineLobbyPage.tsx";
import { OnlineInvitePage } from "./pages/OnlineInvitePage.tsx";
import { CoachPage } from "./pages/CoachPage.tsx";
import { AnalysisPage } from "./pages/AnalysisPage.tsx";
import { AcademyPage } from "./pages/AcademyPage.tsx";
import { PuzzlesPage } from "./pages/PuzzlesPage.tsx";
import { TournamentsPage } from "./pages/TournamentsPage.tsx";
import { CommunityPage } from "./pages/CommunityPage.tsx";
import { FriendsPage } from "./pages/FriendsPage.tsx";
import { LeaderboardPage } from "./pages/LeaderboardPage.tsx";
import { MessagesPage } from "./pages/MessagesPage.tsx";
import { PlayerPage } from "./pages/PlayerPage.tsx";
import { PublicProfilePage } from "./pages/PublicProfilePage.tsx";
import { ProfilePage } from "./pages/ProfilePage.tsx";
import { AccountPage } from "./pages/AccountPage.tsx";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage.tsx";
import { ResetPasswordPage } from "./pages/ResetPasswordPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { NotificationsPage } from "./pages/NotificationsPage.tsx";
import { AdminPage } from "./pages/AdminPage.tsx";
import { LegalPage } from "./pages/LegalPage.tsx";
import { AboutPage } from "./pages/AboutPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";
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
    case "about": return <AboutPage />;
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
      <InstallPrompt />
      <main className="page-wrap" id="main-content" tabIndex={-1}>
        <RouteView id={route.id} params={params} />
      </main>
      <Footer version={BUILD_VERSION} />
      <Toast message={toast} />
    </div>
  );
}
