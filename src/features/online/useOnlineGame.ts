import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { supabaseClient } from "../../lib/supabase.ts";
import type { Color, GameResult, GameStatus, ResultReason } from "./rules.ts";
import { createGameChannel, removeGameChannel, type RealtimeClientLike } from "./realtime.ts";
import { playSound, soundForMove } from "../../lib/sound.ts";

/**
 * One live game as the browser sees it. Everything shown here comes from the database rows the
 * server wrote: the position is rebuilt from online_moves, and the clocks are computed from the
 * server's last_move_at, never from anything the page stored itself (spec 5.6, 7.3).
 */

export type OnlineGameRow = {
  id: string;
  white_id: string | null;
  black_id: string | null;
  status: GameStatus;
  result: GameResult | null;
  result_reason: ResultReason | null;
  fen: string;
  turn: Color;
  white_ms: number;
  black_ms: number;
  increment_ms: number;
  /** The starting clock of the game, so a rematch can offer the same time control. */
  initial_ms: number;
  ply: number;
  last_move_at: string | null;
  time_category: string;
  rated: boolean;
  /** The player who has a draw offer standing, if any (spec 5.6). */
  draw_offered_by: string | null;
  draw_offered_at: string | null;
};

export type OnlineMoveRow = { ply: number; color: Color; san: string; uci: string; fen_after: string; clock_ms: number };

export type OpponentInfo = { id: string; name: string; avatarUrl: string | null; rating: number | null; resolved: boolean };

export type OnlineGameState = {
  loading: boolean;
  error: string;
  game: OnlineGameRow | null;
  moves: OnlineMoveRow[];
  /** Position after the last stored move, rebuilt from the moves themselves. */
  fen: string;
  /** Milliseconds left for each side, recomputed on every tick from the server timestamp. */
  clockMs: { w: number; b: number };
  myColor: Color | null;
  /** True while the browser knows it has no network: the page keeps the last good state. */
  offline: boolean;
  /** The other player, as their public profile allows it to be seen (spec 5.6). */
  opponent: OpponentInfo | null;
  sendMove: (uci: string) => Promise<{ ok: boolean; error?: string }>;
  /** Spec 5.6: resign, offer a draw, and answer the opponent's offer. */
  resign: () => Promise<{ ok: boolean; error?: string }>;
  offerDraw: () => Promise<{ ok: boolean; error?: string }>;
  answerDraw: (accept: boolean) => Promise<{ ok: boolean; error?: string }>;
};

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function rebuild(moves: OnlineMoveRow[]): string {
  const board = new Chess();
  for (const move of [...moves].sort((a, b) => a.ply - b.ply)) {
    try {
      board.move({ from: move.uci.slice(0, 2), to: move.uci.slice(2, 4), ...(move.uci[4] ? { promotion: move.uci[4] } : {}) });
    } catch {
      break;
    }
  }
  return board.fen();
}

/** The clock of the side to move runs from the server's last accepted move. */
export function clocksFor(game: OnlineGameRow, now: number): { w: number; b: number } {
  const base = { w: game.white_ms, b: game.black_ms };
  if (game.status !== "active" || !game.last_move_at) return base;
  const elapsed = Math.max(0, now - Date.parse(game.last_move_at));
  const side = game.turn;
  return { ...base, [side]: Math.max(0, base[side] - elapsed) };
}

