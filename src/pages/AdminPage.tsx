import { PuzzleAdmin } from "../features/puzzles/admin/PuzzleAdmin.tsx";
import { AchievementsAdminPanel } from "../components/admin/AchievementsAdminPanel.tsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import {
  createTournament,
  deleteAnnouncement,
  deleteTournament,
  loadTournamentDetail,
  updateTournament,
  loadAlerts,
  loadSettings,
  loadTournaments,
  saveSetting,
  setTournamentState,
  SETTING_KEYS,
  loadAnnouncements,
  loadAudit,
  loadClientErrors,
  clearClientErrors,
  loadCapabilities,
  loadContentOverrides,
  loadHealth,
  loadServiceStatus,
  loadManagedUsers,
  loadModeration,
  loadOwnerStats,
  decideCheatFlag,
  loadCheatFlags,
  loadReportedAccounts,
  loadReports,
  muteUser,
  removeAvatar,
  saveAnnouncement,
  setContentHidden,
  setContentOverride,
  setReportStatus,
  setUserRole,
  setUserStatus,
  unmuteUser,
  warnUser,
  STAFF_ROLES,
  type AdminAlert,
  type Announcement,
  type AnnouncementDraft,
  type AnnouncementLevel,
  type AuditEntry,
  type ClientErrorRow,
  type Capabilities,
  type ContentOverride,
  type FailReason,
  type Health,
  type ManagedUser,
  type ModContent,
  type Moderation,
  type OwnerStats,
  type PlatformSetting,
  type SettingKey,
  type TournamentDetail,
  type TournamentRow,
  type CheatDecision,
  type CheatFlag,
  type Report,
  type ReportedAccount,
  type ReportStatus,
  type StaffRole,
} from "../features/admin/owner.ts";
import type { ServiceCheck, ServiceStatus } from "../features/admin/owner.ts";
import { tournamentDraftProblem } from "../features/admin/tournamentDraft.ts";
import { useAuth } from "../features/auth/useAuth.ts";
import { lessons } from "../content/lessons.ts";
import { puzzles } from "../content/puzzles.ts";
import { catalogs, formatDateTime, formatNumber, locales, translationState } from "../i18n/translate.ts";
import { localeMeta } from "../i18n/locales/registry.ts";
import { useI18n } from "../i18n/index.tsx";
import type { Locale } from "../i18n/translate.ts";

type Tab = "overview" | "services" | "alerts" | "members" | "reports" | "cheating" | "announcements" | "content" | "puzzles" | "tournaments" | "languages" | "settings" | "errors" | "achievements" | "audit";

const REPORT_FILTERS: (ReportStatus | "all")[] = ["open", "reviewing", "resolved", "dismissed", "all"];

function stamp(locale: Locale, value: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return formatDateTime(locale, date);
}

