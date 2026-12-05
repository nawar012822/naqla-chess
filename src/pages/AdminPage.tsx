import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { loadAuditLog, loadManagedUsers, loadOwnerStats, setUserRole, type AuditEntry, type ManagedUser, type OwnerStats, type StaffRole } from "../features/admin/owner.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";

const ROLES: StaffRole[] = ["user", "coach", "moderator", "admin", "owner"];

/** Owner/staff area. Who may read or change anything here is decided by the database. */
export function AdminPage() {
  const { t } = useI18n();
  const auth = useAuth();
  const [state, setState] = useState<"loading" | "owner" | "notOwner">("loading");
  const [stats, setStats] = useState<OwnerStats | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("coach");
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [nextStats, nextUsers, nextAudit] = await Promise.all([loadOwnerStats(), loadManagedUsers(), loadAuditLog()]);
    setStats(nextStats);
    setUsers(nextUsers);
    setAudit(nextAudit);
    setState(nextStats ? "owner" : "notOwner");
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, auth.status]);

  async function submitRole(event: React.FormEvent) {
    event.preventDefault();
    const result = await setUserRole(email.trim(), role);
    if (result.ok) {
      setMessage(t("admin.roleSaved").replace("{role}", result.role).replace("{email}", email.trim()));
      setEmail("");
      await refresh();
    } else if (result.reason === "noAccount") {
      setMessage(t("admin.roleNoAccount"));
    } else if (result.reason === "forbidden") {
      setMessage(t("admin.roleForbidden"));
    } else {
      setMessage(t("admin.roleFailed"));
    }
  }

  return (
    <section className="content-page admin-page">
      <PageHeading eyebrow={t("admin.eyebrow")} title={t("admin.title")} intro={t("admin.intro")} />
      {state === "loading" && <p className="account-note">{t("admin.loading")}</p>}
      {state === "notOwner" && <p className="account-note">{t("admin.notOwner")}</p>}
      {state === "owner" && stats && (
        <>
          <p className="owner-badge">{t("admin.ownerBadge")}</p>
          <ul className="owner-stats">
            <li><strong>{stats.profiles}</strong><span>{t("admin.profiles")}</span></li>
            <li><strong>{stats.games}</strong><span>{t("admin.games")}</span></li>
            <li><strong>{stats.reviews}</strong><span>{t("admin.reviews")}</span></li>
            <li><strong>{stats.admins}</strong><span>{t("admin.admins")}</span></li>
          </ul>
          <p className="account-note">{t("admin.realNote")}</p>

          <h2 className="admin-heading">{t("admin.rolesTitle")}</h2>
          <p className="account-note">{t("admin.rolesNote")}</p>
          <form className="admin-role-form" onSubmit={(event) => void submitRole(event)}>
            <input className="import-input" type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("admin.roleEmail")} aria-label={t("admin.roleEmail")} required />
            <select className="import-input" value={role} onChange={(event) => setRole(event.target.value as StaffRole)} aria-label={t("admin.rolePick")}>
              {ROLES.map((option) => <option key={option} value={option}>{t(("admin.role." + option) as never)}</option>)}
            </select>
            <button type="submit" className="primary-button">{t("admin.roleSave")}</button>
          </form>
          {message && <p className="account-notice" role="status">{message}</p>}

          <h2 className="admin-heading">{t("admin.usersTitle")}</h2>
          <ul className="admin-user-list">
            {users.map((user) => (
              <li key={user.id}>
                <span className="admin-user-email" dir="ltr">{user.email}</span>
                <span className={`role-pill role-${user.role}`}>{t(("admin.role." + user.role) as never)}</span>
                <span className="admin-user-meta">{user.games} {t("admin.gamesShort")}</span>
              </li>
            ))}
          </ul>

          <h2 className="admin-heading">{t("admin.auditTitle")}</h2>
          {audit.length === 0 ? <p className="account-note">{t("admin.auditEmpty")}</p> : (
            <ul className="admin-audit">
              {audit.map((entry) => (
                <li key={entry.id}>
                  <b>{entry.action}</b> <span dir="ltr">{entry.target_email ?? ""}</span>{" "}
                  <span>{String((entry.detail as { role?: string })?.role ?? "")}</span>{" "}
                  <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