export function useOnlineGame(gameId: string, userId: string | null): OnlineGameState {
  const [game, setGame] = useState<OnlineGameRow | null>(null);
  const [moves, setMoves] = useState<OnlineMoveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  // The removal of the previous realtime channel, awaited before the next one is created.
  const removal = useRef<Promise<unknown>>(Promise.resolve());
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [opponent, setOpponent] = useState<OpponentInfo | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  // Spec 5.6: a dropped connection shows a clear message, and coming back re-reads the game
  // from the server instead of trusting whatever the page was showing.
  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => {
      setOffline(false);
      setRefreshKey((value) => value + 1);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    async function load() {
      const client = await supabaseClient();
      if (!client) {
        if (!cancelled) {
          setError("accounts-not-configured");
          setLoading(false);
        }
        return;
      }
      // Opening or refreshing the game finishes it when the side to move has run out: the settlement
      // is a function of the stored row, so it does not depend on the browser that is watching (5.6).
      await client.rpc("settle_online_game", { p_game_id: gameId }).then(() => null, () => null);
      const [gameResult, movesResult] = await Promise.all([
        client.from("online_games").select("*").eq("id", gameId).maybeSingle(),
        client.from("online_moves").select("ply, color, san, uci, fen_after, clock_ms").eq("game_id", gameId).order("ply"),
      ]);
      if (cancelled) return;
      if (gameResult.error || !gameResult.data) {
        setError("game-not-found");
        setLoading(false);
        return;
      }
      setGame(gameResult.data as OnlineGameRow);
      setMoves((movesResult.data ?? []) as OnlineMoveRow[]);
      setLoading(false);

      // Realtime is only a notification: on every event the rows are read again, so a missed
      // event cannot leave the page showing a position the database does not agree with.
      await removal.current;
      const { channel } = createGameChannel(client as unknown as RealtimeClientLike, gameId, () => void refresh());
      cleanup = () => {
        removal.current = removeGameChannel(client as unknown as RealtimeClientLike, channel);
      };
    }

    async function refresh() {
      const client = await supabaseClient();
      if (!client || cancelled) return;
      // Opening or refreshing the game finishes it when the side to move has run out: the settlement
      // is a function of the stored row, so it does not depend on the browser that is watching (5.6).
      await client.rpc("settle_online_game", { p_game_id: gameId }).then(() => null, () => null);
      const [gameResult, movesResult] = await Promise.all([
        client.from("online_games").select("*").eq("id", gameId).maybeSingle(),
        client.from("online_moves").select("ply, color, san, uci, fen_after, clock_ms").eq("game_id", gameId).order("ply"),
      ]);
      if (cancelled) return;
      if (gameResult.data) setGame(gameResult.data as OnlineGameRow);
      if (movesResult.data) setMoves(movesResult.data as OnlineMoveRow[]);
    }

    void load();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [gameId, refreshKey]);

  const gameIdForOpponent = game?.id ?? "";
  const category = game?.time_category ?? "";

  useEffect(() => {
    if (!game || !userId) {
      setOpponent(null);
      return;
    }
    const opponentId = game.white_id === userId ? game.black_id : game.white_id;
    if (!opponentId) {
      setOpponent(null);
      return;
    }
    // Mark the row as unresolved until the profile and rating are back, so the panel shows no name
    // rather than the wrong one while the lookup is in flight.
    setOpponent({ id: opponentId, name: "", avatarUrl: null, rating: null, resolved: false });
    let cancelled = false;
    void (async () => {
      const client = await supabaseClient();
      if (!client) return;
      const [profileResult, ratingResult] = await Promise.all([
        client.from("public_profiles").select("id, display_name, handle, avatar_url").eq("id", opponentId).maybeSingle(),
        client.from("user_ratings").select("rating").eq("user_id", opponentId).eq("category", category).maybeSingle(),
      ]);
      if (cancelled) return;
      const profile = profileResult.data as { display_name: string | null; handle: string | null; avatar_url: string | null } | null;
      const rating = ratingResult.data as { rating: number } | null;
      setOpponent({
        id: opponentId,
        name: profile?.display_name || profile?.handle || "",
        avatarUrl: profile?.avatar_url ?? null,
        rating: rating ? Math.round(Number(rating.rating)) : null,
        resolved: true,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [gameIdForOpponent, category, userId, game]);

  const myColor: Color | null = !game || !userId ? null : game.white_id === userId ? "w" : game.black_id === userId ? "b" : null;
  const fen = moves.length === 0 ? (game?.fen ?? START_FEN) : rebuild(moves);

  // A move that arrives from the server makes the same sound it would have made on this device.
  const playedPlyRef = useRef<number | null>(null);
  useEffect(() => {
    const ply = moves.length;
    const previous = playedPlyRef.current;
    playedPlyRef.current = ply;
    if (previous === null || ply <= previous) return;
    const ordered = [...moves].sort((a, b) => a.ply - b.ply);
    const board = new Chess();
    try {
      for (const move of ordered.slice(0, ply - 1)) {
        board.move({ from: move.uci.slice(0, 2), to: move.uci.slice(2, 4), ...(move.uci[4] ? { promotion: move.uci[4] } : {}) });
      }
      const last = ordered[ply - 1];
      if (!last) return;
      const played = board.move({ from: last.uci.slice(0, 2), to: last.uci.slice(2, 4), ...(last.uci[4] ? { promotion: last.uci[4] } : {}) });
      playSound(soundForMove({ captured: Boolean(played.captured), check: board.isCheck(), over: board.isGameOver() }));
    } catch {
      // A move that does not replay is not a move worth a sound.
    }
  }, [moves]);

  // The clock of the side to move reaching zero is a fact the server settles; the page only asks for
  // it once, so a flag that falls while someone is watching ends the game without waiting for a reload.
  const flagSettled = useRef(false);
  const liveClock = game ? clocksFor(game, now) : { w: 0, b: 0 };
  useEffect(() => {
    if (!game || game.status !== "active" || flagSettled.current) return;
    if (liveClock[game.turn] > 0) return;
    flagSettled.current = true;
    void (async () => {
      const client = await supabaseClient();
      await client?.rpc("settle_online_game", { p_game_id: gameId }).then(() => null, () => null);
      setRefreshKey((value) => value + 1);
    })();
  }, [game, liveClock, gameId]);

  async function sendMove(uci: string) {
    const client = await supabaseClient();
    const token = client ? (await client.auth.getSession()).data.session?.access_token : null;
    if (!token) return { ok: false, error: "not-signed-in" };
    try {
      const response = await fetch("/api/move", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ gameId, uci, expectedPly: game?.ply }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) return { ok: false, error: body.error ?? "move-refused" };
      return { ok: true };
    } catch {
      return { ok: false, error: "network" };
    }
  }

  async function sendAction(action: string, extra: Record<string, unknown> = {}) {
    const client = await supabaseClient();
    const token = client ? (await client.auth.getSession()).data.session?.access_token : null;
    if (!token) return { ok: false, error: "not-signed-in" };
    try {
      const response = await fetch("/api/move", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ gameId, action, ...extra }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) return { ok: false, error: body.error ?? "action-refused" };
      setRefreshKey((value) => value + 1);
      return { ok: true };
    } catch {
      return { ok: false, error: "network" };
    }
  }

  return {
    loading,
    error,
    game,
    moves,
    fen,
    clockMs: game ? clocksFor(game, now) : { w: 0, b: 0 },
    myColor,
    offline,
    opponent,
    sendMove,
    resign: () => sendAction("resign"),
    offerDraw: () => sendAction("draw-offer"),
    answerDraw: (accept: boolean) => sendAction("draw-answer", { accept }),
  };
}
