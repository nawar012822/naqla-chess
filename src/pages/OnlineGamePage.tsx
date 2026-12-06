import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board } from "../components/Board.tsx";
import { MoveList } from "../components/MoveList.tsx";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { currentUserId, refreshAchievementsSoon } from "../lib/supabase.ts";
import { useOnlineGame } from "../features/online/useOnlineGame.ts";
import { drawOfferState, gameActions } from "../features/online/draw.ts";
import { reviewGameIdFor } from "../features/online/game-over-actions.ts";
import { ShareToCommunity } from "../components/social/ShareToCommunity.tsx";
import { createChallenge, loadChallenges, loadFriendState, respondToRequest, sendFriendRequest } from "../features/social/api.ts";
import { hasPendingChallengeTo, planRematch, rematchChallengeInput } from "../features/online/rematch.ts";
import { Link, useRouter } from "../lib/router.tsx";
import { loadReviewIdForOnlineGame } from "../lib/supabase.ts";

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes >= 10) return `${minutes}:${String(seconds).padStart(2, "0")}`;
  if (total >= 60) return `${minutes}:${String(seconds).padStart(2, "0")}`;
  const tenths = Math.floor((Math.max(0, ms) % 1000) / 100);
  return `${seconds}.${tenths}`;
}

export function OnlineGamePage({ gameId }: { gameId: string }) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [notice, setNotice] = useState("");
  const lastOffer = useRef<"none" | "sent" | "received" | "closed">("none");
  const [savedGameId, setSavedGameId] = useState<string | null>(null);
  // "sent" keeps the button dead after one press, so a second tap cannot open a second challenge.
  // A stranger needs a friend request first, and each step says which part failed.
  const [rematch, setRematch] = useState<
    | "idle"
    | "sending"
    | "sent"
    | "requestAndChallenge"
    | "requestSent"
    | "waitingOnRequest"
    | "requestFailed"
    | "challengeFailed"
    | "blocked"
  >("idle");

  useEffect(() => {
    void currentUserId().then(setUserId);
  }, []);

  const { loading, error, game, moves, fen, clockMs, myColor, offline, opponent, sendMove, resign, offerDraw, answerDraw } = useOnlineGame(gameId, userId);

  const finished = game?.status === "finished";
  useEffect(() => {
    if (finished && myColor) refreshAchievementsSoon();
  }, [finished, myColor]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const myTurn = !!game && game.status === "active" && myColor !== null && game.turn === myColor;
  const legalTargets = selected && myTurn ? chess.moves({ square: selected, verbose: true }).map((move) => move.to) : [];
  const lastMove = moves.length > 0
    ? { from: moves[moves.length - 1].uci.slice(0, 2) as Square, to: moves[moves.length - 1].uci.slice(2, 4) as Square }
    : null;
  const board = chess.board();

  async function pickSquare(square: Square) {
    if (!myTurn || sending) return;
    if (selected && legalTargets.includes(square)) {
      const from = selected;
      setSelected(null);
      const piece = chess.get(from);
      const lastRank = piece?.color === "w" ? "8" : "1";
      const promotion = piece?.type === "p" && square[1] === lastRank ? "q" : undefined;
      setSending(true);
      const result = await sendMove(from + square + (promotion ?? ""));
      setSending(false);
      setMessage(result.ok ? "" : t("online.moveRefused"));
      return;
    }
    const piece = chess.get(square);
    setSelected(piece && piece.color === chess.turn() ? square : null);
  }

  // A declined offer simply clears on the game row, so the player who offered only learns about
  // it from the transition: watch for our own offer disappearing while the game is still live.
  // Hooks run before the loading and error returns, so this state is derived from the row itself.
  const offerState = drawOfferState(game?.draw_offered_by ?? null, userId, game?.status ?? "");
  useEffect(() => {
    if (lastOffer.current === "sent" && offerState === "none" && game?.status === "active") setNotice(t("online.drawDeclined"));
    if (offerState === "sent") setNotice("");
    lastOffer.current = offerState;
  }, [offerState, game?.status, t]);

  // The review and share entries act on a public.games row; ask for it before offering them.
  // This hook lives above the loading and error returns: a hook after them changes the hook count
  // between the first render and the loaded one, which crashes the page.
  useEffect(() => {
    setSavedGameId(null);
    if (game?.status !== "finished" || !myColor) return;
    let cancelled = false;
    void (async () => {
      const saved = await loadReviewIdForOnlineGame(gameId).catch(() => null);
      if (!cancelled) setSavedGameId(saved);
    })();
    return () => { cancelled = true; };
  }, [game?.status, myColor, gameId]);

  if (loading) {
    return (
      <section className="content-page">
        <div className="content-heading">
          <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ONLINE</span>
          <h1>{t("online.title")}</h1>
          <p>{t("online.loading")}</p>
        </div>
      </section>
    );
  }

  if (error || !game) {
    return (
      <section className="content-page">
        <div className="content-heading">
          <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ONLINE</span>
          <h1>{t("online.title")}</h1>
          <p>{t("online.notFound")}</p>
        </div>
      </section>
    );
  }

  const offer = offerState;
  const actions = gameActions(game.status, offer);
  const reviewGameId = reviewGameIdFor(game?.status === "finished", myColor, savedGameId);

  const statusLine = game.status === "finished"
    ? `${t("online.finished")} · ${game.result === "draw" ? t("online.draw") : game.result === "white" ? t("online.whiteWins") : t("online.blackWins")}`
      + (game.result_reason === "resignation" ? " · " + t("online.byResignation") : game.result_reason === "draw_agreed" ? " · " + t("online.byAgreement") : "")
    : myTurn
      ? t("online.yourMove")
      : t("online.opponentMove");

  async function runAction(run: () => Promise<{ ok: boolean; error?: string }>) {
    setSending(true);
    const result = await run();
    setSending(false);
    setMessage(result.ok ? "" : t("online.actionFailed"));
  }


  async function sendRematch() {
    if (!game || !userId || !opponent?.id) return;
    if (rematch === "sending" || rematch === "sent" || rematch === "requestAndChallenge") return;
    setRematch("sending");
    let step;
    try {
      step = planRematch(await loadFriendState(opponent.id));
    } catch {
      setRematch("challengeFailed");
      return;
    }
    if (step.kind === "blocked") return setRematch("blocked");
    if (step.kind === "waitingOnRequest") return setRematch("waitingOnRequest");
    if (step.kind === "acceptThenChallenge") {
      try {
        await respondToRequest(step.requestId, true);
      } catch {
        return setRematch("requestFailed");
      }
    }
    if (step.kind === "requestThenChallenge") {
      try {
        await sendFriendRequest(opponent.id);
      } catch {
        return setRematch("requestFailed");
      }
    }
    // Coming back to this board and pressing again must not open a second challenge.
    const pending = await loadChallenges().catch(() => []);
    if (hasPendingChallengeTo(pending, userId, opponent.id)) {
      setRematch(step.kind === "requestThenChallenge" ? "requestAndChallenge" : "sent");
      navigate("/friends?tab=challenges");
      return;
    }
    try {
      await createChallenge(rematchChallengeInput(game, userId, opponent.id, myColor));
    } catch {
      // A stranger's challenge is refused until they accept the request we just sent.
      setRematch(step.kind === "requestThenChallenge" ? "requestSent" : "challengeFailed");
      return;
    }
    setRematch(step.kind === "requestThenChallenge" ? "requestAndChallenge" : "sent");
    navigate("/friends?tab=challenges");
  }

  const rematchNote: MessageKey | null =
    rematch === "requestAndChallenge"
      ? "online.rematchRequestAndChallenge"
      : rematch === "requestSent"
        ? "online.rematchRequestSent"
        : rematch === "waitingOnRequest"
          ? "online.rematchWaitingRequest"
          : rematch === "requestFailed"
            ? "online.rematchRequestFailed"
            : rematch === "challengeFailed"
              ? "online.rematchChallengeFailed"
              : rematch === "blocked"
                ? "online.rematchBlocked"
                : null;

  return (
    <section className="content-page online-game-page">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ONLINE</span>
        <h1>{t("online.title")}</h1>
        {offline && <p className="online-offline" role="alert">{t("online.offline")}</p>}
        <p>{t("online.intro")}</p>
      </div>

      <div className="online-game-grid">
        <div className="online-game-main">
          <div className="online-opponent">
            <span className="online-opponent-avatar" aria-hidden="true">
              {opponent?.avatarUrl ? <img src={opponent.avatarUrl} alt="" /> : <span>{(opponent?.name || "?").slice(0, 1)}</span>}
            </span>
            <span className="online-opponent-text">
              <strong dir="ltr">{opponent?.name || (opponent?.resolved ? t("online.opponentUnknown") : "…")}</strong>
              <small>{opponent?.rating ? t("online.rating") + " " + opponent.rating : opponent?.resolved ? t("online.unrated") : "…"}</small>
            </span>
          </div>
          <div className="online-clocks">
            <div className={"online-clock" + (game.turn === "b" && game.status === "active" ? " online-clock-running" : "")}>
              <span>{t("online.black")}</span>
              <strong dir="ltr">{formatClock(clockMs.b)}</strong>
            </div>
            <div className={"online-clock" + (game.turn === "w" && game.status === "active" ? " online-clock-running" : "")}>
              <span>{t("online.white")}</span>
              <strong dir="ltr">{formatClock(clockMs.w)}</strong>
            </div>
          </div>
          <Board
            board={board}
            flipped={myColor === "b"}
            selected={selected}
            legalTargets={legalTargets}
            lastMove={lastMove}
            disabled={!myTurn || sending}
            onSelect={(square) => void pickSquare(square)}
            label={t("online.board")}
          />
          <p className={"online-status" + (myTurn ? " online-status-mine" : "")} role="status" aria-live="polite">{statusLine}</p>
          {offer === "received" && (
            <div className="online-draw-offer" role="alert">
              <span>{t("online.drawOfferedBy", { name: opponent?.name || t("online.opponentUnknown") })}</span>
              <span className="online-draw-actions">
                <button type="button" className="primary-button" disabled={sending} onClick={() => void runAction(() => answerDraw(true))}>{t("online.drawAccept")}</button>
                <button type="button" className="secondary-button" disabled={sending} onClick={() => void runAction(() => answerDraw(false))}>{t("online.drawDecline")}</button>
              </span>
            </div>
          )}
          {offer === "sent" && <p className="online-meta" role="status">{t("online.drawPending")}</p>}
          {offer === "none" && notice && <p className="online-meta" role="status">{notice}</p>}
          {message && <p className="error-message" role="alert">{message}</p>}
          {reviewGameId && (
            <div className="online-game-over-actions">
              <Link className="primary-button" to={`/analysis?game=${reviewGameId}`}>{t("online.reviewGame")}</Link>
              <ShareToCommunity kind="game" id={reviewGameId} />
            </div>
          )}
          {finished && opponent?.id && (
            <div className="online-game-over-actions">
              <button
                type="button"
                className="secondary-button online-rematch"
                disabled={rematch === "sending" || rematch === "sent" || rematch === "requestAndChallenge"}
                onClick={() => void sendRematch()}
              >
                {rematch === "sent" || rematch === "requestAndChallenge" ? t("online.rematchSent") : t("online.rematch")}
              </button>
              {rematchNote && (
                <span className={rematch === "requestAndChallenge" || rematch === "sent" ? "online-meta" : "error-message"} role={rematch === "requestAndChallenge" || rematch === "sent" ? "status" : "alert"}>
                  {t(rematchNote)}
                </span>
              )}
            </div>
          )}
        </div>

        <aside className="online-game-side">
          <div className="side-card">
            <div className="card-heading">
              <div><span className="card-kicker">GAME</span><h2>{t("online.moves")}</h2></div>
              <span className="move-count">{moves.length}</span>
            </div>
            <MoveList history={moves.map((move) => ({ san: move.san })) as never} emptyLabel={t("online.noMoves")} />
          </div>
          <div className="side-card">
            <div className="card-heading"><div><span className="card-kicker">CONTROL</span><h2>{t("online.control")}</h2></div></div>
            <p className="online-meta">{game.time_category} · {game.rated ? t("online.rated") : t("online.casual")} · +{Math.round(game.increment_ms / 1000)}s</p>
            <p className="online-meta">{t("online.serverClock")}</p>
          </div>
          {(actions.canResign || actions.canOfferDraw) && (
            <div className="side-card">
              <div className="card-heading"><div><span className="card-kicker">GAME</span><h2>{t("online.actions")}</h2></div></div>
              <div className="online-game-actions">
                {actions.canOfferDraw && (
                  <button type="button" className="secondary-button" disabled={sending} onClick={() => void runAction(offerDraw)}>{t("online.drawOffer")}</button>
                )}
                {actions.canResign && !confirmResign && (
                  <button type="button" className="secondary-button online-resign" disabled={sending} onClick={() => setConfirmResign(true)}>{t("online.resign")}</button>
                )}
                {actions.canResign && confirmResign && (
                  <div className="online-resign-confirm" role="group" aria-label={t("online.resignConfirm")}>
                    <p>{t("online.resignConfirm")}</p>
                    <button type="button" className="primary-button" disabled={sending} onClick={() => { setConfirmResign(false); void runAction(resign); }}>{t("online.resignYes")}</button>
                    <button type="button" className="secondary-button" disabled={sending} onClick={() => setConfirmResign(false)}>{t("online.resignCancel")}</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
