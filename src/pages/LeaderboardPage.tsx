import { PageHeading } from "../components/PageHeading.tsx";
import { LeaderboardPanel } from "../components/social/LeaderboardPanel.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";

/** The standings on their own address (5.7), so a link can point at them. */
export function LeaderboardPage() {
  const { t } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn" && Boolean(auth.userId);
  return (
    <section className="content-page">
      <PageHeading eyebrow={t("social.eyebrow")} title={t("social.boardTitle")} intro={t("social.boardIntro")} />
      <LeaderboardPanel signedIn={signedIn} userId={auth.userId} />
    </section>
  );
}
