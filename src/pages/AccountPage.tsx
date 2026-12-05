import { AccountPanel } from "../components/AccountPanel.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { loadMyRoles, type StaffRole } from "../features/admin/owner.ts";
import { useEffect, useState } from "react";

/** The one place to sign in or create an account, reachable from the header. */
export function AccountPage() {
  const { t } = useI18n();
  const auth = useAuth();
  const [roles, setRoles] = useState<StaffRole[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (auth.status !== "signedIn") {
        setRoles([]);
        return;
      }
      const mine = await loadMyRoles();
      if (!cancelled) setRoles(mine);
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.status]);
  return (
    <section className="content-page account-page">
      <PageHeading eyebrow={t("account.pageEyebrow")} title={t("account.pageTitle")} intro={t("account.pageIntro")} />
      <AccountPanel />
      {auth.status === "signedIn" && (
        <p className="account-note"><Link to="/profile">{t("account.goToProfile")}</Link></p>
      )}
      {auth.status === "signedIn" && roles.length > 0 && (
        <p className="account-note owner-line">
          <span className="owner-badge">{t(("admin.role." + roles[0]) as never)}</span>
          {(roles.includes("owner") || roles.includes("admin")) && <Link to="/admin">{t("admin.open")}</Link>}
        </p>
      )}
      <ul className="check-list account-benefits">
        <li>{t("account.benefit1")}</li>
        <li>{t("account.benefit2")}</li>
        <li>{t("account.benefit3")}</li>
      </ul>
    </section>
  );
}
