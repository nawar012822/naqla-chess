import { useEffect, useRef, useState } from "react";
import { Link, useRouter } from "../lib/router.tsx";
import { useI18n } from "../i18n/index.tsx";
import { currentUserId, supabaseClient } from "../lib/supabase.ts";
import { useGame } from "../features/game/GameProvider.tsx";
import { SKILL_PRESETS } from "../features/game/useChessGame.ts";

/**
 * The online lobby (spec 5.6): pick a time control, pick rated or casual, and find an opponent.
 * The queue itself lives on the server: this page asks to join, then polls its own status until
 * a game appears. Nothing here decides who plays whom or which colour anyone gets.
 */

type Category = "bullet" | "blitz" | "rapid" | "classical";

type TimeControl = { id: string; category: Category; initialMs: number; incrementMs: number; label: string };

const TIME_CONTROLS: TimeControl[] = [
  { id: "bullet-1-0", category: "bullet", initialMs: 60000, incrementMs: 0, label: "1+0" },
  { id: "bullet-2-1", category: "bullet", initialMs: 120000, incrementMs: 1000, label: "2+1" },
  { id: "blitz-3-2", category: "blitz", initialMs: 180000, incrementMs: 2000, label: "3+2" },
  { id: "blitz-5-3", category: "blitz", initialMs: 300000, incrementMs: 3000, label: "5+3" },
  { id: "blitz-10-0", category: "blitz", initialMs: 600000, incrementMs: 0, label: "10+0" },
  { id: "rapid-15-10", category: "rapid", initialMs: 900000, incrementMs: 10000, label: "15+10" },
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
    setError("");
    setPhase("searching");
    setSeconds(0);
    const joined = await call("queue-join", {
      category: control.category,
      initialMs: control.initialMs,
      incrementMs: control.incrementMs,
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
    setInviteError("");
    setCopied(false);
    const created = await call("invite-create", {
      category: control.category,
      initialMs: control.initialMs,
      incrementMs: control.incrementMs,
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
              className={item.id === control.id ? "online-control-chip chosen" : "online-control-chip"}
              aria-pressed={item.id === control.id}
              onClick={() => setControl(item)}
              disabled={phase === "searching"}
            >
              <strong>{item.label}</strong>
              <small>{t(CATEGORY_LABEL[item.category])}</small>
            </button>
          ))}
        </div>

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
            <p className="online-search-live" role="status">{t("online.searching")} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
            <button type="button" className="secondary-button" onClick={() => void cancelSearch()}>{t("online.cancelSearch")}</button>
          </div>
        ) : (
          <button type="button" className="primary-button online-find" onClick={() => void startSearch()}>
            {t("online.findOpponent")} · {control.label}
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
              {t("online.inviteCreate")} · {control.label}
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
