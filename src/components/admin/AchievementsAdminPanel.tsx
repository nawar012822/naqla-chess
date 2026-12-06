import { useCallback, useEffect, useState } from "react";
import { useI18n } from "../../i18n/index.tsx";
import { formatDate } from "../../i18n/translate.ts";
import { countLabel } from "../../i18n/plural.ts";
import { ACHIEVEMENTS } from "../../features/account/profile.ts";
import { achievementTitle } from "../AchievementsPanel.tsx";
import {
  grantAchievement,
  loadAchievementHistory,
  loadHeldAchievements,
  revokeAchievement,
  searchAchievementUsers,
  type AchievementHistoryEntry,
  type AchievementUser,
  type AdminAchievementFailure,
} from "../../features/admin/achievements.ts";
import type { MessageKey } from "../../i18n/translate.ts";

const FAILURE_KEY: Record<AdminAchievementFailure, MessageKey> = {
  "not-admin": "adminAch.errorNotAdmin",
  "unknown-achievement": "adminAch.errorUnknown",
  "missing-user": "adminAch.errorUser",
  offline: "adminAch.errorOffline",
  failed: "adminAch.errorGeneric",
};

/**
 * The achievements section of the admin panel (spec 5.16). An administrator searches for a player,
 * sees the whole catalogue with what that player holds, and corrects one achievement at a time with
 * a reason. The database checks the role, so a signed-in visitor without it gets nothing.
 */
export function AchievementsAdminPanel() {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AchievementUser[]>([]);
  const [selected, setSelected] = useState<AchievementUser | null>(null);
  const [held, setHeld] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<AchievementHistoryEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<AdminAchievementFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async (needle: string) => {
    const result = await searchAchievementUsers(needle);
    if (!result.ok) { setFailure(result.reason); setUsers([]); return; }
    setFailure(null);
    setUsers(result.data);
  }, []);

  const loadHistory = useCallback(async () => {
    const result = await loadAchievementHistory();
    if (result.ok) setHistory(result.data);
  }, []);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadUsers("");
      await loadHistory();
      setLoading(false);
    })();
  }, [loadUsers, loadHistory]);

  async function pick(user: AchievementUser) {
    setSelected(user);
    setNotice(null);
    setFailure(null);
    const result = await loadHeldAchievements(user.id);
    if (!result.ok) { setFailure(result.reason); setHeld(new Set()); return; }
    setHeld(new Set(result.data.map((row) => row.code)));
  }

  async function change(code: string, action: "grant" | "revoke") {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    const result = action === "grant"
      ? await grantAchievement(selected.id, code, reason)
      : await revokeAchievement(selected.id, code, reason);
    setBusy(false);
    if (!result.ok) { setFailure(result.reason); return; }
    const title = achievementTitle(code, t);
    setNotice(
      result.data.changed
        ? t(action === "grant" ? "adminAch.granted" : "adminAch.revoked", { title })
        : t("adminAch.unchanged", { title }),
    );
    await pick(selected);
    await loadUsers(query);
    await loadHistory();
  }

  return (
    <section className="admin-panel" aria-labelledby="admin-ach-title">
      <div className="card-heading">
        <div>
          <span className="card-kicker">{t("kicker.admin")}</span>
          <h2 id="admin-ach-title">{t("adminAch.title")}</h2>
        </div>
        {selected && <span className="level-pill">{held.size}/{ACHIEVEMENTS.length}</span>}
      </div>
      <p className="panel-intro">{t("adminAch.intro")}</p>

      <form
        className="admin-role-form"
        onSubmit={(event) => { event.preventDefault(); void loadUsers(query); }}
      >
        <input
          id="admin-ach-search"
          className="import-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("adminAch.searchPlaceholder")}
          aria-label={t("adminAch.search")}
        />
        <button type="submit" className="secondary-button" disabled={loading}>{t("adminAch.search")}</button>
      </form>

      {failure && <p className="error-message" role="alert">{t(FAILURE_KEY[failure])}</p>}
      {notice && <p className="social-ok" role="status">{notice}</p>}

      {loading ? (
        <p className="field-hint" role="status">{t("adminAch.loading")}</p>
      ) : users.length === 0 ? (
        <p className="panel-empty">{t("adminAch.empty")}</p>
      ) : (
        <ul className="admin-user-list">
          {users.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                className={selected?.id === user.id ? "admin-ach-user is-active" : "admin-ach-user"}
                onClick={() => void pick(user)}
                aria-pressed={selected?.id === user.id}
              >
                <strong>{user.display_name?.trim() || user.handle}</strong>
                <small><bdi dir="ltr">@{user.handle}</bdi> · {countLabel(locale, Number(user.earned_count), { one: t("adminAch.earnedOne"), two: t("adminAch.earnedTwo"), many: t("adminAch.earnedMany") })}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <>
          <div className="admin-ach-reason">
            <label htmlFor="admin-ach-reason">{t("adminAch.reason")}</label>
            <input
              id="admin-ach-reason"
              className="import-input"
              type="text"
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("adminAch.reasonPlaceholder")}
            />
            <small className="field-hint">{t("adminAch.reasonHint")}</small>
          </div>

          <ul className="admin-user-list admin-ach-grid">
            {ACHIEVEMENTS.map((item) => {
              const has = held.has(item.code);
              return (
                <li key={item.code} className={has ? "admin-ach is-held" : "admin-ach"}>
                  <span className="admin-ach-icon" aria-hidden="true">{item.icon}</span>
                  <span className="admin-ach-name">
                    <strong>{achievementTitle(item.code, t)}</strong>
                    <small>{has ? t("adminAch.earned") : t("adminAch.notEarned")}</small>
                  </span>
                  <button
                    type="button"
                    className={has ? "text-button" : "secondary-button"}
                    disabled={busy}
                    onClick={() => void change(item.code, has ? "revoke" : "grant")}
                  >
                    {has ? t("adminAch.revoke") : t("adminAch.grant")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h3 className="admin-heading">{t("adminAch.history")}</h3>
      {history.length === 0 ? (
        <p className="panel-empty">{t("adminAch.historyEmpty")}</p>
      ) : (
        <ul className="admin-audit">
          {history.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              <strong>{t(entry.action === "achievement_granted" ? "adminAch.logGrant" : "adminAch.logRevoke", {
                title: entry.code ? achievementTitle(entry.code, t) : "?",
                handle: entry.handle || entry.target_email || "?",
              })}</strong>
              <small>
                {formatDate(locale, new Date(entry.at))}
                {entry.actor ? " · " + entry.actor : ""}
                {entry.reason ? " · " + entry.reason : ""}
                {entry.changed ? "" : " · " + t("adminAch.logNoChange")}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
