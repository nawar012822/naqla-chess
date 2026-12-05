import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { loadAuditLog, loadManagedUsers, loadModeration, loadOwnerStats, setContentHidden, setUserRole, setUserStatus, type AuditEntry, type ManagedUser, type ModContent, type ModUser, type OwnerStats, type StaffRole } from "../features/admin/owner.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";

const ROLES: StaffRole[] = ["user", "coach", "moderator", "admin", "owner"];

/** Owner/staff area. Who may read or change anything here is decided by the database. */
export function AdminPage() {
  const { t } = useI18n();
  const auth = useAuth();
  const [state, setState] = useState<"loading" | "staff" | "moderator" | "blocked">("loading");
  const [moderation, setModeration] = useState<{ content: ModContent[]; users: ModUser[] } | null>(null);
  const [stats, setStats] = useState<OwnerStats | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("coach");
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [nextStats, nextModeration, nextUsers, nextAudit] = await Promise.all([loadOwnerStats(), loadModeration(), loadManagedUsers(), loadAuditLog()]);
    setStats(nextStats);
    setModeration(nextModeration);
    setUsers(nextUsers);
    setAudit(nextAudit);
    setState(nextStats ? "staff" : nextModeration ? "moderator" : "blocked");
  }, []);

  async function toggleContent(item: ModContent) {
    if (!item.hidden && !window.confirm(t("admin.modConfirmHide"))) return;
    const ok = await setContentHidden(item.kind, item.id, !item.hidden);
    setMessage(ok ? t("admin.modOk") : t("admin.modFail"));
    await refresh();
  }

  async function toggleUser(user: ModUser) {
    const suspended = user.status === "suspended";
    let reason: string | null = null;
    if (!suspended) {
      if (!window.confirm(t("admin.modConfirmBan"))) return;
      reason = window.prompt(t("admin.modReason")) ?? null;
    }
    const ok = await setUserStatus(user.email, suspended ? "active" : "suspended", reason ?? undefined);
    setMessage(ok ? t("admin.modOk") : t("admin.modFail"));
    await refresh();
  }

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
      {state === "blocked" && <p className="account-note">{t("admin.notOwner")}</p>}
      {state === "staff" && stats && (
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
      {moderation && (
        <>
          <h2 className="admin-heading">{t("admin.modTitle")}</h2>
          <p className="account-note">{t("admin.modNote")}</p>
          {moderation.content.length === 0 ? <p className="account-note">{t("admin.modEmpty")}</p> : (
            <ul className="admin-mod-list">
              {moderation.content.map((item) => (
                <li key={item.kind + item.id} className={item.hidden ? "mod-hidden" : ""}>
                  <span className="admin-user-email" dir="ltr">{item.owner_email ?? "-"}</span>
                  <span className="mod-label">{item.label}</span>
                  {item.hidden && <span className="role-pill role-moderator">{t("admin.modHiddenTag")}</span>}
                  <button type="button" className="secondary-button" onClick={() => void toggleContent(item)}>
                    {item.hidden ? t("admin.modRestore") : t("admin.modHide")}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <h3 className="admin-heading">{t("admin.modMembers")}</h3>
          <ul className="admin-mod-list">
            {moderation.users.map((user) => (
              <li key={user.id} className={user.status === "suspended" ? "mod-hidden" : ""}>
                <span className="admin-user-email" dir="ltr">{user.email}</span>
                <span className={`role-pill role-${user.role}`}>{t(("admin.role." + user.role) as never)}</span>
                {user.status === "suspended" && <span className="role-pill role-suspended">{t("admin.modSuspendedTag")}</span>}
                <button type="button" className="secondary-button" onClick={() => void toggleUser(user)}>
                  {user.status === "suspended" ? t("admin.modUnban") : t("admin.modBan")}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
