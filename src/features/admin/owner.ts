import { supabaseClient } from "../../lib/supabase.ts";

/**
 * The admin area talks to the database through security-definer functions only.
 * Nothing here decides a permission: `my_capabilities()`, `admin_stats()`, `reports_list()`
 * and the rest refuse the caller in the database, and the error codes below are that
 * refusal arriving in the browser.
 */
export type StaffRole = "owner" | "admin" | "moderator" | "content" | "tournament" | "coach" | "user";

export const STAFF_ROLES: StaffRole[] = ["user", "coach", "moderator", "content", "tournament", "admin", "owner"];

export type FailReason = "forbidden" | "invalid" | "notFound" | "rateLimited" | "failed" | "offline";
export type Result<T = null> = { ok: true; value: T } | { ok: false; reason: FailReason };

export type Capabilities = {
  roles: StaffRole[];
  isOwner: boolean;
  isAdmin: boolean;
  canModerate: boolean;
  canManageContent: boolean;
  canOrganize: boolean;
};

const EMPTY_CAPABILITIES: Capabilities = {
  roles: [],
  isOwner: false,
  isAdmin: false,
  canModerate: false,
  canManageContent: false,
  canOrganize: false,
};

function reasonFor(error: { code?: string; message?: string } | null): FailReason {
  const code = String(error?.code ?? "");
  const message = String(error?.message ?? "");
  if (code === "42501" || /forbidden|only the owner|staff only|sign in required/i.test(message)) return "forbidden";
  if (code === "P0002" || /not found|no account/i.test(message)) return "notFound";
  if (code === "22023" || /must be|too long|unknown/i.test(message)) return "invalid";
  if (code === "54000" || /too many/i.test(message)) return "rateLimited";
  return "failed";
}

type RpcResult<T> = { data: T | null; error: { code?: string; message?: string } | null };

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  try {
    const client = await supabaseClient();
    if (!client) return { data: null, error: { message: "offline" } };
    const { data, error } = await client.rpc(name, args);
    return { data: (data as T) ?? null, error: error ?? null };
  } catch {
    return { data: null, error: { message: "offline" } };
  }
}

/** Roles exactly as `my_roles()` reports them; used by the badge in the header and account pages. */
export async function loadMyRoles(): Promise<StaffRole[]> {
  const { data } = await call<StaffRole[]>("my_roles");
  return Array.isArray(data) ? data.filter((role): role is StaffRole => typeof role === "string") : [];
}

type CapabilityRow = { roles?: unknown; is_owner?: unknown; is_admin?: unknown; can_moderate?: unknown; can_manage_content?: unknown; can_organize?: unknown };

export async function loadCapabilities(): Promise<Capabilities> {
  const { data } = await call<CapabilityRow>("my_capabilities");
  if (!data) return EMPTY_CAPABILITIES;
  const roles = Array.isArray(data.roles) ? (data.roles.filter((role) => typeof role === "string") as StaffRole[]) : [];
  return {
    roles,
    isOwner: data.is_owner === true,
    isAdmin: data.is_admin === true,
    canModerate: data.can_moderate === true,
    canManageContent: data.can_manage_content === true,
    canOrganize: data.can_organize === true,
  };
}

// ---------------------------------------------------------------------------
// overview
// ---------------------------------------------------------------------------
export type OwnerStats = {
  profiles: number;
  games: number;
  reviews: number;
  admins: number;
  openReports: number;
  suspended: number;
  newProfiles7d: number;
  games7d: number;
  announcementsActive: number;
  staff: Record<string, number>;
  lastAuditAt: string | null;
};

const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));

export async function loadOwnerStats(): Promise<OwnerStats | null> {
  const { data } = await call<Record<string, unknown>>("admin_stats");
  if (!data) return null;
  const staff = (data.staff ?? {}) as Record<string, unknown>;
  return {
    profiles: num(data.profiles),
    games: num(data.games),
    reviews: num(data.reviews),
    admins: num(data.admins),
    openReports: num(data.open_reports),
    suspended: num(data.suspended),
    newProfiles7d: num(data.new_profiles_7d),
    games7d: num(data.games_7d),
    announcementsActive: num(data.announcements_active),
    staff: Object.fromEntries(Object.entries(staff).map(([role, count]) => [role, num(count)])),
    lastAuditAt: typeof data.last_audit_at === "string" ? data.last_audit_at : null,
  };
}

