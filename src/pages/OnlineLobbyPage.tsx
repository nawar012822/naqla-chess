import { useEffect, useRef, useState } from "react";
import { Link, useRouter } from "../lib/router.tsx";
import { useI18n } from "../i18n/index.tsx";
import { currentUserId, supabaseClient } from "../lib/supabase.ts";
import { useGame } from "../features/game/GameProvider.tsx";
import { SKILL_PRESETS } from "../features/game/useChessGame.ts";
import { categoryFor, customTimeControl, CUSTOM_LIMITS, type Category } from "../features/online/time-control.ts";

/**
 * The online lobby (spec 5.6): pick a time control, pick rated or casual, and find an opponent.
 * The queue itself lives on the server: this page asks to join, then polls its own status until
 * a game appears. Nothing here decides who plays whom or which colour anyone gets.
 */

type TimeControl = { id: string; category: Category; initialMs: number; incrementMs: number; label: string };

/** Presets only carry their numbers: the category is derived the same way the database derives it. */
function preset(id: string, minutes: number, incrementSeconds: number): TimeControl {
  const initialMs = minutes * 60000;
  const incrementMs = incrementSeconds * 1000;
  return { id, category: categoryFor(initialMs, incrementMs), initialMs, incrementMs, label: minutes + "+" + incrementSeconds };
}

const TIME_CONTROLS: TimeControl[] = [
  preset("bullet-1-0", 1, 0),
  preset("bullet-2-1", 2, 1),
  preset("blitz-3-2", 3, 2),
  preset("blitz-5-3", 5, 3),
  preset("rapid-10-0", 10, 0),
  preset("rapid-15-10", 15, 10),
  preset("classical-30-0", 30, 0),
  preset("classical-25-10", 25, 10),
];

type Phase = "idle" | "searching" | "matched" | "failed";

const CATEGORY_LABEL = {
  bullet: "online.bullet",
  blitz: "online.blitz",
  rapid: "online.rapid",
  classical: "online.classical",
} as const;

/** Seconds of waiting before the lobby admits that nobody may be online and offers a way out. */
const NO_OPPONENT_AFTER_SECONDS = 15;

