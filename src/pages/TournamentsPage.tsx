import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { startsInText } from "../features/tournaments/countdown.ts";
import { startPairingGame } from "../features/tournaments/api.ts";
import { Link, useRouter } from "../lib/router.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { loadMyRoles, type StaffRole } from "../features/admin/owner.ts";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/translate.ts";
import {
  cancelTournament,
  confirmResult,
  createTournament,
  startDueTournaments,
  finishTournament,
  generateRound,
  getTournamentDetail,
  joinTournamentByCode,
  listTournaments,
  pairingAction,
  registerForTournament,
  inviteFriendsToTournament,
  registrationState,
  reportResult,
  resultFor,
  startTournament,
  withdrawFromTournament,
  type TournamentDetail,
  type TournamentErrorCode,
  type TournamentFormat,
  type TournamentRow,
  type TournamentScope,
} from "../features/tournaments/api.ts";

const SCOPES: TournamentScope[] = ["open", "upcoming", "running", "past", "mine"];

const scopeKey: Record<TournamentScope, MessageKey> = {
  open: "tournaments.tabOpen",
  upcoming: "tournaments.tabUpcoming",
  running: "tournaments.tabRunning",
  past: "tournaments.tabPast",
  mine: "tournaments.tabMine",
};

const emptyKey: Record<TournamentScope, MessageKey> = {
  open: "tournaments.emptyOpen",
  upcoming: "tournaments.emptyUpcoming",
  running: "tournaments.emptyRunning",
  past: "tournaments.emptyPast",
  mine: "tournaments.emptyMine",
};

const formatKey: Record<TournamentFormat, MessageKey> = {
  round_robin: "tournaments.format.roundRobin",
  swiss: "tournaments.format.swiss",
  knockout: "tournaments.format.knockout",
  friendly: "tournaments.format.friendly",
};

const errorKey: Record<TournamentErrorCode, MessageKey> = {
  notSignedIn: "tournaments.err.notSignedIn",
  forbidden: "tournaments.err.forbidden",
  suspended: "tournaments.err.suspended",
  full: "tournaments.err.full",
  closed: "tournaments.err.closed",
  notOpen: "tournaments.err.notOpen",
  started: "tournaments.err.started",
  notRegistered: "tournaments.err.notRegistered",
  removed: "tournaments.err.removed",
  invalid: "tournaments.err.invalid",
  failed: "tournaments.err.failed",
};

/**
 * Checked for bidi: ar-EG formats to Arabic-Indic digits with an Arabic month name
 * ("٨ ديسمبر في ٠٨:٣٠ م"), so the time sits correctly after the preposition and needs
 * no isolation. Rendered both in the facts list and in the "registration opens" line.
 */
