import { AccountPanel } from "../components/AccountPanel.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { RoleBadge } from "../components/RoleBadge.tsx";

/** The one place to sign in or create an account, reachable from the header. */
export function AccountPage() {
  const { t } = useI18n();
  const auth = useAuth();
  return (
    <section className="content-page account-page">
      <PageHeading
        eyebrow={t("account.pageEyebrow")}
        title={auth.status === "signedIn" ? t("account.pageTitleIn") : t("account.pageTitle")}
        intro={auth.status === "signedIn" ? t("account.pageIntroIn") : t("account.pageIntro")}
      />
      <AccountPanel />
      {auth.status === "signedIn" && (
        <p className="account-note"><Link to="/profile">{t("account.goToProfile")}</Link></p>
      )}
      <RoleBadge />
      <ul className="check-list account-benefits">
        <li>{t("account.benefit1")}</li>
        <li>{t("account.benefit2")}</li>
        <li>{t("account.benefit3")}</li>
      </ul>
    </section>
  );
}