export function OnlineLobbyPage() {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const game = useGame();
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [control, setControl] = useState<TimeControl>(TIME_CONTROLS[3]);
  const [customOn, setCustomOn] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(15);
  const [customIncrement, setCustomIncrement] = useState(10);
  const custom = customTimeControl(customMinutes, customIncrement);
  const active: TimeControl | null = customOn
    ? custom ? { id: "custom", category: custom.category, initialMs: custom.initialMs, incrementMs: custom.incrementMs, label: custom.label } : null
    : control;
  const [rated, setRated] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    void currentUserId().then((id) => {
      setUserId(id);
      setReady(true);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearInterval(timer.current);
    };
  }, []);

  async function call(action: string, extra: Record<string, unknown> = {}) {
    const client = await supabaseClient();
    const token = client ? (await client.auth.getSession()).data.session?.access_token : null;
    if (!token) return { ok: false, status: 401, body: { error: "not-signed-in" } };
    const response = await fetch("/api/move", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ action, ...extra }),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, status: response.status, body };
  }

  function stopPolling() {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
  }

  async function startSearch() {
    if (!active) return;
    setError("");
    setPhase("searching");
    setSeconds(0);
    const joined = await call("queue-join", {
      category: active.category,
      initialMs: active.initialMs,
      incrementMs: active.incrementMs,
      rated,
    });
    if (!joined.ok) {
      setPhase("failed");
      setError(String(joined.body.error ?? "search-failed"));
      return;
    }
    if (joined.body.status === "matched" && typeof joined.body.gameId === "string") {
      stopPolling();
      setPhase("matched");
      navigate("/play/online/" + joined.body.gameId);
      return;
    }

    stopPolling();
    timer.current = window.setInterval(async () => {
      setSeconds((value) => value + 2);
      const status = await call("queue-status");
      if (!status.ok) return;
      if (status.body.status === "matched" && typeof status.body.gameId === "string") {
        stopPolling();
        setPhase("matched");
        navigate("/play/online/" + status.body.gameId);
      }
    }, 2000);
  }

  async function createInvite() {
    if (!active) return;
    setInviteError("");
    setCopied(false);
    const created = await call("invite-create", {
      category: active.category,
      initialMs: active.initialMs,
      incrementMs: active.incrementMs,
      rated,
    });
    if (!created.ok || typeof created.body.code !== "string") {
      setInviteError(t("online.inviteCreateFailed"));
      return;
    }
    setInviteLink(window.location.origin + "/play/online/invite/" + created.body.code);
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function cancelSearch() {
    stopPolling();
    setPhase("idle");
    await call("queue-leave");
  }

  if (ready && !userId) {
    return (
      <section className="content-page">
        <div className="content-heading">
          <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ONLINE</span>
          <h1>{t("online.lobbyTitle")}</h1>
          <p>{t("online.signInFirst")}</p>
          <p><Link className="primary-button" to="/account">{t("online.signIn")}</Link></p>
        </div>
      </section>
    );
  }

  return (
    <section className="content-page online-lobby">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ONLINE</span>
        <h1>{t("online.lobbyTitle")}</h1>
        <p>{t("online.lobbyIntro")}</p>
      </div>

      <div className="online-lobby-panel">
        <h2 className="online-lobby-sub">{t("online.timeControl")}</h2>
        <div className="online-control-grid" role="group" aria-label={t("online.timeControl")}>
          {TIME_CONTROLS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={!customOn && item.id === control.id ? "online-control-chip chosen" : "online-control-chip"}
              aria-pressed={!customOn && item.id === control.id}
              onClick={() => { setCustomOn(false); setControl(item); }}
              disabled={phase === "searching"}
            >
              <strong>{item.label}</strong>
              <small>{t(CATEGORY_LABEL[item.category])}</small>
            </button>
          ))}
          <button
            type="button"
            className={customOn ? "online-control-chip chosen" : "online-control-chip"}
            aria-pressed={customOn}
            onClick={() => setCustomOn(true)}
            disabled={phase === "searching"}
          >
            <strong>{t("online.custom")}</strong>
            <small>{custom ? t(CATEGORY_LABEL[custom.category]) : t("online.customInvalid")}</small>
          </button>
        </div>

        {customOn && (
          <div className="online-custom-row">
            <label>
              <span>{t("online.minutes")}</span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={CUSTOM_LIMITS.minMinutes}
                max={CUSTOM_LIMITS.maxMinutes}
                value={customMinutes}
                disabled={phase === "searching"}
                onChange={(event) => setCustomMinutes(Number(event.target.value))}
              />
            </label>
            <label>
              <span>{t("online.increment")}</span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={0}
                max={CUSTOM_LIMITS.maxIncrementSeconds}
                value={customIncrement}
                disabled={phase === "searching"}
                onChange={(event) => setCustomIncrement(Number(event.target.value))}
              />
            </label>
            <p className="online-meta" role="status">
              {custom ? custom.label + " · " + t(CATEGORY_LABEL[custom.category]) : t("online.customInvalid")}
            </p>
          </div>
        )}

        <h2 className="online-lobby-sub">{t("online.mode")}</h2>
        <div className="online-mode-row" role="group" aria-label={t("online.mode")}>
          <button type="button" className={rated ? "online-mode chosen" : "online-mode"} aria-pressed={rated} onClick={() => setRated(true)} disabled={phase === "searching"}>
            {t("online.rated")}
          </button>
          <button type="button" className={!rated ? "online-mode chosen" : "online-mode"} aria-pressed={!rated} onClick={() => setRated(false)} disabled={phase === "searching"}>
            {t("online.casual")}
          </button>
        </div>
        <p className="online-lobby-note">{rated ? t("online.ratedNote") : t("online.casualNote")}</p>

        {phase === "searching" ? (
          <div className="online-search-row">
            <p className="online-search-live" role="status">{t("online.searching")} · <bdi dir="ltr">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</bdi></p>
            <button type="button" className="secondary-button" onClick={() => void cancelSearch()}>{t("online.cancelSearch")}</button>
          </div>
        ) : (
          <button type="button" className="primary-button online-find" disabled={!active} onClick={() => void startSearch()}>
            {t("online.findOpponent")} · {active ? active.label : t("online.customInvalid")}
          </button>
        )}

        {phase === "searching" && seconds >= NO_OPPONENT_AFTER_SECONDS && (
          <section className="online-empty-panel" aria-live="polite">
            <h2>{t("online.noHumanTitle")}</h2>
            <p>{t("online.noHumanBody")}</p>
            <div className="online-empty-actions">
              <button type="button" className="secondary-button" onClick={() => setSeconds(0)}>{t("online.keepWaiting")}</button>
              <button type="button" className="secondary-button" onClick={() => void createInvite()}>{t("online.inviteCreate")}</button>
            </div>
            <h3>{t("online.vsComputer")}</h3>
            <p className="online-lobby-note">{t("online.vsComputerNote")}</p>
            <div className="online-mode-row" role="group" aria-label={t("online.vsComputer")}>
              {([["easy", "play.difficultyEasy"], ["medium", "play.difficultyMedium"], ["hard", "play.difficultyHard"]] as const).map(([level, key]) => (
                <button
                  key={level}
                  type="button"
                  className="online-mode"
                  onClick={() => {
                    stopPolling();
                    void call("queue-leave");
                    game.startMode("computer");
                    game.setSkillLevel(SKILL_PRESETS[level]);
                    navigate("/play");
                  }}
                >
                  {t(key)}
                </button>
              ))}
            </div>
            {inviteLink && (
              <div className="online-invite-link">
                <input readOnly value={inviteLink} aria-label={t("online.inviteCreate")} dir="ltr" />
                <button type="button" className="secondary-button" onClick={() => void copyInvite()}>
                  {copied ? t("online.inviteCopied") : t("online.inviteCopy")}
                </button>
              </div>
            )}
          </section>
        )}

        {phase === "failed" && <p className="error-message" role="alert">{t("online.searchFailed")}</p>}

        <div className="online-invite-block">
          <h2 className="online-lobby-sub">{t("online.inviteCreate")}</h2>
          {inviteLink ? (
            <div className="online-invite-link">
              <input readOnly value={inviteLink} aria-label={t("online.inviteCreate")} dir="ltr" />
              <button type="button" className="secondary-button" onClick={() => void copyInvite()}>
                {copied ? t("online.inviteCopied") : t("online.inviteCopy")}
              </button>
            </div>
          ) : (
            <button type="button" className="secondary-button" onClick={() => void createInvite()}>
              {t("online.inviteCreate")} · {active ? active.label : t("online.customInvalid")}
            </button>
          )}
          {inviteError && <p className="error-message" role="alert">{inviteError}</p>}
        </div>
        {error && phase === "failed" && <p className="online-lobby-note">{error}</p>}
        <p className="online-lobby-note">{t("online.serverClock")}</p>
      </div>
    </section>
  );
}
