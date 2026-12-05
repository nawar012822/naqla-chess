import { useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board } from "../components/Board.tsx";
import { MoveList } from "../components/MoveList.tsx";
import { useI18n } from "../i18n/index.tsx";
import { currentUserId, refreshAchievementsSoon } from "../lib/supabase.ts";
import { useOnlineGame } from "../features/online/useOnlineGame.ts";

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
  const [userId, setUserId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void currentUserId().then(setUserId);
  }, []);

  const { loading, error, game, moves, fen, clockMs, myColor, offline, opponent, sendMove } = useOnlineGame(gameId, userId);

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

  const statusLine = game.status === "finished"
    ? `${t("online.finished")} · ${game.result === "draw" ? t("online.draw") : game.result === "white" ? t("online.whiteWins") : t("online.blackWins")}`
    : myTurn
      ? t("online.yourMove")
      : t("online.opponentMove");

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
              <strong>{opponent?.name || t("online.opponentUnknown")}</strong>
              <small>{opponent?.rating ? t("online.rating") + " " + opponent.rating : t("online.unrated")}</small>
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
          {message && <p className="error-message" role="alert">{message}</p>}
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
        </aside>
      </div>
    </section>
  );
}
