import { useEffect, useState } from "react";
import { Link } from "../lib/router.tsx";
import { loadMyRoles, type StaffRole } from "../features/admin/owner.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";

/**
 * Shows the signed-in person's role, as the database reports it (`my_roles()`), plus a link
 * to the staff area for the roles that can open it. Rendered on /account and /profile so the
 * badge follows the person instead of living on one page.
 */
export function RoleBadge() {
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

  if (auth.status !== "signedIn" || roles.length === 0) return null;
  return (
    <p className="account-note owner-line">
      <span className="owner-badge">{t(("admin.role." + roles[0]) as never)}</span>
      {(roles.includes("owner") || roles.includes("admin")) && <Link to="/admin">{t("admin.open")}</Link>}
    </p>
  );
}