export type Health = { dbTime: string | null; profiles: number; games: number; openReports: number; suspended: number; lastAuditAt: string | null; latencyMs: number | null };

/** Database reachability and round-trip time, measured here, not guessed. */
export async function loadHealth(): Promise<Health | null> {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { data } = await call<Record<string, unknown>>("service_health");
  const latencyMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
  if (!data) return null;
  return {
    dbTime: typeof data.db_time === "string" ? data.db_time : null,
    profiles: num(data.profiles),
    games: num(data.games),
    openReports: num(data.open_reports),
    suspended: num(data.suspended),
    lastAuditAt: typeof data.last_audit_at === "string" ? data.last_audit_at : null,
    latencyMs,
  };
}

export type ServiceCheckStatus = "ok" | "warn" | "down" | "unknown";
export type ServiceCheck = { key: "database" | "auth" | "storage" | "app"; status: ServiceCheckStatus; detail: Record<string, unknown> };
export type ServiceHistory = { last_ok_at: string | null; last_error_at: string | null };
export type ServiceStatus = {
  generatedAt: string | null;
  previousRunAt: string | null;
  checks: ServiceCheck[];
  history: Record<string, ServiceHistory>;
  latencyMs: number | null;
};

/** The four services, measured when the owner opens the page. Nothing here is a stored claim. */
export async function loadServiceStatus(): Promise<ServiceStatus | null> {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { data } = await call<Record<string, unknown>>("service_status", { p_record: true });
  const latencyMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
  if (!data) return null;
  const checks = Array.isArray(data.checks)
    ? (data.checks as ServiceCheck[]).filter((row) => row && typeof row.key === "string")
    : [];
  return {
    generatedAt: typeof data.generated_at === "string" ? data.generated_at : null,
    previousRunAt: typeof data.previous_run_at === "string" ? data.previous_run_at : null,
    checks,
    history: (data.history ?? {}) as Record<string, ServiceHistory>,
    latencyMs,
  };
}

// ---------------------------------------------------------------------------
// members and roles
// ---------------------------------------------------------------------------
export type ManagedUser = {
  id: string;
  email: string;
  role: StaffRole;
  status: string;
  games: number;
  createdAt: string | null;
  lastSignInAt: string | null;
  suspendedUntil: string | null;
};

type ManagedUserRow = { id: string; email: string; role: StaffRole; status: string; games: unknown; created_at?: string | null; last_sign_in_at?: string | null; suspended_until?: string | null };

export async function loadManagedUsers(search = ""): Promise<ManagedUser[]> {
  const { data } = await call<ManagedUserRow[]>("owner_user_list", { p_search: search.trim() || null, p_limit: 100 });
  if (!Array.isArray(data)) return [];
  return data.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status,
    games: num(row.games),
    createdAt: row.created_at ?? null,
    lastSignInAt: row.last_sign_in_at ?? null,
    suspendedUntil: row.suspended_until ?? null,
  }));
}

export async function setUserRole(email: string, role: StaffRole): Promise<Result<{ role: string }>> {
  const { data, error } = await call<{ role?: string }>("set_user_role", { target_email: email, new_role: role });
  if (error) return { ok: false, reason: reasonFor(error) };
  return { ok: true, value: { role: String(data?.role ?? role) } };
}

// ---------------------------------------------------------------------------
// moderation (games and reviews, account status)
// ---------------------------------------------------------------------------
export type ModKind = "game" | "review" | "post" | "comment" | "chat_message";

export type ModContent = { kind: ModKind; id: string; owner_email: string | null; label: string; created_at: string; hidden: boolean; reason: string | null };
export type ModUser = { id: string; email: string; role: StaffRole; status: string; suspended_until: string | null; games: number };
export type ModWarning = { id: string; target_email: string | null; message: string; actor_email: string | null; created_at: string };

