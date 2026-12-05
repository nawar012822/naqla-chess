import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { loadMyRoles, type StaffRole } from "../features/admin/owner.ts";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/translate.ts";
import {
  cancelTournament,
  createTournament,
  listParticipants,
  listTournaments,
  registerForTournament,
  registrationState,
  withdrawFromTournament,
  type Participant,
  type TournamentErrorCode,
  type TournamentFormat,
  type TournamentRow,
  type TournamentScope,
} from "../features/tournaments/api.ts";

const SCOPES: TournamentScope[] = ["open", "upcoming", "running", "past"];

const scopeKey: Record<TournamentScope, MessageKey> = {
  open: "tournaments.tabOpen",
  upcoming: "tournaments.tabUpcoming",
  running: "tournaments.tabRunning",
  past: "tournaments.tabPast",
};

const emptyKey: Record<TournamentScope, MessageKey> = {
  open: "tournaments.emptyOpen",
  upcoming: "tournaments.emptyUpcoming",
  running: "tournaments.emptyRunning",
  past: "tournaments.emptyPast",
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
  const [rows, setRows] = useState<TournamentRow[] | null>(null);
  const [loadCode, setLoadCode] = useState<TournamentErrorCode | null>(null);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [people, setPeople] = useState<Record<string, Participant[]>>({});
  const [showForm, setShowForm] = useState(false);
  const [reload, setReload] = useState(0);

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

  const refresh = useCallback(() => {
    setPeople({});
    setReload((value) => value + 1);
  }, []);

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
    if (people[row.id]) return;
    const result = await listParticipants(row.id);
    if (result.ok) setPeople((current) => ({ ...current, [row.id]: result.rows }));
  }

  const canCreate = roles.includes("owner") || roles.includes("admin");

  return (
    <section className="content-page tournaments-page">
      <PageHeading eyebrow={t("tournaments.eyebrow")} title={t("tournaments.title")} intro={t("tournaments.intro")} />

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

      {notice && <p className="account-notice" role="status">{notice}</p>}
      {loadCode && <p className="import-error" role="alert">{t(errorKey[loadCode])}</p>}

      {canCreate && (
        <div className="tournament-organizer">
          {showForm ? (
            <TournamentForm
              onClose={() => setShowForm(false)}
              onCreated={(name) => {
                setShowForm(false);
                setNotice(t("tournaments.createdNotice", { name }));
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
        <p className="tournament-empty">{t(emptyKey[scope])}</p>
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

              {row.status === "published" && new Date(row.registration_opens_at).getTime() > Date.now() && (
                <p className="tournament-when">{t("tournaments.registrationOpensAt", { date: formatDateTime(locale, row.registration_opens_at) })}</p>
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
                  <button type="button" className="secondary-button danger" disabled={busy === row.id} onClick={() => void onCancel(row)}>
                    {t("tournaments.cancel")}
                  </button>
                )}
              </div>

              {isOpen && (
                <div className="tournament-people">
                  {(people[row.id] ?? []).length === 0 ? (
                    <p className="account-note">{t("tournaments.noParticipants")}</p>
                  ) : (
                    <ol className="tournament-people-list">
                      {(people[row.id] ?? []).map((person) => (
                        <li key={person.user_id}>{person.display_name}</li>
                      ))}
                    </ol>
                  )}
                </div>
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

function TournamentForm({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("swiss");
  const [timeControl, setTimeControl] = useState("10+0");
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [rounds, setRounds] = useState("");
  const [startsAt, setStartsAt] = useState(() => isoToLocalInput(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<TournamentErrorCode | null>(null);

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
    });
    setBusy(false);
    if (result.ok) onCreated(name.trim());
    else setCode(result.code);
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
      {code && <p className="import-error" role="alert">{t(errorKey[code])}</p>}
      <div className="tournament-form-actions">
        <button type="submit" className="primary-button" disabled={busy}>{t("tournaments.createSubmit")}</button>
        <button type="button" className="secondary-button" onClick={onClose}>{t("common.cancel")}</button>
      </div>
    </form>
  );
}