/** An ISO timestamp as the value a datetime-local input takes, in the reader's own time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const EMPTY_TOURNAMENT_DRAFT = { name: "", startsAt: "", maxPlayers: 16, rounds: 5, format: "swiss", timeControl: "10+0", description: "" };

function reasonMessageKey(reason: FailReason) {
  switch (reason) {
    case "forbidden": return "admin.errForbidden" as const;
    case "notFound": return "admin.errNotFound" as const;
    case "invalid": return "admin.errInvalid" as const;
    case "rateLimited": return "admin.errRate" as const;
    case "offline": return "admin.errOffline" as const;
    default: return "admin.errFailed" as const;
  }
}

/** Owner/staff area. Who may read or change anything here is decided by the database, not by this page. */
export function AdminPage() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [message, setMessage] = useState<string | null>(null);

  const [stats, setStats] = useState<OwnerStats | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [services, setServices] = useState<ServiceStatus | null>(null);
  const [moderation, setModeration] = useState<Moderation | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [appointEmail, setAppointEmail] = useState("");
  const [appointRole, setAppointRole] = useState<StaffRole>("moderator");
  const [reports, setReports] = useState<Report[]>([]);
  const [reported, setReported] = useState<ReportedAccount[]>([]);
  const [cheatFlags, setCheatFlags] = useState<CheatFlag[]>([]);
  const [reportFilter, setReportFilter] = useState<ReportStatus | "all">("open");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [draft, setDraft] = useState<AnnouncementDraft>({ title: "", body: "", level: "info", active: true, pinned: false });
  const [overrides, setOverrides] = useState<ContentOverride[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [alerts, setAlerts] = useState<AdminAlert[] | null>(null);
  const [tournaments, setTournaments] = useState<TournamentRow[]>([]);
  const [settings, setSettings] = useState<PlatformSetting[]>([]);
  const [clientErrors, setClientErrors] = useState<ClientErrorRow[]>([]);
  const [settingDraft, setSettingDraft] = useState<{ key: SettingKey; value: string; note: string }>({ key: "maintenance_message", value: "", note: "" });
  const [tournamentDraft, setTournamentDraft] = useState(EMPTY_TOURNAMENT_DRAFT);
  const [tournamentEditId, setTournamentEditId] = useState<string | null>(null);
  const [tournamentDetail, setTournamentDetail] = useState<TournamentDetail | null>(null);
  const [tournamentDetailId, setTournamentDetailId] = useState<string | null>(null);
  const [puzzleLevel, setPuzzleLevel] = useState<number | "all">("all");
  const [puzzleOverrides, setPuzzleOverrides] = useState<ContentOverride[]>([]);
  const [busy, setBusy] = useState(false);

  const serviceDetail = useCallback((check: ServiceCheck) => {
    const detail = check.detail as Record<string, unknown>;
    const n = (key: string) => (typeof detail[key] === "number" ? (detail[key] as number) : 0);
    if (check.key === "database") return t("admin.svcDbDetail", { profiles: n("profiles"), games: n("games"), audit: n("audit_rows") });
    if (check.key === "auth") return t("admin.svcAuthDetail", { accounts: n("accounts"), day: n("signed_in_24h") });
    if (check.key === "storage") return t("admin.svcStorageDetail", { buckets: n("buckets"), objects: n("objects") });
    return t("admin.svcAppDetail", { day: n("errors_24h"), total: n("errors_total") });
  }, [t]);

  const canSee = useMemo(() => {
    const staff = Boolean(caps?.isAdmin);
    const moderate = Boolean(caps?.canModerate);
    const content = Boolean(caps?.canManageContent);
    return {
      overview: staff,
      services: staff,
      alerts: moderate,
      members: staff || moderate,
      reports: moderate,
      cheating: moderate,
      announcements: content,
      content,
      puzzles: content,
      tournaments: Boolean(caps?.canOrganize) || staff,
      languages: content,
      settings: staff,
      errors: staff,
      achievements: staff,
      audit: moderate,
    } as Record<Tab, boolean>;
  }, [caps]);

  const tabs = useMemo(() => (["overview", "services", "alerts", "members", "reports", "cheating", "announcements", "content", "puzzles", "tournaments", "languages", "settings", "errors", "achievements", "audit"] as Tab[]).filter((id) => canSee[id]), [canSee]);

  const say = useCallback((key: string, vars?: Record<string, string | number>) => {
    setMessage(t(key as never, vars));
  }, [t]);

  const sayFailure = useCallback((reason: FailReason) => {
    setMessage(t(reasonMessageKey(reason)));
  }, [t]);

  const refreshOverview = useCallback(async () => {
    const [nextStats, nextHealth] = await Promise.all([loadOwnerStats(), loadHealth()]);
    setStats(nextStats);
    setHealth(nextHealth);
  }, []);

  const refreshMembers = useCallback(async (search: string) => {
    const [nextUsers, nextModeration] = await Promise.all([loadManagedUsers(search), loadModeration()]);
    setModeration(nextModeration);
    // A community moderator may not read the owner's user list, but mod_user_list is theirs;
    // fall back to it so the moderation buttons still have rows to work on.
    if (nextUsers.length > 0 || !nextModeration) {
      setUsers(nextUsers);
      return;
    }
    setUsers(nextModeration.users.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      status: row.status,
      suspendedUntil: row.suspended_until,
      games: row.games,
      createdAt: null,
      lastSignInAt: null,
    })));
  }, []);

  const refreshReports = useCallback(async (status: ReportStatus | "all") => {
    const [nextReports, nextReported] = await Promise.all([loadReports(status), loadReportedAccounts()]);
    setReports(nextReports);
    setReported(nextReported);
  }, []);

  const refreshCheatFlags = useCallback(async () => {
    setCheatFlags(await loadCheatFlags());
  }, []);

  const refreshAnnouncements = useCallback(async () => {
    setAnnouncements(await loadAnnouncements());
  }, []);

  const refreshOverrides = useCallback(async () => {
    const [lessonsNext, puzzlesNext] = await Promise.all([loadContentOverrides("lesson"), loadContentOverrides("puzzle")]);
    setOverrides(lessonsNext);
    setPuzzleOverrides(puzzlesNext);
  }, []);

  const refreshAlerts = useCallback(async () => {
    setAlerts(await loadAlerts());
  }, []);

  const refreshTournaments = useCallback(async () => {
    setTournaments(await loadTournaments());
  }, []);

  const refreshSettings = useCallback(async () => {
    setSettings(await loadSettings());
  }, []);

  const refreshErrors = useCallback(async () => {
    setClientErrors(await loadClientErrors(50));
  }, []);

  const refreshAudit = useCallback(async () => {
    setAudit(await loadAudit(30));
  }, []);

  const refreshServices = useCallback(async () => {
    setServices(await loadServiceStatus());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await loadCapabilities();
      if (cancelled) return;
      setCaps(next);
      const first = (["overview", "members", "reports", "announcements", "content", "audit"] as Tab[]).find((id) =>
        id === "overview" ? next.isAdmin
        : id === "members" ? next.isAdmin
        : id === "reports" || id === "audit" ? next.canModerate
        : next.canManageContent);
      setTab(first ?? "overview");
    })();
    return () => { cancelled = true; };
  }, [auth.status, auth.userId]);

  useEffect(() => {
    if (!caps) return;
    if (tab === "overview" && canSee.overview) void refreshOverview();
    if (tab === "members" && canSee.members) void refreshMembers(userSearch);
    if (tab === "reports" && canSee.reports) void refreshReports(reportFilter);
    if (tab === "cheating" && canSee.cheating) void refreshCheatFlags();
    if (tab === "announcements" && canSee.announcements) void refreshAnnouncements();
    if (tab === "content" && canSee.content) void refreshOverrides();
    if (tab === "alerts" && canSee.alerts) void refreshAlerts();
    if (tab === "tournaments" && canSee.tournaments) void refreshTournaments();
    if (tab === "settings" && canSee.settings) void refreshSettings();
    if (tab === "errors" && canSee.errors) void refreshErrors();
    if (tab === "audit" && canSee.audit) void refreshAudit();
    if (tab === "services" && canSee.services) void refreshServices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, caps, reportFilter, canSee.overview, canSee.alerts, canSee.members, canSee.reports, canSee.announcements, canSee.content, canSee.tournaments, canSee.settings, canSee.errors, canSee.audit, canSee.services, refreshServices, refreshErrors, refreshOverview, refreshReports, refreshCheatFlags, refreshAnnouncements, refreshOverrides, refreshAlerts, refreshTournaments, refreshSettings, refreshAudit]);

  async function togglePuzzle(id: string, hidden: boolean) {
    setBusy(true);
    const result = await setContentOverride("puzzle", id, hidden);
    setBusy(false);
    if (result.ok) say("admin.modOk"); else sayFailure(result.reason);
    await refreshOverrides();
  }

  async function submitTournament(event: React.FormEvent) {
    event.preventDefault();
    const problem = tournamentDraftProblem(tournamentDraft);
    if (problem) {
      say(problem);
      return;
    }
    const name = tournamentDraft.name.trim();
    const startsAt = new Date(tournamentDraft.startsAt).toISOString();
    const payload = {
      name,
      format: tournamentDraft.format,
      timeControl: tournamentDraft.timeControl.trim(),
      maxPlayers: Math.max(2, Math.min(128, Number(tournamentDraft.maxPlayers) || 16)),
      startsAt,
      rounds: Math.max(1, Math.min(30, Number(tournamentDraft.rounds) || 5)),
      description: tournamentDraft.description.trim(),
    };
    setBusy(true);
    const result = tournamentEditId ? await updateTournament(tournamentEditId, payload) : await createTournament(payload);
    setBusy(false);
    if (result.ok) {
      say(tournamentEditId ? "admin.tourSaved" : "admin.tourCreated", { name });
      setTournamentDraft(EMPTY_TOURNAMENT_DRAFT);
      setTournamentEditId(null);
      await refreshTournaments();
    } else {
      sayFailure(result.reason);
    }
  }

  function startTournamentEdit(row: TournamentRow) {
    setTournamentEditId(row.id);
    setTournamentDraft({
      name: row.name,
      startsAt: toLocalInput(row.starts_at),
      maxPlayers: row.max_players,
      rounds: row.rounds_planned,
      format: row.format,
      timeControl: row.time_control,
      description: "",
    });
    setMessage(null);
  }

  async function removeTournament(row: TournamentRow) {
    if (!window.confirm(t("admin.tourDeleteConfirm", { name: row.name }))) return;
    setBusy(true);
    const result = await deleteTournament(row.id);
    setBusy(false);
    if (result.ok) {
      say("admin.tourDeleted", { name: row.name });
      if (tournamentEditId === row.id) {
        setTournamentEditId(null);
        setTournamentDraft(EMPTY_TOURNAMENT_DRAFT);
      }
      await refreshTournaments();
    } else if (result.reason === "invalid") {
      say("admin.tourDeleteUsed");
    } else {
      sayFailure(result.reason);
    }
  }

  async function openTournamentDetail(row: TournamentRow) {
    setTournamentDetailId(row.id);
    setTournamentDetail(null);
    setTournamentDetail(await loadTournamentDetail(row.id));
  }

  async function tournamentAction(row: TournamentRow, action: "start" | "finish" | "cancel") {
    let reason: string | undefined;
    if (action === "cancel") {
      if (!window.confirm(t("admin.tourCancelConfirm", { name: row.name }))) return;
      reason = window.prompt(t("admin.tourCancelReason")) ?? undefined;
    } else if (!window.confirm(t("admin.tourConfirm", { name: row.name }))) {
      return;
    }
    setBusy(true);
    const result = await setTournamentState(row.id, action, reason);
    setBusy(false);
    if (result.ok) say("admin.modOk"); else sayFailure(result.reason);
    await refreshTournaments();
  }

  function settingValue(key: SettingKey): unknown {
    return settings.find((row) => row.key === key)?.value ?? null;
  }

  /** Maintenance is off unless it is explicitly on; every other switch is on unless explicitly off. */
  function switchOn(key: SettingKey): boolean {
    const value = settingValue(key);
    return key === "maintenance_mode" ? value === true : value !== false;
  }

  async function toggleSwitch(key: SettingKey) {
    setBusy(true);
    const result = await saveSetting(key, !switchOn(key));
    setBusy(false);
    if (result.ok) say("admin.settingSaved"); else sayFailure(result.reason);
    await refreshSettings();
  }

  async function submitSetting(event: React.FormEvent) {
    event.preventDefault();
    const value = settingDraft.key === "maintenance_message" ? settingDraft.value.trim() : settingDraft.value.trim() === "true";
    setBusy(true);
    const result = await saveSetting(settingDraft.key, value, settingDraft.note.trim() || undefined);
    setBusy(false);
    if (result.ok) say("admin.settingSaved"); else sayFailure(result.reason);
    await refreshSettings();
  }

  async function openReportedAccount(account: ReportedAccount) {
    const email = account.email ?? "";
    setUserSearch(email);
    setTab("members");
    setBusy(true);
    const next = await loadManagedUsers(email);
    setBusy(false);
    setUsers(next);
  }

  async function changeRole(user: ManagedUser, role: StaffRole) {
    setBusy(true);
    const result = await setUserRole(user.email, role);
    setBusy(false);
    if (result.ok) {
      say("admin.roleSaved", { email: user.email, role: t(("admin.role." + result.value.role) as never) });
      await refreshMembers(userSearch);
    } else {
      sayFailure(result.reason);
    }
  }

  async function toggleSuspension(user: ManagedUser) {
    const suspended = user.status === "suspended";
    let reason: string | undefined;
    let untilAt: string | null = null;
    if (!suspended) {
      if (!window.confirm(t("admin.modConfirmBan"))) return;
      reason = window.prompt(t("admin.modReason")) ?? undefined;
      const days = window.prompt(t("admin.banDays"), "0");
      if (days === null) return;
      const count = Number(days);
      if (Number.isFinite(count) && count > 0) untilAt = new Date(Date.now() + Math.min(count, 3650) * 86400000).toISOString();
    }
    setBusy(true);
    const result = await setUserStatus(user.email, suspended ? "active" : "suspended", reason, untilAt);
    setBusy(false);
    if (result.ok) say("admin.modOk"); else sayFailure(result.reason);
    await refreshMembers(userSearch);
  }

  async function mute(user: ManagedUser) {
    const raw = window.prompt(t("admin.mutePrompt"), "60");
    if (raw === null) return;
    const minutes = Number(raw);
    if (!Number.isFinite(minutes) || minutes < 5 || minutes > 43200) {
      say("admin.muteInvalid");
      return;
    }
    const note = window.prompt(t("admin.muteNote")) ?? undefined;
    setBusy(true);
    const result = await muteUser(user.email, minutes, note);
    setBusy(false);
    if (result.ok) say("admin.muteOk", { email: user.email, minutes }); else sayFailure(result.reason);
    await refreshMembers(userSearch);
  }

  async function unmute(user: ManagedUser) {
    if (!window.confirm(t("admin.unmuteConfirm", { email: user.email }))) return;
    setBusy(true);
    const result = await unmuteUser(user.email);
    setBusy(false);
    if (result.ok) say("admin.unmuteOk", { email: user.email }); else sayFailure(result.reason);
    await refreshMembers(userSearch);
  }

  function mutedUntil(email: string): string | null {
    const until = moderation?.muted[email.toLowerCase()];
    if (!until) return null;
    return new Date(until).getTime() > Date.now() ? until : null;
  }

  async function clearAvatar(user: ManagedUser) {
    if (!window.confirm(t("admin.avatarConfirm", { email: user.email }))) return;
    const reason = window.prompt(t("admin.avatarReason")) ?? undefined;
    setBusy(true);
    const result = await removeAvatar(user.id, reason);
    setBusy(false);
    if (result.ok) say("admin.avatarOk", { email: user.email, count: result.value.files.length }); else sayFailure(result.reason);
    await refreshMembers(userSearch);
  }

  async function warn(user: ManagedUser) {
    const message = window.prompt(t("admin.warnPrompt"));
    if (!message || !message.trim()) return;
    setBusy(true);
    const result = await warnUser(user.email, message.trim());
    setBusy(false);
    if (result.ok) say("admin.warnOk", { email: user.email }); else sayFailure(result.reason);
  }

  async function appoint(event: React.FormEvent) {
    event.preventDefault();
    const email = appointEmail.trim();
    if (!email) return;
    setBusy(true);
    const result = await setUserRole(email, appointRole);
    setBusy(false);
    if (result.ok) {
      say("admin.roleSaved", { email, role: t(("admin.role." + result.value.role) as never) });
      setAppointEmail("");
      await refreshMembers(userSearch);
    } else {
      sayFailure(result.reason);
    }
  }

  async function toggleContent(item: ModContent) {
    if (!item.hidden && !window.confirm(t("admin.modConfirmHide"))) return;
    setBusy(true);
    const result = await setContentHidden(item.kind, item.id, !item.hidden);
    setBusy(false);
    if (result.ok) say("admin.modOk"); else sayFailure(result.reason);
    await refreshMembers(userSearch);
  }

  async function moveReport(report: Report, status: ReportStatus) {
    let note: string | undefined;
    if (status === "resolved" || status === "dismissed") {
      note = window.prompt(t("admin.reportNotePrompt")) ?? undefined;
      if (!note) return;
    }
    setBusy(true);
    const result = await setReportStatus(report.id, status, note);
    setBusy(false);
    if (result.ok) say("admin.reportSaved"); else sayFailure(result.reason);
    await refreshReports(reportFilter);
  }

  async function decideFlag(flag: CheatFlag, decision: CheatDecision) {
    if (decision === "banned" && !window.confirm(t("admin.cheatConfirmBan"))) return;
    setBusy(true);
    const result = await decideCheatFlag(flag.player_id, flag.signal, decision);
    setBusy(false);
    if (result.ok) say("admin.cheatSaved"); else sayFailure(result.reason);
    await refreshCheatFlags();
  }

  async function submitAnnouncement(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await saveAnnouncement(draft);
    setBusy(false);
    if (result.ok) {
      say(draft.id ? "admin.annSaved" : "admin.annCreated");
      setDraft({ title: "", body: "", level: "info", active: true, pinned: false });
      await refreshAnnouncements();
    } else {
      sayFailure(result.reason);
    }
  }

  async function removeAnnouncement(item: Announcement) {
    if (!window.confirm(t("admin.annConfirmDelete"))) return;
    setBusy(true);
    const result = await deleteAnnouncement(item.id);
    setBusy(false);
    if (result.ok) say("admin.annDeleted"); else sayFailure(result.reason);
    await refreshAnnouncements();
  }

  async function toggleLesson(key: string, hidden: boolean) {
    setBusy(true);
    const result = await setContentOverride("lesson", key, hidden);
    setBusy(false);
    if (result.ok) say(hidden ? "admin.lessonHidden" : "admin.lessonShown"); else sayFailure(result.reason);
    await refreshOverrides();
  }

  if (caps && !caps.canModerate && !caps.canManageContent && !caps.isAdmin) {
    return (
      <section className="content-page admin-page">
        <PageHeading eyebrow={t("admin.eyebrow")} title={t("admin.title")} intro={t("admin.intro")} />
        <p className="account-note">{t("admin.notStaff")}</p>
      </section>
    );
  }

  if (!caps) {
    return (
      <section className="content-page admin-page">
        <PageHeading eyebrow={t("admin.eyebrow")} title={t("admin.title")} intro={t("admin.intro")} />
        <p className="account-note">{t("admin.loading")}</p>
      </section>
    );
  }

  const overrideFor = (key: string) => overrides.find((row) => row.key === key);

  return (
    <section className="content-page admin-page">
      <PageHeading eyebrow={t("admin.eyebrow")} title={t("admin.title")} intro={t("admin.intro")} />
      <p className="owner-badge">{caps.roles.map((role) => t(("admin.role." + role) as never)).join(" · ") || t("admin.role.user")}</p>

      <nav className="admin-tabs" aria-label={t("admin.sections")}>
        {tabs.map((id) => (
          <button key={id} type="button" className={tab === id ? "admin-tab is-active" : "admin-tab"} aria-current={tab === id ? "page" : undefined} onClick={() => { setMessage(null); setTab(id); }}>
            {t(("admin.tab." + id) as never)}
          </button>
        ))}
      </nav>

      {message && <p className="account-notice" role="status">{message}</p>}

      {tab === "services" && canSee.services && (
        <>
          <p className="account-note">{t("admin.svcNote")}</p>
          <div className="svc-actions">
            <button type="button" className="secondary-button" disabled={busy} onClick={() => void refreshServices()}>{t("admin.svcCheck")}</button>
            {services && (
              <span className="account-note">
                {t("admin.svcGenerated")}: <b dir="ltr">{stamp(locale, services.generatedAt)}</b>
                {services.latencyMs !== null ? ` · ${services.latencyMs} ${t("admin.ms")}` : ""}
              </span>
            )}
          </div>
          {services === null ? <p className="account-note">{t("admin.loading")}</p> : (
            <ul className="svc-list">
              {services.checks.map((check) => {
                const hist = services.history[check.key] ?? { last_ok_at: null, last_error_at: null };
                return (
                  <li key={check.key} className={`svc-card svc-${check.status}`}>
                    <div className="svc-head">
                      <b>{t(("admin.svc." + check.key) as never)}</b>
                      <span className={`role-pill svc-pill-${check.status}`}>{t(("admin.svcState." + check.status) as never)}</span>
                    </div>
                    <p className="svc-detail">{serviceDetail(check)}</p>
                    <ul className="svc-times">
                      <li><span>{t("admin.svcLastOk")}</span><b dir="ltr">{hist.last_ok_at ? stamp(locale, hist.last_ok_at) : t("admin.svcNever")}</b></li>
                      <li><span>{t("admin.svcLastErr")}</span><b dir="ltr">{hist.last_error_at ? stamp(locale, hist.last_error_at) : t("admin.svcNone")}</b></li>
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
          {services?.previousRunAt && (
            <p className="account-note">{t("admin.svcPrevious")}: <b dir="ltr">{stamp(locale, services.previousRunAt)}</b></p>
          )}
        </>
      )}

      {tab === "overview" && canSee.overview && (
        <>
          {stats ? (
            <>
              <ul className="owner-stats">
                <li><strong>{stats.profiles}</strong><span>{t("admin.profiles")}</span></li>
                <li><strong>{stats.games}</strong><span>{t("admin.games")}</span></li>
                <li><strong>{stats.reviews}</strong><span>{t("admin.reviews")}</span></li>
                <li><strong>{stats.openReports}</strong><span>{t("admin.openReports")}</span></li>
                <li><strong>{stats.suspended}</strong><span>{t("admin.suspended")}</span></li>
                <li><strong>{stats.newProfiles7d}</strong><span>{t("admin.newWeek")}</span></li>
                <li><strong>{stats.games7d}</strong><span>{t("admin.gamesWeek")}</span></li>
                <li><strong>{stats.announcementsActive}</strong><span>{t("admin.annActive")}</span></li>
              </ul>
              <p className="account-note">{t("admin.realNote")}</p>

              <h2 className="admin-heading">{t("admin.staffTitle")}</h2>
              <ul className="admin-chips">
                {STAFF_ROLES.filter((role) => role !== "user").map((role) => (
                  <li key={role}><span className={`role-pill role-${role}`}>{t(("admin.role." + role) as never)}</span> <b>{stats.staff[role] ?? 0}</b></li>
                ))}
              </ul>

              <h2 className="admin-heading">{t("admin.healthTitle")}</h2>
              {health ? (
                <ul className="admin-health">
                  <li><span>{t("admin.healthDb")}</span><b>{health.latencyMs !== null ? `${health.latencyMs} ${t("admin.ms")}` : "-"}</b></li>
                  <li><span>{t("admin.healthTime")}</span><b dir="ltr">{stamp(locale, health.dbTime)}</b></li>
                  <li><span>{t("admin.healthLast")}</span><b>{stamp(locale, health.lastAuditAt)}</b></li>
                </ul>
              ) : <p className="account-note">{t("admin.healthFail")}</p>}
              <p className="account-note">{t("admin.healthNote")}</p>
            </>
          ) : <p className="account-note">{t("admin.loading")}</p>}
        </>
      )}

      {tab === "alerts" && canSee.alerts && (
        <>
          <p className="account-note">{t("admin.alertsNote")}</p>
          {alerts === null ? <p className="account-note">{t("admin.loading")}</p> : alerts.length === 0 ? (
            <p className="account-note">{t("admin.alertsEmpty")}</p>
          ) : (
            <ul className="admin-alert-list">
              {alerts.map((alert) => (
                <li key={alert.code} className={alert.level === "warn" ? "is-warn" : "is-info"}>
                  <span className={`role-pill ${alert.level === "warn" ? "role-suspended" : "role-moderator"}`}>{alert.level === "warn" ? t("admin.alertWarn") : t("admin.alertInfo")}</span>
                  <b>{t(("admin.alert." + alert.code) as never)}</b>
                  <span className="admin-user-meta">{alert.total > 0 ? `${alert.total} · ` : ""}{alert.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === "tournaments" && canSee.tournaments && (
        <>
          <p className="account-note">{t("admin.tourNote")}</p>
          {tournamentEditId ? (
            <p className="account-note" role="status">
              {t("admin.tourEditing")}{" "}
              <button type="button" className="text-button" onClick={() => { setTournamentEditId(null); setTournamentDraft(EMPTY_TOURNAMENT_DRAFT); }}>
                {t("admin.tourEditCancel")}
              </button>
            </p>
          ) : null}
          <form className="admin-form" onSubmit={(event) => void submitTournament(event)}>
            <label className="admin-field"><span>{t("admin.tourName")}</span>
              <input className="import-input" value={tournamentDraft.name} onChange={(event) => setTournamentDraft({ ...tournamentDraft, name: event.target.value })} required minLength={3} maxLength={80} />
            </label>
            <label className="admin-field"><span>{t("admin.tourStarts")}</span>
              <input className="import-input" type="datetime-local" value={tournamentDraft.startsAt} onChange={(event) => setTournamentDraft({ ...tournamentDraft, startsAt: event.target.value })} required />
            </label>
            <div className="admin-inline-fields">
              <label className="admin-field"><span>{t("admin.tourPlayers")}</span>
                <input className="import-input" type="number" min={2} max={256} value={tournamentDraft.maxPlayers} onChange={(event) => setTournamentDraft({ ...tournamentDraft, maxPlayers: Number(event.target.value) })} />
              </label>
              <label className="admin-field"><span>{t("admin.tourRounds")}</span>
                <input className="import-input" type="number" min={1} max={15} value={tournamentDraft.rounds} onChange={(event) => setTournamentDraft({ ...tournamentDraft, rounds: Number(event.target.value) })} />
              </label>
              <label className="admin-field"><span>{t("admin.tourFormat")}</span>
                <select className="import-input" value={tournamentDraft.format} onChange={(event) => setTournamentDraft({ ...tournamentDraft, format: event.target.value })}>
                  <option value="swiss">swiss</option>
                  <option value="arena">arena</option>
                  <option value="knockout">knockout</option>
                </select>
              </label>
              <label className="admin-field"><span>{t("admin.tourTime")}</span>
                <input className="import-input" value={tournamentDraft.timeControl} onChange={(event) => setTournamentDraft({ ...tournamentDraft, timeControl: event.target.value })} />
              </label>
            </div>
            <label className="admin-field"><span>{t("admin.tourDescription")}</span>
              <textarea className="import-input" rows={2} value={tournamentDraft.description} onChange={(event) => setTournamentDraft({ ...tournamentDraft, description: event.target.value })} />
            </label>
            <button type="submit" className="primary-button" disabled={busy}>
              {tournamentEditId ? t("admin.tourSave") : t("admin.tourCreate")}
            </button>
          </form>
          {tournaments.length === 0 ? <p className="account-note">{t("admin.tourEmpty")}</p> : (
            <ul className="admin-mod-list">
              {tournaments.map((row) => (
                <li key={row.id}>
                  <span className={`role-pill tour-${row.status}`}>{t(("admin.tourStatus." + row.status) as never)}</span>
                  <span className="admin-user-email">{row.name}</span>
                  <span className="admin-user-meta">{stamp(locale, row.starts_at)} · {row.players}/{row.max_players}</span>
                  <span className="admin-user-actions">
                    {row.can_manage && row.status === "published" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void tournamentAction(row, "start")}>{t("admin.tourStart")}</button>
                    )}
                    {row.can_manage && row.status === "running" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void tournamentAction(row, "finish")}>{t("admin.tourFinish")}</button>
                    )}
                    {row.can_manage && (row.status === "published" || row.status === "running") && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void tournamentAction(row, "cancel")}>{t("admin.tourCancel")}</button>
                    )}
                    {row.can_manage && row.status === "published" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => startTournamentEdit(row)}>{t("admin.tourEdit")}</button>
                    )}
                    {row.can_manage && row.players === 0 && row.status !== "running" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void removeTournament(row)}>{t("admin.tourDelete")}</button>
                    )}
                    <button type="button" className="secondary-button" disabled={busy} onClick={() => void openTournamentDetail(row)}>{t("admin.tourDetail")}</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {tournamentDetailId ? (
            <section className="admin-tour-detail" aria-live="polite">
              <div className="admin-inline-fields">
                <h2 className="admin-heading">{t("admin.tourDetailTitle")}</h2>
                <button type="button" className="text-button" onClick={() => { setTournamentDetailId(null); setTournamentDetail(null); }}>
                  {t("admin.tourDetailClose")}
                </button>
              </div>
              {tournamentDetail === null ? (
                <p className="account-note">{t("admin.loading")}</p>
              ) : (
                <>
                  <p className="account-note">
                    {tournamentDetail.tournament.name} · {t(("admin.tourStatus." + tournamentDetail.tournament.status) as never)} · {tournamentDetail.rounds.length} {t("admin.tourRoundsShort")}
                  </p>
                  {tournamentDetail.rounds.length === 0 ? (
                    <p className="account-note">{t("admin.tourNoRounds")}</p>
                  ) : (
                    <ol className="admin-tour-rounds">
                      {tournamentDetail.rounds.map((round) => (
                        <li key={round.id}>
                          <b>{t("admin.tourRoundNo", { no: round.round_no })}</b>
                          {round.pairings.length === 0 ? (
                            <p className="account-note">{t("admin.tourNoBoards")}</p>
                          ) : (
                            <ul className="admin-tour-boards">
                              {round.pairings.map((pairing) => (
                                <li key={pairing.id}>
                                  <span className="admin-user-meta">{t("admin.tourBoardNo", { no: pairing.board_no ?? 0 })}</span>
                                  <span className="admin-user-email">
                                    <bdi dir="ltr">{pairing.white_name ?? t("admin.tourBye")}</bdi>
                                    {" — "}
                                    <bdi dir="ltr">{pairing.black_name ?? t("admin.tourBye")}</bdi>
                                  </span>
                                  <span className="admin-user-meta" dir="ltr">{pairing.result ?? pairing.result_status ?? "-"}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                  <h3 className="admin-heading">{t("admin.tourStandings")}</h3>
                  {tournamentDetail.standings.length === 0 ? (
                    <p className="account-note">{t("admin.tourNoStandings")}</p>
                  ) : (
                    <ul className="admin-mod-list">
                      {tournamentDetail.standings.map((row) => (
                        <li key={row.user_id}>
                          <span className="role-pill">{row.rank}</span>
                          <span className="admin-user-email">{row.display_name}</span>
                          <span className="admin-user-meta">
                            {t("admin.tourPoints", { points: String(row.points) })} · {row.wins}/{row.draws}/{row.losses} · {t("admin.tourPlayed", { played: row.played })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>
          ) : null}
        </>
      )}

      {tab === "languages" && canSee.languages && (
        <>
          <p className="account-note">{t("admin.langNote")}</p>
          <ul className="admin-mod-list">
            {locales.map((code) => {
              const meta = localeMeta(code);
              const catalog = catalogs[code];
              const base = catalogs["ar-EG"];
              const baseKeys = base ? (Object.keys(base) as string[]) : [];
              const keys = catalog ? (Object.keys(catalog) as string[]) : [];
              const missing = catalog ? baseKeys.filter((key) => !(key in catalog)) : baseKeys;
              const state = translationState(code);
              return (
                <li key={code}>
                  <span className="role-pill role-content" dir="ltr">{code}</span>
                  <b dir={meta.dir}>{meta.label}</b>
                  <span className={`role-pill ${state === "ready" ? "role-moderator" : state === "machine" ? "kind-chat_message" : "role-suspended"}`}>
                    {t(("admin.langState." + state) as never)}
                  </span>
                  <span className="admin-user-meta">
                    {catalog ? `${keys.length} ${t("admin.langKeys")} · ${missing.length} ${t("admin.langMissing")}` : t("admin.langNoCatalog")}
                  </span>
                </li>
              );
            })}
          </ul>
          <h2 className="admin-heading">{t("admin.langGaps")}</h2>
          {locales.map((code) => {
            const catalog = catalogs[code];
            if (!catalog) return null;
            const base = catalogs["ar-EG"];
            const baseKeys = base ? (Object.keys(base) as string[]) : [];
            const missing = baseKeys.filter((key) => !(key in catalog));
            const meta = localeMeta(code);
            if (missing.length === 0) return <p key={code} className="account-note">{meta.label}: {t("admin.langComplete")}</p>;
            return (
              <details key={code} className="admin-lang-gaps">
                <summary>{meta.label} · {missing.length}</summary>
                <ul>
                  {missing.map((key) => <li key={key} dir="ltr">{key}</li>)}
                </ul>
              </details>
            );
          })}
        </>
      )}

      {tab === "settings" && canSee.settings && (
        <>
          <p className="account-note">{t("admin.settingsNote")}</p>
          <ul className="admin-switch-list">
            {SETTING_KEYS.filter((key) => key !== "maintenance_message").map((key) => (
              <li key={key}>
                <b>{t(("admin.setting." + key) as never)}</b>
                <button
                  type="button"
                  className={`admin-switch ${switchOn(key) ? "is-on" : ""}`}
                  disabled={busy}
                  aria-pressed={switchOn(key)}
                  onClick={() => void toggleSwitch(key)}
                >
                  {switchOn(key) ? t("admin.setOn") : t("admin.setOff")}
                </button>
              </li>
            ))}
          </ul>
          <form className="admin-form" onSubmit={(event) => void submitSetting(event)}>
            <label className="admin-field"><span>{t("admin.settingPick")}</span>
              <select className="import-input" value={settingDraft.key} onChange={(event) => setSettingDraft({ ...settingDraft, key: event.target.value as SettingKey })}>
                <option value="maintenance_message">{t("admin.setting.maintenance_message")}</option>
                <option value="maintenance_mode">{t("admin.setting.maintenance_mode")}</option>
              </select>
            </label>
            <label className="admin-field"><span>{t("admin.settingValue")}</span>
              <input className="import-input" value={settingDraft.value} onChange={(event) => setSettingDraft({ ...settingDraft, value: event.target.value })} />
            </label>
            <label className="admin-field"><span>{t("admin.settingNote")}</span>
              <input className="import-input" value={settingDraft.note} onChange={(event) => setSettingDraft({ ...settingDraft, note: event.target.value })} />
            </label>
            <button type="submit" className="primary-button" disabled={busy}>{t("admin.settingSave")}</button>
          </form>
          <p className="account-note">{t("admin.settingsSavedList")}</p>
          <ul className="admin-mod-list">
            {settings.map((row) => (
              <li key={row.key}>
                <span className="admin-user-email" dir="ltr">{row.key}</span>
                <span className="mod-label" dir="ltr">{JSON.stringify(row.value)}</span>
                <span className="admin-user-meta">{row.updated_at ? stamp(locale, row.updated_at) : "-"} · {row.updated_by_email ?? "-"}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "members" && canSee.members && (
        <>
          {caps.isOwner && (
            <form className="admin-appoint" onSubmit={(event) => void appoint(event)}>
              <b>{t("admin.appointTitle")}</b>
              <p className="account-note">{t("admin.appointNote")}</p>
              <div className="admin-inline">
                <input className="import-input" type="email" dir="ltr" value={appointEmail} onChange={(event) => setAppointEmail(event.target.value)} placeholder={t("admin.roleEmail")} aria-label={t("admin.roleEmail")} required />
                <select className="import-input" value={appointRole} onChange={(event) => setAppointRole(event.target.value as StaffRole)} aria-label={t("admin.rolePick")}>
                  {STAFF_ROLES.filter((role) => role !== "user").map((role) => <option key={role} value={role}>{t(("admin.role." + role) as never)}</option>)}
                </select>
                <button type="submit" className="primary-button" disabled={busy}>{t("admin.appoint")}</button>
              </div>
            </form>
          )}
          <form className="admin-search" onSubmit={(event) => { event.preventDefault(); void refreshMembers(userSearch); }}>
            <input className="import-input" type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder={t("admin.searchPlaceholder")} aria-label={t("admin.searchPlaceholder")} />
            <button type="submit" className="secondary-button">{t("admin.search")}</button>
          </form>
          {caps.isOwner ? (
            <p className="account-note">{t("admin.rolesNote")}</p>
          ) : (
            <p className="account-note">{t("admin.rolesOwnerOnly")}</p>
          )}
          <ul className="admin-user-list">
            {users.map((user) => (
              <li key={user.id} className={user.status === "suspended" ? "is-suspended" : undefined}>
                <span className="admin-user-email" dir="ltr">{user.email}</span>
                <span className={`role-pill role-${user.role}`}>{t(("admin.role." + user.role) as never)}</span>
                {user.status === "suspended" && <span className="role-pill role-suspended">{t("admin.modSuspendedTag")}</span>}
                {mutedUntil(user.email) && <span className="role-pill role-muted">{t("admin.mutedTag", { until: stamp(locale, mutedUntil(user.email) as string) })}</span>}
                <span className="admin-user-meta">{user.games} {t("admin.gamesShort")}</span>
                {user.lastSignInAt && <span className="admin-user-meta">{t("admin.lastSeen")}: {stamp(locale, user.lastSignInAt)}</span>}
                <span className="admin-user-actions">
                  {caps.isOwner && (
                    <select
                      className="import-input admin-role-select"
                      value={user.role}
                      disabled={busy}
                      aria-label={t("admin.rolePick")}
                      onChange={(event) => void changeRole(user, event.target.value as StaffRole)}
                    >
                      {STAFF_ROLES.map((role) => <option key={role} value={role}>{t(("admin.role." + role) as never)}</option>)}
                    </select>
                  )}
                  {caps.canModerate && (
                    <>
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void toggleSuspension(user)}>
                        {user.status === "suspended" ? t("admin.modUnban") : t("admin.modBan")}
                      </button>
                      {mutedUntil(user.email) ? (
                        <button type="button" className="secondary-button" disabled={busy} onClick={() => void unmute(user)}>{t("admin.unmute")}</button>
                      ) : (
                        <button type="button" className="secondary-button" disabled={busy} onClick={() => void mute(user)}>{t("admin.mute")}</button>
                      )}
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void warn(user)}>{t("admin.warn")}</button>
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void clearAvatar(user)}>{t("admin.avatarClear")}</button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {users.length === 0 && <p className="account-note">{t("admin.usersEmpty")}</p>}

          {moderation && (
            <>
              <h2 className="admin-heading">{t("admin.modTitle")}</h2>
              <p className="account-note">{t("admin.modNote")}</p>
              <p className="account-note">{t("admin.modKinds")}</p>
              {moderation.content.length === 0 ? <p className="account-note">{t("admin.modEmpty")}</p> : (
                <ul className="admin-mod-list">
                  {moderation.content.map((item) => (
                    <li key={item.kind + item.id} className={item.hidden ? "mod-hidden" : ""}>
                      <span className={`role-pill kind-${item.kind}`}>{t(("admin.kind." + item.kind) as never)}</span>
                      <span className="admin-user-email" dir="ltr">{item.owner_email ?? "-"}</span>
                      <span className="mod-label">{item.label}</span>
                      {item.hidden && <span className="role-pill role-moderator">{t("admin.modHiddenTag")}</span>}
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void toggleContent(item)}>
                        {item.hidden ? t("admin.modRestore") : t("admin.modHide")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <h2 className="admin-heading">{t("admin.warnTitle")}</h2>
              <p className="account-note">{t("admin.warnNote")}</p>
              {moderation.warnings.length === 0 ? <p className="account-note">{t("admin.warnEmpty")}</p> : (
                <ul className="admin-mod-list">
                  {moderation.warnings.map((entry) => (
                    <li key={entry.id}>
                      <span className="admin-user-email" dir="ltr">{entry.target_email ?? "-"}</span>
                      <span className="mod-label">{entry.message}</span>
                      <span className="admin-user-meta">{entry.actor_email ?? "-"} · {stamp(locale, entry.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}

      {tab === "reports" && canSee.reports && (
        <>
          <h2 className="admin-heading">{t("admin.reportedTitle")}</h2>
          <p className="account-note">{t("admin.reportedNote")}</p>
          {reported.length === 0 ? <p className="account-note">{t("admin.reportedEmpty")}</p> : (
            <ul className="admin-mod-list">
              {reported.map((account) => (
                <li key={account.user_id}>
                  <span className="admin-user-email" dir="ltr">{account.email ?? account.user_id}</span>
                  <span className="role-pill role-suspended">{account.open_count} {t("admin.reportedOpen")}</span>
                  <span className="admin-user-meta">{account.total} {t("admin.reportedTotal")} · {account.reasons ?? "-"} · {stamp(locale, account.last_at)}</span>
                  <button type="button" className="secondary-button" disabled={busy || !account.email} onClick={() => void openReportedAccount(account)}>{t("admin.reportedOpenRow")}</button>
                </li>
              ))}
            </ul>
          )}
          <h2 className="admin-heading">{t("admin.reportsTitle")}</h2>
          <div className="admin-chips">
            {REPORT_FILTERS.map((status) => (
              <button key={status} type="button" className={reportFilter === status ? "admin-chip is-active" : "admin-chip"} onClick={() => setReportFilter(status)}>
                {t(("admin.reportStatus." + status) as never)}
              </button>
            ))}
          </div>
          {reports.length === 0 ? <p className="account-note">{t("admin.reportsEmpty")}</p> : (
            <ul className="admin-report-list">
              {reports.map((report) => (
                <li key={report.id} className={report.status === "open" ? "is-open" : undefined}>
                  <div className="report-head">
                    <span className={`role-pill report-reason reason-${report.reason}`}>{t(("admin.reason." + report.reason) as never)}</span>
                    <span className="role-pill">{t(("admin.reportStatus." + report.status) as never)}</span>
                    <span className="admin-user-meta">{stamp(locale, report.created_at)}</span>
                  </div>
                  <p className="report-details">{report.details}</p>
                  <p className="report-meta">
                    <span>{t("admin.reportFrom")}: <span dir="ltr">{report.reporter_email ?? "-"}</span></span>
                    {report.target_label && <span>{t("admin.reportTarget")}: <span dir="ltr">{report.target_label}</span></span>}
                  </p>
                  {report.resolution_note && <p className="report-meta">{t("admin.reportNote")}: {report.resolution_note}</p>}
                  <div className="admin-user-actions">
                    {report.status === "open" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void moveReport(report, "reviewing")}>{t("admin.reportTake")}</button>
                    )}
                    {report.status !== "resolved" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void moveReport(report, "resolved")}>{t("admin.reportResolve")}</button>
                    )}
                    {report.status !== "dismissed" && (
                      <button type="button" className="secondary-button" disabled={busy} onClick={() => void moveReport(report, "dismissed")}>{t("admin.reportDismiss")}</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === "cheating" && canSee.cheating && (
        <>
          <h2 className="admin-heading">{t("admin.cheatTitle")}</h2>
          <p className="account-note">{t("admin.cheatIntro")}</p>
          {cheatFlags.length === 0 ? <p className="account-note">{t("admin.cheatEmpty")}</p> : (
            <ul className="admin-report-list">
              {cheatFlags.map((flag) => (
                <li key={flag.player_id + "-" + flag.signal} className={flag.decision ? undefined : "is-open"}>
                  <div className="report-head">
                    <span className="role-pill">{t(("admin.cheatSignal." + flag.signal) as never)}</span>
                    <span className="admin-user-email" dir="ltr">{flag.display_name}</span>
                    {flag.decision && <span className="role-pill">{t(("admin.cheatDecision." + flag.decision) as never)}</span>}
                    {flag.decided_at && <span className="admin-user-meta">{stamp(locale, flag.decided_at)}</span>}
                  </div>
                  <p className="report-details">
                    {flag.signal === "uniform_timing" && t("admin.cheatUniform", { moves: formatNumber(locale, flag.moves ?? 0), mean: formatNumber(locale, flag.mean_ms ?? 0), spread: formatNumber(locale, flag.spread_ms ?? 0) })}
                    {flag.signal === "results_vs_rating" && t("admin.cheatResults", { score: formatNumber(locale, flag.score ?? 0), games: formatNumber(locale, flag.games ?? 0), gap: formatNumber(locale, flag.opponent_gap ?? 0), expected: formatNumber(locale, flag.expected ?? 0) })}
                    {flag.signal === "closed_loop_pairings" && t("admin.cheatLoop", { games: formatNumber(locale, flag.top_opponent_games ?? 0), total: formatNumber(locale, flag.games ?? 0), name: flag.top_opponent_name ?? "-" })}
                  </p>
                  <div className="admin-user-actions">
                    {(["no_action", "warned", "banned"] as CheatDecision[]).map((decision) => (
                      <button
                        key={decision}
                        type="button"
                        className="secondary-button"
                        disabled={busy || flag.decision === decision}
                        onClick={() => void decideFlag(flag, decision)}
                      >
                        {t(("admin.cheatDecision." + decision) as never)}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === "announcements" && canSee.announcements && (
        <>
          <form className="admin-form" onSubmit={(event) => void submitAnnouncement(event)}>
            <label className="admin-field">
              <span>{t("admin.annTitle")}</span>
              <input className="import-input" value={draft.title} maxLength={120} required onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </label>
            <label className="admin-field">
              <span>{t("admin.annBody")}</span>
              <textarea className="import-input" value={draft.body} maxLength={600} rows={3} required onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
            </label>
            <div className="admin-inline">
              <label className="admin-field">
                <span>{t("admin.annLevel")}</span>
                <select className="import-input" value={draft.level} onChange={(event) => setDraft({ ...draft, level: event.target.value as AnnouncementLevel })}>
                  {(["info", "warning", "success"] as AnnouncementLevel[]).map((level) => <option key={level} value={level}>{t(("admin.level." + level) as never)}</option>)}
                </select>
              </label>
              <label className="admin-check">
                <input type="checkbox" checked={draft.pinned} onChange={(event) => setDraft({ ...draft, pinned: event.target.checked })} />
                <span>{t("admin.annPinned")}</span>
              </label>
              <label className="admin-check">
                <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
                <span>{t("admin.annLive")}</span>
              </label>
            </div>
            <div className="admin-user-actions">
              <button type="submit" className="primary-button" disabled={busy}>{draft.id ? t("admin.annSave") : t("admin.annPublish")}</button>
              {draft.id && <button type="button" className="secondary-button" onClick={() => setDraft({ title: "", body: "", level: "info", active: true, pinned: false })}>{t("common.cancel")}</button>}
            </div>
          </form>

          {announcements.length === 0 ? <p className="account-note">{t("admin.annEmpty")}</p> : (
            <ul className="admin-ann-list">
              {announcements.map((item) => (
                <li key={item.id} className={item.active ? "" : "is-off"}>
                  <div className="report-head">
                    <b>{item.title}</b>
                    <span className={`role-pill level-${item.level}`}>{t(("admin.level." + item.level) as never)}</span>
                    {item.pinned && <span className="role-pill">{t("admin.annPinnedTag")}</span>}
                    {!item.active && <span className="role-pill role-suspended">{t("admin.annOffTag")}</span>}
                  </div>
                  <p className="report-details">{item.body}</p>
                  <p className="report-meta">{stamp(locale, item.created_at)} · <span dir="ltr">{item.author_email ?? "-"}</span></p>
                  <div className="admin-user-actions">
                    <button type="button" className="secondary-button" onClick={() => setDraft({ id: item.id, title: item.title, body: item.body, level: item.level, active: item.active, pinned: item.pinned })}>{t("admin.annEdit")}</button>
                    {caps.isAdmin && <button type="button" className="secondary-button" disabled={busy} onClick={() => void removeAnnouncement(item)}>{t("admin.annDelete")}</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === "content" && canSee.content && (
        <>
          <p className="account-note">{t("admin.contentNote")}</p>
          <ul className="admin-content-list">
            {lessons.map((lesson) => {
              const override = overrideFor(lesson.id);
              const hidden = Boolean(override?.hidden);
              return (
                <li key={lesson.id} className={hidden ? "is-off" : ""}>
                  <span className="admin-user-email">{lesson.title[locale]}</span>
                  <span className="admin-user-meta">{lesson.level}</span>
                  {hidden && <span className="role-pill role-suspended">{t("admin.contentHiddenTag")}</span>}
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => void toggleLesson(lesson.id, !hidden)}>
                    {hidden ? t("admin.contentPublish") : t("admin.contentUnpublish")}
                  </button>
                </li>
              );
            })}
          </ul>
          <h2 className="admin-heading">{t("admin.puzzlesTitle")}</h2>
          <p className="account-note">{t("admin.contentPuzzlesNote")}</p>
          <div className="admin-filters">
            {(["all", 1, 2, 3, 4, 5] as (number | "all")[]).map((level) => (
              <button key={String(level)} type="button" className={puzzleLevel === level ? "chosen" : ""} onClick={() => setPuzzleLevel(level)}>
                {level === "all" ? t("admin.puzzleAll") : `${t("admin.puzzleLevel")} ${level}`}
              </button>
            ))}
          </div>
          <ul className="admin-content-list">
            {puzzles.filter((puzzle) => puzzleLevel === "all" || puzzle.level === puzzleLevel).map((puzzle) => {
              const hidden = Boolean(puzzleOverrides.find((row) => row.key === puzzle.id)?.hidden);
              return (
                <li key={puzzle.id} className={hidden ? "is-off" : ""}>
                  <span className="admin-user-email" dir="ltr">{puzzle.id}</span>
                  <span className="admin-user-meta">{puzzle.goal[locale]} · {puzzle.rating}</span>
                  {hidden && <span className="role-pill role-suspended">{t("admin.contentHiddenTag")}</span>}
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => void togglePuzzle(puzzle.id, !hidden)}>
                    {hidden ? t("admin.contentPublish") : t("admin.contentUnpublish")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {tab === "errors" && canSee.errors && (
        <>
          <p className="account-note">{t("admin.errorsNote")}</p>
          {clientErrors.length === 0 ? <p className="account-note">{t("admin.errorsEmpty")}</p> : (
            <>
              <ul className="admin-audit admin-errors">
                {clientErrors.map((row) => (
                  <li key={row.id}>
                    <b dir="ltr">{row.message}</b>
                    <span dir="ltr">{row.route}</span>
                    <span>{t("admin.errorsSeen", { n: row.seen_count })}</span>
                    {row.build && <span dir="ltr">{row.build}</span>}
                    <time dateTime={row.last_seen}>{stamp(locale, row.last_seen)}</time>
                    {row.user_agent && <small dir="ltr">{row.user_agent}</small>}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => void (async () => {
                  if (!window.confirm(t("admin.errorsClearConfirm"))) return;
                  setBusy(true);
                  const done = await clearClientErrors();
                  setBusy(false);
                  if (done.ok) { setMessage(t("admin.errorsCleared")); await refreshErrors(); } else sayFailure(done.reason);
                })()}
              >
                {t("admin.errorsClear")}
              </button>
            </>
          )}
        </>
      )}

      {tab === "puzzles" && canSee.puzzles && <PuzzleAdmin />}

      {tab === "achievements" && canSee.achievements && <AchievementsAdminPanel />}

      {tab === "audit" && canSee.audit && (
        <>
          {audit.length === 0 ? <p className="account-note">{t("admin.auditEmpty")}</p> : (
            <ul className="admin-audit">
              {audit.map((entry) => (
                <li key={entry.id}>
                  <b>{entry.action}</b>
                  <span dir="ltr">{entry.target_email ?? ""}</span>
                  {entry.actor_email && <span>{t("admin.by")}: <span dir="ltr">{entry.actor_email}</span></span>}
                  <time dateTime={entry.created_at}>{stamp(locale, entry.created_at)}</time>
                </li>
              ))}
            </ul>
          )}
          {audit.length >= 30 && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => void (async () => setAudit([...audit, ...(await loadAudit(30, audit[audit.length - 1]?.id ?? null))]))()}
            >
              {t("admin.loadMore")}
            </button>
          )}
        </>
      )}
    </section>
  );
}