export type Moderation = {
  content: ModContent[];
  users: ModUser[];
  /** email (lowercase) -> ISO time the chat mute ends */
  muted: Record<string, string>;
  warnings: ModWarning[];
};

export async function loadModeration(): Promise<Moderation | null> {
  const [content, users, muted, warnings] = await Promise.all([
    call<ModContent[]>("mod_content_list", { max_rows: 30 }),
    call<ModUser[]>("mod_user_list", { max_rows: 30 }),
    call<{ email: string; muted_until: string }[]>("admin_muted_users", { p_limit: 50 }),
    call<ModWarning[]>("mod_warnings_list", { max_rows: 20 }),
  ]);
  if (content.error || users.error) return null;
  const rows = (content.data ?? [])
    .map((row) => ({ ...row, hidden: Boolean(row.hidden) }))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const mutedMap: Record<string, string> = {};
  for (const row of muted.data ?? []) {
    if (row?.email && row.muted_until) mutedMap[String(row.email).toLowerCase()] = row.muted_until;
  }
  return {
    content: rows,
    users: (users.data ?? []).map((row) => ({ ...row, games: num(row.games) })),
    muted: mutedMap,
    warnings: warnings.data ?? [],
  };
}

/** Every kind (game, review, post, comment, chat_message) goes through mod_set_content_hidden; hide=false restores. */
export async function setContentHidden(kind: string, id: string, hide: boolean, note?: string): Promise<Result> {
  const { error } = await call("mod_set_content_hidden", { target_kind: kind, target_id: id, hide, note: note ?? null });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

/** Chat mute: the player keeps reading but cannot send chat messages until the mute ends. */
export async function muteUser(email: string, minutes: number, note?: string): Promise<Result<{ until?: string | null }>> {
  const { data, error } = await call<string | null>("mod_mute_user", {
    p_email: email,
    p_minutes: Math.round(minutes),
    p_note: note ?? null,
  });
  if (error) return { ok: false, reason: reasonFor(error) };
  return { ok: true, value: { until: typeof data === "string" ? data : null } };
}

export async function unmuteUser(email: string): Promise<Result> {
  const { error } = await call("mod_unmute_user", { p_email: email });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

/** A written warning the player sees in their own notifications, kept for the moderation record. */
/** Takes a member's picture down: the database clears the column and audits it, the files are deleted here. */
export async function removeAvatar(userId: string, reason?: string): Promise<Result<{ files: string[] }>> {
  const { data, error } = await call<{ ok?: boolean; files?: string[]; error?: string }>("admin_remove_avatar", {
    p_user: userId,
    p_reason: reason ?? null,
  });
  if (error) return { ok: false, reason: reasonFor(error) };
  const files = Array.isArray(data?.files) ? data.files.filter((path): path is string => typeof path === "string") : [];
  if (files.length > 0) {
    const client = await supabaseClient();
    if (!client) return { ok: false, reason: "offline" };
    const { error: storageError } = await client.storage.from("avatars").remove(files);
    if (storageError) return { ok: false, reason: "failed" };
  }
  return { ok: true, value: { files } };
}

export async function warnUser(email: string, message: string): Promise<Result> {
  const { error } = await call("mod_warn_user", { p_email: email, p_message: message });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

export async function setUserStatus(email: string, status: "active" | "suspended", reason?: string, untilAt?: string | null): Promise<Result> {
  const { error } = await call("mod_set_user_status", { target_email: email, new_status: status, reason: reason ?? null, until_at: untilAt ?? null });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

// ---------------------------------------------------------------------------
// reports
// ---------------------------------------------------------------------------
export type ReportedAccount = { user_id: string; email: string | null; open_count: number; total: number; last_at: string | null; reasons: string | null };

export async function loadReportedAccounts(limit = 20): Promise<ReportedAccount[]> {
  const { data } = await call<ReportedAccount[]>("admin_reported_accounts", { p_limit: limit });
  return Array.isArray(data) ? data.map((row) => ({ ...row, open_count: num(row.open_count), total: num(row.total) })) : [];
}

export type ReportReason = "abuse" | "cheating" | "spam" | "privacy" | "content" | "other";
export type ReportStatus = "open" | "reviewing" | "resolved" | "dismissed";

export type Report = {
  id: number;
  target_kind: string;
  target_id: string | null;
  target_label: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  created_at: string;
  reporter_email: string | null;
  resolution_note: string | null;
  handled_at: string | null;
};

export async function loadReports(status: ReportStatus | "all" = "open"): Promise<Report[]> {
  const { data } = await call<Report[]>("reports_list", { p_status: status, p_limit: 100 });
  return Array.isArray(data) ? data.map((row) => ({ ...row, id: Number(row.id) })) : [];
}

export type CheatSignal = "uniform_timing" | "results_vs_rating" | "closed_loop_pairings";
export type CheatDecision = "no_action" | "warned" | "banned";

export type CheatFlag = {
  player_id: string;
  display_name: string;
  signal: CheatSignal;
  games: number | null;
  moves: number | null;
  mean_ms: number | null;
  spread_ms: number | null;
  score: number | null;
  expected: number | null;
  opponent_gap: number | null;
  top_opponent_games: number | null;
  top_opponent_name: string | null;
  decision: CheatDecision | null;
  decided_at: string | null;
};

/**
 * Signals for a person to look at, not a verdict: nothing here bans anyone, and the numbers behind
 * every flag are carried so an admin can answer "why was I flagged?" out loud. Staff only, and the
 * database decides that, not this file.
 */
export async function loadCheatFlags(): Promise<CheatFlag[]> {
  const { data } = await call<CheatFlag[]>("admin_cheat_flags");
  return Array.isArray(data) ? data : [];
}

export async function decideCheatFlag(
  playerId: string,
  signal: CheatSignal,
  decision: CheatDecision,
  note?: string,
): Promise<Result> {
  const { error } = await call("admin_cheat_flag_decide", {
    p_player: playerId,
    p_signal: signal,
    p_decision: decision,
    p_note: note ?? null,
  });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

export async function setReportStatus(id: number, status: ReportStatus, note?: string): Promise<Result> {
  const { error } = await call("report_set_status", { p_id: id, p_status: status, p_note: note ?? null });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

export type ReportInput = {
  targetKind: "game" | "review" | "profile" | "post" | "comment" | "message" | "general";
  targetId?: string | null;
  targetLabel?: string | null;
  reason: ReportReason;
  details: string;
};

/** Filed by any signed-in player; the server checks the account, the limits and the fields. */
export async function submitReport(input: ReportInput): Promise<Result<{ id: number }>> {
  const { data, error } = await call<number>("submit_report", {
    p_target_kind: input.targetKind,
    p_target_id: input.targetId ?? null,
    p_target_label: input.targetLabel ?? null,
    p_reason: input.reason,
    p_details: input.details,
  });
  if (error) return { ok: false, reason: reasonFor(error) };
  return { ok: true, value: { id: Number(data ?? 0) } };
}

// ---------------------------------------------------------------------------
// announcements
// ---------------------------------------------------------------------------
export type AnnouncementLevel = "info" | "warning" | "success";

export type Announcement = {
  id: string;
  title: string;
  body: string;
  level: AnnouncementLevel;
  active: boolean;
  pinned: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  author_email: string | null;
};

export type PublicAnnouncement = { id: string; title: string; body: string; level: AnnouncementLevel; pinned: boolean; created_at: string };

export async function loadAnnouncements(): Promise<Announcement[]> {
  const { data } = await call<Announcement[]>("announcement_list");
  return Array.isArray(data) ? data : [];
}

export type AnnouncementDraft = {
  id?: string | null;
  title: string;
  body: string;
  level: AnnouncementLevel;
  active: boolean;
  pinned: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
};

export async function saveAnnouncement(draft: AnnouncementDraft): Promise<Result<{ id: string }>> {
  const { data, error } = await call<string>("announcement_save", {
    p_id: draft.id ?? null,
    p_title: draft.title,
    p_body: draft.body,
    p_level: draft.level,
    p_active: draft.active,
    p_pinned: draft.pinned,
    p_starts_at: draft.startsAt ?? null,
    p_ends_at: draft.endsAt ?? null,
  });
  if (error) return { ok: false, reason: reasonFor(error) };
  return { ok: true, value: { id: String(data ?? "") } };
}

export async function deleteAnnouncement(id: string): Promise<Result> {
  const { error } = await call("announcement_delete", { p_id: id });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

/** The live announcements: only active ones inside their window, for staff and visitors alike. */
export async function loadPublicAnnouncements(): Promise<PublicAnnouncement[]> {
  const { data } = await call<PublicAnnouncement[]>("announcements_live");
  return Array.isArray(data) ? data : [];
}

// ---------------------------------------------------------------------------
// lesson and puzzle publishing
// ---------------------------------------------------------------------------
export type ContentOverride = { key: string; hidden: boolean; sort_order: number | null };

export async function loadContentOverrides(kind: "lesson" | "puzzle"): Promise<ContentOverride[]> {
  const { data } = await call<ContentOverride[]>("content_overrides_public", { p_kind: kind });
  return Array.isArray(data) ? data : [];
}

export async function setContentOverride(kind: "lesson" | "puzzle", key: string, hidden: boolean, sortOrder?: number | null, note?: string): Promise<Result> {
  const { error } = await call("content_override_set", { p_kind: kind, p_key: key, p_hidden: hidden, p_sort_order: sortOrder ?? null, p_note: note ?? null });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}


// ---------------------------------------------------------------------------
// tournaments (the tournaments track owns the data; these are its functions)
// ---------------------------------------------------------------------------
export type TournamentRow = {
  id: string;
  name: string;
  format: string;
  time_control: string;
  max_players: number;
  rounds_planned: number;
  registration_opens_at: string;
  starts_at: string;
  status: string;
  cancel_reason: string | null;
  players: number;
  can_manage: boolean;
  created_at: string;
};

export async function loadTournaments(): Promise<TournamentRow[]> {
  const { data } = await call<TournamentRow[]>("tournament_list", { p_scope: "all" });
  return Array.isArray(data) ? data.map((row) => ({ ...row, players: num(row.players), rounds_planned: num(row.rounds_planned) })) : [];
}

export type TournamentDraft = {
  name: string;
  format: string;
  timeControl: string;
  maxPlayers: number;
  startsAt: string;
  rounds: number;
  description: string;
};

export async function createTournament(draft: TournamentDraft): Promise<Result> {
  const { error } = await call("create_tournament", {
    p_name: draft.name,
    p_format: draft.format,
    p_time_control: draft.timeControl,
    p_max_players: draft.maxPlayers,
    p_starts_at: draft.startsAt,
    p_rounds: draft.rounds,
    p_description: draft.description,
    p_registration_opens_at: new Date().toISOString(),
  });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

/** Edits a tournament that has not started. The database refuses a cap below the players already in. */
export async function updateTournament(id: string, draft: TournamentDraft): Promise<Result> {
  const { error } = await call("update_tournament", {
    p_tournament_id: id,
    p_name: draft.name,
    p_format: draft.format,
    p_time_control: draft.timeControl,
    p_max_players: draft.maxPlayers,
    p_starts_at: draft.startsAt,
    p_rounds: draft.rounds,
    p_description: draft.description,
  });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

/** Deletes a tournament nobody joined and no round was drawn for. Anything used must be canceled. */
export async function deleteTournament(id: string): Promise<Result> {
  const { error } = await call("delete_tournament", { p_tournament_id: id });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

export type TournamentPairing = {
  id: string;
  board_no: number | null;
  white_id: string | null;
  black_id: string | null;
  white_name: string | null;
  black_name: string | null;
  result: string | null;
  result_status: string | null;
  game_id: string | null;
  game_status: string | null;
};

export type TournamentRound = { id: string; round_no: number; status: string; pairings: TournamentPairing[] };

export type TournamentStanding = {
  user_id: string;
  display_name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number | string;
  buchholz: number | string;
  rank: number;
  is_champion: boolean;
  is_qualified: boolean;
};

export type TournamentDetail = {
  tournament: TournamentRow & { description?: string | null; visibility?: string | null };
  rounds: TournamentRound[];
  standings: TournamentStanding[];
};

/** Rounds, boards and standings for one tournament: the read-only view the panel shows staff. */
export async function loadTournamentDetail(id: string): Promise<TournamentDetail | null> {
  const { data } = await call<TournamentDetail>("tournament_detail", { p_tournament_id: id });
  if (!data) return null;
  return {
    ...data,
    rounds: Array.isArray(data.rounds) ? data.rounds : [],
    standings: Array.isArray(data.standings) ? data.standings : [],
  };
}

export async function setTournamentState(id: string, action: "start" | "finish" | "cancel", reason?: string): Promise<Result> {
  const name = action === "start" ? "start_tournament" : action === "finish" ? "finish_tournament" : "cancel_tournament";
  const args = action === "cancel" ? { p_tournament_id: id, p_reason: reason ?? null } : { p_tournament_id: id };
  const { error } = await call(name, args);
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

// ---------------------------------------------------------------------------
// platform settings
// ---------------------------------------------------------------------------
export type SettingKey = "maintenance_mode" | "maintenance_message" | "community_enabled" | "puzzles_enabled" | "academy_enabled" | "tournaments_enabled";
export type PlatformSetting = { key: SettingKey; value: unknown; note: string | null; updated_at: string | null; updated_by_email: string | null };

export const SETTING_KEYS: SettingKey[] = [
  "maintenance_mode",
  "maintenance_message",
  "community_enabled",
  "puzzles_enabled",
  "academy_enabled",
  "tournaments_enabled",
];

export async function loadSettings(): Promise<PlatformSetting[]> {
  const { data } = await call<PlatformSetting[]>("admin_settings_list", {});
  return Array.isArray(data) ? data : [];
}

export async function saveSetting(key: SettingKey, value: unknown, note?: string): Promise<Result> {
  const { error } = await call("admin_setting_save", { p_key: key, p_value: value, p_note: note ?? null });
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}

/** The switches every visitor may read. */
export async function loadPublicSettings(): Promise<Record<string, unknown>> {
  const { data } = await call<Record<string, unknown>>("platform_settings_public", {});
  return data && typeof data === "object" ? data : {};
}

// ---------------------------------------------------------------------------
// alerts
// ---------------------------------------------------------------------------
export type AdminAlert = { code: string; level: "warn" | "info" | string; total: number; detail: string };

export async function loadAlerts(): Promise<AdminAlert[]> {
  const { data } = await call<AdminAlert[]>("admin_alerts", {});
  return Array.isArray(data) ? data.map((row) => ({ ...row, total: num(row.total) })) : [];
}

// ---------------------------------------------------------------------------
// audit trail
// ---------------------------------------------------------------------------
export type AuditEntry = { id: number; action: string; target_email: string | null; actor_email: string | null; detail: Record<string, unknown>; created_at: string };

export async function loadAudit(limit = 30, beforeId?: number | null): Promise<AuditEntry[]> {
  const { data } = await call<AuditEntry[]>("audit_list", { p_limit: limit, p_before_id: beforeId ?? null });
  return Array.isArray(data) ? data.map((row) => ({ ...row, id: Number(row.id) })) : [];
}

export type ClientErrorRow = {
  id: number;
  first_seen: string;
  last_seen: string;
  seen_count: number;
  route: string;
  message: string;
  stack: string | null;
  build: string | null;
  user_agent: string | null;
};

/** Browser errors reported by visitors. The function returns an empty list for anyone who is not owner or admin. */
export async function loadClientErrors(maxRows = 50): Promise<ClientErrorRow[]> {
  const { data } = await call<ClientErrorRow[]>("admin_client_errors", { max_rows: maxRows });
  return Array.isArray(data) ? data.map((row) => ({ ...row, id: Number(row.id), seen_count: Number(row.seen_count) })) : [];
}

export async function clearClientErrors(): Promise<Result> {
  const { error } = await call("admin_clear_client_errors", {});
  return error ? { ok: false, reason: reasonFor(error) } : { ok: true, value: null };
}