function formatDateTime(locale: string, iso: string): string {
  return new Intl.DateTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Tournaments: real list, real registration, real rules, all decided by the database. */
export function TournamentsPage() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const [scope, setScope] = useState<TournamentScope>("open");
  const [codeInput, setCodeInput] = useState("");
  const [joinBusy, setJoinBusy] = useState(false);
  const [rows, setRows] = useState<TournamentRow[] | null>(null);
  const [loadCode, setLoadCode] = useState<TournamentErrorCode | null>(null);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, TournamentDetail>>({});
  const [showForm, setShowForm] = useState(false);
  const [reload, setReload] = useState(0);
  const [myRunning, setMyRunning] = useState<TournamentRow[]>([]);

  // Each empty tab offers the one action that fills it: another tab that has cups, or a game that
  // earns a cup. Nothing here invents a tournament.
  const emptyAction: Record<TournamentScope, { label: string; to?: string; onClick?: () => void }> = {
    open: { label: t("empty.tournamentsSeeUpcoming"), onClick: () => setScope("upcoming") },
    upcoming: { label: t("empty.tournamentsSeeOpen"), onClick: () => setScope("open") },
    running: { label: t("empty.tournamentsSeeOpen"), onClick: () => setScope("open") },
    past: { label: t("empty.playGame"), to: "/play/online" },
    mine: { label: t("empty.tournamentsSeeOpen"), onClick: () => setScope("open") },
  };

  const signedIn = auth.status === "signedIn";

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setRoles(signedIn ? await loadMyRoles() : []);
      if (cancelled) setRoles([]);
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  useEffect(() => {
    let cancelled = false;
    setLoadCode(null);
    void (async () => {
      // A tournament starts when its time arrives, not when someone presses a button: opening this
      // page asks the database to start whatever is due before the list is read.
      await startDueTournaments();
      const result = await listTournaments(scope);
      if (cancelled) return;
      if (result.ok) {
        setRows(result.rows);
      } else {
        setRows([]);
        setLoadCode(result.code);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, reload, signedIn]);

  // A running tournament is only listed under جارية, so a player who registered and came back
  // later would not see it at all. This keeps it one tap away from the top of the page.
  useEffect(() => {
    if (!signedIn) { setMyRunning([]); return; }
    let cancelled = false;
    void (async () => {
      const result = await listTournaments("running");
      if (cancelled) return;
      setMyRunning(result.ok ? result.rows.filter((row) => row.my_entry === "registered") : []);
    })();
    return () => { cancelled = true; };
  }, [signedIn, reload]);

  const refresh = useCallback(() => {
    setDetails({});
    setReload((value) => value + 1);
  }, []);

  async function loadDetail(row: TournamentRow) {
    const result = await getTournamentDetail(row.id);
    if (result.ok) setDetails((current) => ({ ...current, [row.id]: result.detail }));
  }

  async function runOrganizer(row: TournamentRow, action: "start" | "round" | "finish") {
    setBusy(row.id);
    setNotice(null);
    const result = action === "start" ? await startTournament(row.id) : action === "round" ? await generateRound(row.id) : await finishTournament(row.id);
    setBusy(null);
    if (result.ok) {
      setNotice(action === "start" ? t("tournaments.startedNotice") : action === "round" ? t("tournaments.roundNotice") : t("tournaments.finishedNotice"));
      // a started tournament belongs to the running tab, a closed one to the past tab: follow it there
      if (action === "start") setScope("running");
      if (action === "finish") setScope("past");
      setReload((value) => value + 1);
      await loadDetail(row);
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function runResult(row: TournamentRow, pairingId: string, result: "1-0" | "0-1" | "1/2-1/2" | null) {
    setBusy(pairingId);
    setNotice(null);
    const outcome = result === null ? await confirmResult(pairingId) : await reportResult(pairingId, result);
    setBusy(null);
    if (outcome.ok) {
      setNotice(result === null ? t("tournaments.resultConfirmedNotice") : t("tournaments.resultSavedNotice"));
      setReload((value) => value + 1);
      await loadDetail(row);
    } else {
      setNotice(t(errorKey[outcome.code]));
    }
  }

  /** Invite the organizer's friends to this tournament; each friend gets one notification. */
  async function onInviteFriends(row: TournamentRow) {
    setBusy(row.id);
    const result = await inviteFriendsToTournament(row.id);
    setBusy(null);
    if (result.ok) {
      setNotice(result.invited > 0
        ? t("tournaments.invitedNotice", { n: result.invited })
        : t("tournaments.inviteNobody"));
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function onRegister(row: TournamentRow) {
    setBusy(row.id);
    setNotice(null);
    const result = await registerForTournament(row.id);
    setBusy(null);
    if (result.ok) {
      setNotice(t("tournaments.registeredNotice", { name: row.name }));
      refresh();
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function onWithdraw(row: TournamentRow) {
    setBusy(row.id);
    setNotice(null);
    const result = await withdrawFromTournament(row.id);
    setBusy(null);
    if (result.ok) {
      setNotice(t("tournaments.withdrawnNotice", { name: row.name }));
      refresh();
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function onCancel(row: TournamentRow) {
    if (!window.confirm(t("tournaments.cancelConfirm", { name: row.name }))) return;
    setBusy(row.id);
    setNotice(null);
    const result = await cancelTournament(row.id);
    setBusy(null);
    if (result.ok) {
      setNotice(t("tournaments.cancelledNotice"));
      refresh();
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function onTogglePeople(row: TournamentRow) {
    if (expanded === row.id) {
      setExpanded(null);
      return;
    }
    setExpanded(row.id);
    if (details[row.id]) return;
    await loadDetail(row);
  }

  const canCreate = roles.includes("owner") || roles.includes("admin");

  async function joinByCode() {
    if (joinBusy) return;
    setJoinBusy(true);
    setNotice(null);
    const result = await joinTournamentByCode(codeInput);
    setJoinBusy(false);
    if (!result.ok) {
      setNotice(t(result.code === "closed" ? "tournaments.codeNotFound" : "tournaments.joinFailed"));
      return;
    }
    setCodeInput("");
    setNotice(t("tournaments.joinedNotice"));
    setScope("open");
    setReload((value) => value + 1);
  }

  return (
    <section className="content-page tournaments-page">
      <PageHeading eyebrow={t("tournaments.eyebrow")} title={t("tournaments.title")} intro={t("tournaments.intro")} />

      {myRunning.length > 0 && scope !== "running" && (
        <div className="tournament-mine" role="status">
          <span>{t("tournaments.yourRunning", { name: myRunning[0].name })}</span>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setScope("running");
              setExpanded(myRunning[0].id);
              void loadDetail(myRunning[0]);
            }}
          >
            {t("tournaments.openRunning")}
          </button>
        </div>
      )}

      <div className="tournament-tabs" role="tablist" aria-label={t("tournaments.title")}>
        {SCOPES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={scope === item}
            className={`tournament-tab${scope === item ? " is-active" : ""}`}
            onClick={() => setScope(item)}
          >
            {t(scopeKey[item])}
          </button>
        ))}
      </div>

      <form
        className="tournament-code-join"
        onSubmit={(event) => {
          event.preventDefault();
          void joinByCode();
        }}
      >
        <input
          className="import-input"
          dir="ltr"
          value={codeInput}
          onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
          placeholder={t("tournaments.codePlaceholder")}
          aria-label={t("tournaments.codeJoin")}
          maxLength={12}
        />
        <button type="submit" className="secondary-button" disabled={joinBusy || codeInput.trim().length < 4}>
          {t("tournaments.codeJoin")}
        </button>
      </form>

      {notice && <p className="account-notice" role="status">{notice}</p>}
      {loadCode && <p className="import-error" role="alert">{t(errorKey[loadCode])}</p>}

      {canCreate && (
        <div className="tournament-organizer">
          {showForm ? (
            <TournamentForm
              onClose={() => setShowForm(false)}
              onCreated={(name, visibility) => {
                setShowForm(false);
                setNotice(t(visibility === "private" ? "tournaments.createdNoticePrivate" : "tournaments.createdNotice", { name }));
                setScope("open");
                refresh();
              }}
            />
          ) : (
            <button type="button" className="primary-button" onClick={() => setShowForm(true)}>
              {t("tournaments.create")}
            </button>
          )}
        </div>
      )}

      {rows === null && <p className="account-note">{t("tournaments.loading")}</p>}

      {rows !== null && rows.length === 0 && !loadCode && (
        <EmptyState title={t(emptyKey[scope])} action={emptyAction[scope]} />
      )}

      <ul className="tournament-list">
        {(rows ?? []).map((row) => {
          const state = registrationState(row, signedIn);
          const isOpen = expanded === row.id;
          return (
            <li key={row.id} className={`tournament-card status-${row.status}`}>
              <div className="tournament-card-head">
                <h2>{row.name}</h2>
                <span className={`tournament-pill pill-${row.status}`}>{t(("tournaments.status." + row.status) as MessageKey)}</span>
              </div>
              {row.description && <p className="tournament-desc">{row.description}</p>}
              <dl className="tournament-facts">
                <div><dt>{t("tournaments.factFormat")}</dt><dd>{t(formatKey[row.format])}</dd></div>
                <div><dt>{t("tournaments.factTime")}</dt><dd dir="ltr">{row.time_control}</dd></div>
                <div><dt>{t("tournaments.factPlayers")}</dt><dd>{t("tournaments.playersCount", { n: row.players, max: row.max_players })}</dd></div>
                <div><dt>{t("tournaments.factStarts")}</dt><dd>{formatDateTime(locale, row.starts_at)}</dd></div>
              </dl>

              {row.status === "published" && startsInText(locale, row.starts_at) && (
                <p className="tournament-when">{t("tournaments.startsIn", { when: startsInText(locale, row.starts_at) as string })}</p>
              )}

              {row.visibility === "private" && row.invite_code && (
                <div className="tournament-code-inline">
                  <p>{t("tournaments.codeLine", { code: row.invite_code })}</p>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(row.invite_code as string)
                        .then(() => setCopiedId(row.id))
                        .catch(() => setCopiedId(null));
                    }}
                  >
                    {copiedId === row.id ? t("tournaments.codeCopied") : t("tournaments.codeCopy")}
                  </button>
                </div>
              )}

              {row.status === "published" && new Date(row.registration_opens_at).getTime() > Date.now() && (
                <p className="tournament-when">{t("tournaments.registrationOpensAt", { date: formatDateTime(locale, row.registration_opens_at) })}</p>
              )}

              {row.status === "published" && new Date(row.starts_at).getTime() <= Date.now() && row.players < 2 && (
                <p className="tournament-when" role="status">{t("tournaments.needsTwoPlayers")}</p>
              )}

              <div className="tournament-actions">
                {state === "registered" && (
                  <>
                    <span className="tournament-pill pill-you">{t("tournaments.youAreIn")}</span>
                    <button type="button" className="secondary-button" disabled={busy === row.id} onClick={() => void onWithdraw(row)}>
                      {t("tournaments.withdraw")}
                    </button>
                  </>
                )}
                {state === "open" && (
                  <button type="button" className="primary-button" disabled={busy === row.id} onClick={() => void onRegister(row)}>
                    {t("tournaments.register")}
                  </button>
                )}
                {state === "signIn" && (
                  <Link className="primary-button" to="/account">{t("tournaments.signInToRegister")}</Link>
                )}
                {state === "full" && <span className="tournament-note">{t("tournaments.full")}</span>}
                {state === "notOpen" && <span className="tournament-note">{t("tournaments.notOpenYet")}</span>}
                {state === "closed" && <span className="tournament-note">{t("tournaments.closed")}</span>}
                {state === "removed" && <span className="tournament-note">{t(errorKey.removed)}</span>}

                <button type="button" className="secondary-button" onClick={() => void onTogglePeople(row)} aria-expanded={isOpen}>
                  {t("tournaments.participants")} ({row.players})
                </button>

                {row.can_manage && (row.status === "published" || row.status === "running") && (
                  <button type="button" className="secondary-button" disabled={busy === row.id} onClick={() => void onInviteFriends(row)}>
                    {t("tournaments.inviteFriends")}
                  </button>
                )}

                {row.can_manage && (row.status === "published" || row.status === "running") && (
                  <button type="button" className="secondary-button danger" disabled={busy === row.id} onClick={() => void onCancel(row)}>
                    {t("tournaments.cancel")}
                  </button>
                )}
              </div>

              {isOpen && details[row.id] && (
                <TournamentDetailPanel
                  detail={details[row.id]}
                  row={row}
                  userId={auth.userId}
                  busy={busy}
                  onResult={(pairingId, result) => void runResult(row, pairingId, result)}
                  onOrganizer={(action) => void runOrganizer(row, action)}
                />
              )}

              {row.cancel_reason && <p className="tournament-when">{t("tournaments.cancelReason", { reason: row.cancel_reason })}</p>}
            </li>
          );
        })}
      </ul>

      <section className="tournament-rules">
        <h2>{t("tournaments.rulesTitle")}</h2>
        <ul className="check-list">
          <li>{t("tournaments.ruleRegistration")}</li>
          <li>{t("tournaments.ruleWithdraw")}</li>
          <li>{t("tournaments.rulePoints")}</li>
          <li>{t("tournaments.ruleOrder")}</li>
          <li>{t("tournaments.rulePrize")}</li>
        </ul>
      </section>
    </section>
  );
}

function localInputToIso(value: string): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function isoToLocalInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function TournamentForm({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string, visibility: "public" | "private") => void }) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("swiss");
  const [timeControl, setTimeControl] = useState("10+0");
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [rounds, setRounds] = useState("");
  const [startsAt, setStartsAt] = useState(() => isoToLocalInput(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<TournamentErrorCode | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const iso = localInputToIso(startsAt);
    if (!iso) {
      setCode("invalid");
      return;
    }
    setBusy(true);
    setCode(null);
    const result = await createTournament({
      name,
      format,
      timeControl,
      maxPlayers,
      startsAt: iso,
      rounds: rounds ? Number(rounds) : undefined,
      description,
      visibility,
    });
    setBusy(false);
    if (result.ok) {
      // A private tournament hands the creator a code: show it before the form closes,
      // otherwise the code never reaches the screen.
      if (result.inviteCode) setInviteCode(result.inviteCode);
      else onCreated(name.trim(), visibility);
    } else setCode(result.code);
  }

  if (inviteCode) {
    return (
      <div className="tournament-form">
        <h2>{t("tournaments.createTitle")}</h2>
        <div className="tournament-code" role="status">
          <p>{t("tournaments.codeHint")}</p>
          <div className="tournament-code-row">
            <b dir="ltr">{inviteCode}</b>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                void navigator.clipboard?.writeText(inviteCode).then(() => setCopied(true)).catch(() => setCopied(false));
              }}
            >
              {copied ? t("tournaments.codeCopied") : t("tournaments.codeCopy")}
            </button>
            <button type="button" className="primary-button" onClick={() => onCreated(name.trim(), visibility)}>
              {t("common.close")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form className="tournament-form" onSubmit={(event) => void submit(event)}>
      <h2>{t("tournaments.createTitle")}</h2>
      <label>{t("tournaments.fieldName")}
        <input className="import-input" value={name} onChange={(event) => setName(event.target.value)} required minLength={3} maxLength={80} />
      </label>
      <div className="tournament-form-row">
        <label>{t("tournaments.fieldFormat")}
          <select className="import-input" value={format} onChange={(event) => setFormat(event.target.value as TournamentFormat)}>
            <option value="swiss">{t(formatKey.swiss)}</option>
            <option value="round_robin">{t(formatKey.round_robin)}</option>
            <option value="knockout">{t(formatKey.knockout)}</option>
            <option value="friendly">{t(formatKey.friendly)}</option>
          </select>
        </label>
        <label>{t("tournaments.fieldTime")}
          <input className="import-input" dir="ltr" value={timeControl} onChange={(event) => setTimeControl(event.target.value)} required maxLength={20} />
        </label>
      </div>
      <div className="tournament-form-row">
        <label>{t("tournaments.fieldMax")}
          <input className="import-input" type="number" dir="ltr" min={2} max={128} value={maxPlayers} onChange={(event) => setMaxPlayers(Number(event.target.value))} required />
        </label>
        <label>{t("tournaments.fieldRounds")}
          <input className="import-input" type="number" dir="ltr" min={1} max={30} value={rounds} onChange={(event) => setRounds(event.target.value)} placeholder={t("tournaments.roundsAuto")} />
        </label>
      </div>
      <label>{t("tournaments.fieldStarts")}
        <input className="import-input" type="datetime-local" dir="ltr" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required />
      </label>
      <label>{t("tournaments.fieldDescription")}
        <textarea className="import-input tournament-textarea" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={400} rows={2} />
      </label>
      <label>{t("tournaments.fieldVisibility")}
        <select className="import-input" value={visibility} onChange={(event) => setVisibility(event.target.value as "public" | "private")}>
          <option value="public">{t("tournaments.visPublic")}</option>
          <option value="private">{t("tournaments.visPrivate")}</option>
        </select>
      </label>
      {code && <p className="import-error" role="alert">{t(errorKey[code])}</p>}
      <div className="tournament-form-actions">
        <button type="submit" className="primary-button" disabled={busy}>{t("tournaments.createSubmit")}</button>
        <button type="button" className="secondary-button" onClick={onClose}>{t("common.cancel")}</button>
      </div>
    </form>
  );
}

/** Rounds, games, results and standings for one tournament. Everything shown here comes from the database. */
function TournamentDetailPanel({
  detail,
  row,
  userId,
  busy,
  onResult,
  onOrganizer,
}: {
  detail: TournamentDetail;
  row: TournamentRow;
  userId: string | null;
  busy: string | null;
  onResult: (pairingId: string, result: "1-0" | "0-1" | "1/2-1/2" | null) => void;
  onOrganizer: (action: "start" | "round" | "finish") => void;
}) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const [boardBusy, setBoardBusy] = useState<string | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const rounds = detail.rounds;
  const canManage = row.can_manage;

  // The board is where a tournament game is played. Opening it twice returns the same game, so a
  // player who reloads lands back on their own board instead of starting a second one.
  const openBoard = async (pairing: { id: string; game_id: string | null; game_status: string | null }) => {
    if (pairing.game_id && pairing.game_status === "active") {
      navigate(`/play/online/${pairing.game_id}`);
      return;
    }
    setBoardBusy(pairing.id);
    setBoardError(null);
    const started = await startPairingGame(pairing.id);
    setBoardBusy(null);
    if (started.ok) navigate(`/play/online/${started.gameId}`);
    else setBoardError(t(errorKey[started.code]));
  };
  const canStart = canManage && row.status === "published" && row.players >= 2;
  const canAddRound = canManage && row.status === "running" && rounds.length < row.rounds_planned;
  const canFinish = canManage && row.status === "running";

  return (
    <div className="tournament-detail">
      {(canStart || canAddRound || canFinish) && (
        <div className="tournament-organizer-row">
          {canStart && (
            <button type="button" className="primary-button" disabled={busy === row.id} onClick={() => onOrganizer("start")}>
              {t("tournaments.start")}
            </button>
          )}
          {canAddRound && (
            <button type="button" className="secondary-button" disabled={busy === row.id} onClick={() => onOrganizer("round")}>
              {t("tournaments.nextRound")}
            </button>
          )}
          {canFinish && (
            <button type="button" className="secondary-button" disabled={busy === row.id} onClick={() => onOrganizer("finish")}>
              {t("tournaments.finish")}
            </button>
          )}
        </div>
      )}

      {rounds.length === 0 && <p className="account-note">{t("tournaments.noRounds")}</p>}
      {boardError && <p className="import-error" role="alert">{boardError}</p>}

      {rounds.map((round) => (
        <section className="tournament-round" key={round.id}>
          <h3>{t("tournaments.round", { n: round.round_no })}</h3>
          <ul className="pairing-list">
            {round.pairings.map((pairing) => {
              const action = pairingAction(pairing, userId, canManage);
              const isWhite = userId !== null && pairing.white_id === userId;
              return (
                <li className="pairing-row" key={pairing.id}>
                  <span className="pairing-board">{pairing.board_no}</span>
                  <span className="pairing-names">
                    <b>{pairing.white_name ?? "—"}</b>
                    <i>{t("tournaments.versus")}</i>
                    <b>{pairing.black_name ?? t("tournaments.bye")}</b>
                  </span>
                  <span className={`pairing-state state-${pairing.result_status}`}>
                    <span className="pairing-score" dir="ltr">{pairing.result ?? "–"}</span>
                    <span>{pairing.result_status === "reported" ? t("tournaments.resultReported") : pairing.result_status === "confirmed" ? t("tournaments.resultConfirmed") : t("tournaments.resultPending")}</span>
                  </span>
                  {row.status === "running" && userId !== null && (pairing.white_id === userId || pairing.black_id === userId) &&
                    pairing.white_id !== null && pairing.black_id !== null && pairing.result_status !== "confirmed" && (
                      <button type="button" className="primary-button" disabled={boardBusy === pairing.id} onClick={() => void openBoard(pairing)}>
                        {pairing.game_id && pairing.game_status === "active" ? t("tournaments.openBoard") : t("tournaments.playBoard")}
                      </button>
                    )}
                  {action === "report" && (
                    <span className="pairing-actions">
                      <span className="tournament-note">{t("tournaments.manualNote")}</span>
                      <button type="button" className="secondary-button" disabled={busy === pairing.id} onClick={() => onResult(pairing.id, resultFor("win", isWhite))}>
                        {t("tournaments.claimWin")}
                      </button>
                      <button type="button" className="secondary-button" disabled={busy === pairing.id} onClick={() => onResult(pairing.id, resultFor("draw", isWhite))}>
                        {t("tournaments.claimDraw")}
                      </button>
                      <button type="button" className="secondary-button" disabled={busy === pairing.id} onClick={() => onResult(pairing.id, resultFor("loss", isWhite))}>
                        {t("tournaments.claimLoss")}
                      </button>
                    </span>
                  )}
                  {action === "confirm" && (
                    <button type="button" className="primary-button" disabled={busy === pairing.id} onClick={() => onResult(pairing.id, null)}>
                      {t("tournaments.confirmResult")}
                    </button>
                  )}
                  {action === "wait" && <span className="tournament-note">{t("tournaments.waitingOpponent")}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="tournament-standings">
        <h3>{t("tournaments.standingsTitle")}</h3>
        {detail.standings.length === 0 ? (
          <p className="account-note">{t("tournaments.noParticipants")}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>{t("tournaments.colRank")}</th>
                <th>{t("tournaments.colPlayer")}</th>
                <th>{t("tournaments.colPlayed")}</th>
                <th>{t("tournaments.colPoints")}</th>
                <th>{t("tournaments.colBuchholz")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.standings.map((standing) => (
                <tr key={standing.user_id} className={standing.user_id === userId ? "is-me" : ""}>
                  <td>{standing.rank}</td>
                  <td>
                    {standing.display_name}
                    {standing.is_champion && <span className="standing-pill is-champion">{t("tournaments.championPill")}</span>}
                    {!standing.is_champion && standing.is_qualified && <span className="standing-pill">{t("tournaments.qualifiedPill")}</span>}
                  </td>
                  <td>{standing.played}</td>
                  <td>{standing.points}</td>
                  <td>{standing.buchholz}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
