import { useEffect, useState } from "react";
import { Link } from "../lib/router.tsx";
import { isolate } from "../lib/bidi.ts";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import { gamesCountText } from "../features/profile/counts.ts";
import { supabaseClient } from "../lib/supabase.ts";
import {
  bestRatings,
  gameRecord,
  gamesInProgress,
  opponentId,
  orderRatings,
  outcomeFor,
  recentGames,
  trainingPlan,
  type DashboardGameRow,
  type DashboardHistoryRow,
  type DashboardRatingRow,
  type DashboardReviewRow,
} from "../features/account/dashboard.ts";

type ChallengeRow = { id: string; challenger_id: string; opponent_id: string; time_category: string; rated: boolean; status: string; created_at: string };
type TournamentRow = { tournament_id: string; status: string; tournaments: { name: string; starts_at: string | null; status: string | null } | null };

type DashboardData = {
  ratings: DashboardRatingRow[];
  history: DashboardHistoryRow[];
  games: DashboardGameRow[];
  challenges: ChallengeRow[];
  tournaments: TournamentRow[];
  reviews: DashboardReviewRow[];
  names: Record<string, string>;
};

const TOURNAMENT_STATUS: Record<string, "tournaments.status.published" | "tournaments.status.running" | "tournaments.status.finished" | "tournaments.status.canceled"> = {
  published: "tournaments.status.published",
  running: "tournaments.status.running",
  finished: "tournaments.status.finished",
  canceled: "tournaments.status.canceled",
};

const CATEGORY_LABEL: Record<string, "online.bullet" | "online.blitz" | "online.rapid" | "online.classical"> = {
  bullet: "online.bullet",
  blitz: "online.blitz",
  rapid: "online.rapid",
  classical: "online.classical",
};

async function loadDashboard(userId: string): Promise<DashboardData | null> {
  const client = await supabaseClient();
  if (!client) return null;
  // Opening the dashboard finishes any of this player's games whose clock has run out, so a dead
  // game is closed by looking at it and never lingers as an active row (spec 5.6).
  await client.rpc("settle_my_expired_online_games").then(() => null, () => null);
  const [ratings, history, games, challenges, tournaments, reviews] = await Promise.all([
    client.from("user_ratings").select("category, rating, games").eq("user_id", userId),
    client.from("rating_history").select("category, rating_after").eq("user_id", userId).limit(1000),
    client
      .from("online_games")
      .select("id, white_id, black_id, status, result, rated, time_category, created_at, ended_at")
      .or(`white_id.eq.${userId},black_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(300),
    client
      .from("game_challenges")
      .select("id, challenger_id, opponent_id, time_category, rated, status, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20),
    client.from("tournament_entries").select("tournament_id, status, tournaments(name, starts_at, status)").eq("user_id", userId).neq("status", "removed"),
    client.from("reviews").select("id, game_id, blunders, mistakes, created_at").eq("owner_id", userId).order("created_at", { ascending: false }).limit(20),
  ]);
  if (ratings.error || history.error || games.error || challenges.error || tournaments.error || reviews.error) return null;
  const gameRows = (games.data ?? []) as unknown as DashboardGameRow[];
  const challengeRows = (challenges.data ?? []) as unknown as ChallengeRow[];
  const ids = new Set<string>();
  for (const game of gameRows) {
    const other = opponentId(userId, game);
    if (other) ids.add(other);
  }
  for (const row of challengeRows) {
    ids.add(row.challenger_id === userId ? row.opponent_id : row.challenger_id);
  }
  const names: Record<string, string> = {};
  if (ids.size > 0) {
    const { data } = await client.from("public_profiles").select("id, display_name, handle").in("id", [...ids]);
    for (const row of (data ?? []) as { id: string; display_name: string | null; handle: string | null }[]) {
      names[row.id] = row.display_name?.trim() || (row.handle ? "@" + row.handle : "");
    }
  }
  return {
    ratings: (ratings.data ?? []) as unknown as DashboardRatingRow[],
    history: (history.data ?? []) as unknown as DashboardHistoryRow[],
    games: gameRows,
    challenges: challengeRows,
    tournaments: (tournaments.data ?? []) as unknown as TournamentRow[],
    reviews: (reviews.data ?? []) as unknown as DashboardReviewRow[],
    names,
  };
}

/** Spec 5.3: ratings, record, best rating, recent and running games, challenges and tournaments, all from stored rows. */
export function PlayerDashboard({ userId }: { userId: string }) {
  const { t, locale } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    loadDashboard(userId)
      .then((next) => {
        if (cancelled) return;
        if (next) {
          setData(next);
          setState("ready");
        } else setState("error");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (state === "loading") return null;
  if (state === "error" || !data) {
    return (
      <section className="public-games dashboard-panel" aria-labelledby="dash-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.games")}</span>
            <h2 id="dash-title">{t("dash.title")}</h2>
          </div>
        </div>
        <p className="panel-empty" role="alert">{t("dash.error")}</p>
      </section>
    );
  }

  const record = gameRecord(userId, data.games);
  const best = bestRatings(data.ratings, data.history);
  const ratings = orderRatings(data.ratings);
  const recent = recentGames(userId, data.games);
  const running = gamesInProgress(userId, data.games);
  const nameOf = (id: string | null) => (id && data.names[id]) || t("dash.player");
  const categoryName = (category: string) => (CATEGORY_LABEL[category] ? t(CATEGORY_LABEL[category]) : category);
  const sent = data.challenges.filter((row) => row.challenger_id === userId);
  const received = data.challenges.filter((row) => row.opponent_id === userId);
  const outcomeLabel = { win: t("dash.win"), loss: t("dash.loss"), draw: t("dash.draw") };
  const plan = trainingPlan(data.reviews);

  return (
    <>
      <section className="public-games dashboard-panel" aria-labelledby="dash-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.games")}</span>
            <h2 id="dash-title">{t("dash.title")}</h2>
          </div>
        </div>
        <div className="profile-stats">
          <div className="profile-stat"><strong>{record.played}</strong><span>{t("dash.played")}</span></div>
          <div className="profile-stat"><strong>{record.wins}</strong><span>{t("dash.wins")}</span></div>
          <div className="profile-stat"><strong>{record.losses}</strong><span>{t("dash.losses")}</span></div>
          <div className="profile-stat"><strong>{record.draws}</strong><span>{t("dash.draws")}</span></div>
        </div>

        <h3 className="dashboard-sub">{t("dash.ratings")}</h3>
        {ratings.length === 0 ? (
          <p className="panel-empty">{t("dash.noRatings")}</p>
        ) : (
          <ul className="rating-grid">
            {ratings.map((row) => (
              <li key={row.category}>
                <span>{categoryName(row.category)}</span>
                <strong>{Math.round(Number(row.rating))}</strong>
                <small>{t("dash.best", { rating: Math.round(best[row.category] ?? Number(row.rating)) })} · {gamesCountText(t, locale, Number(row.games))}</small>
              </li>
            ))}
          </ul>
        )}

        <h3 className="dashboard-sub">{t("dash.running")}</h3>
        {running.length === 0 ? (
          <p className="panel-empty">{t("dash.noRunning")}</p>
        ) : (
          <ul className="public-game-list">
            {running.map((game) => (
              <li key={game.id}>
                <strong>{t("dash.vs", { name: isolate(nameOf(opponentId(userId, game))) })}</strong>
                <span className="public-game-meta">
                  {categoryName(game.time_category)} · <Link to={`/play/online/${game.id}`}>{t("dash.open")}</Link>
                </span>
              </li>
            ))}
          </ul>
        )}

        <h3 className="dashboard-sub">{t("dash.recent")}</h3>
        {recent.length === 0 ? (
          <p className="panel-empty">{t("dash.noRecent")}</p>
        ) : (
          <ul className="public-game-list">
            {recent.map((game) => {
              const outcome = outcomeFor(userId, game);
              return (
                <li key={game.id}>
                  {/* The row opens the game itself, so a finished game is reachable from the player's
                      own history and its review entry is one click away, not a URL they must know. */}
                  <Link className="public-game-link" to={`/play/online/${game.id}`}>
                    <strong>{t("dash.vs", { name: nameOf(opponentId(userId, game)) })}</strong>
                    <span className="public-game-meta">
                      {outcome ? outcomeLabel[outcome] : ""} · {categoryName(game.time_category)}
                      {game.ended_at ? " · " + formatDate(locale, new Date(game.ended_at)) : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="public-games dashboard-panel" aria-labelledby="dash-training-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">NAQLA / TRAINING</span>
            <h2 id="dash-training-title">{t("dash.training")}</h2>
          </div>
          <Link className="secondary-button" to="/coach">{t("dash.toCoach")}</Link>
        </div>
        {plan.reviews === 0 ? (
          <p className="panel-empty">{t("dash.trainingEmpty")}</p>
        ) : (
          <ul className="public-game-list">
            <li>
              <span className="public-game-meta">
                {t("dash.trainingSummary", { reviews: plan.reviews, blunders: plan.blunders, mistakes: plan.mistakes })}
              </span>
            </li>
            {plan.weakest && (
              <li>
                <Link to={`/analysis?game=${plan.weakest.gameId}`}>{t("dash.trainingReview")}</Link>
              </li>
            )}
            <li>
              <Link to="/puzzles">{t("dash.trainingPuzzles")}</Link>
            </li>
          </ul>
        )}
      </section>

      <section className="public-games dashboard-panel" aria-labelledby="dash-challenges-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.challenges")}</span>
            <h2 id="dash-challenges-title">{t("dash.challenges")}</h2>
          </div>
          <Link className="secondary-button" to="/friends">{t("dash.toFriends")}</Link>
        </div>
        {data.challenges.length === 0 ? (
          <p className="panel-empty">{t("dash.noChallenges")}</p>
        ) : (
          <ul className="public-game-list">
            {received.map((row) => (
              <li key={row.id}>
                <strong>{t("dash.fromName", { name: nameOf(row.challenger_id) })}</strong>
                <span className="public-game-meta">{t("dash.received")} · {categoryName(row.time_category)}</span>
              </li>
            ))}
            {sent.map((row) => (
              <li key={row.id}>
                <strong>{t("dash.toName", { name: nameOf(row.opponent_id) })}</strong>
                <span className="public-game-meta">{t("dash.sent")} · {categoryName(row.time_category)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="public-games dashboard-panel" aria-labelledby="dash-tournaments-title">
        <div className="card-heading">
          <div>
            <span className="card-kicker">{t("kicker.tournaments")}</span>
            <h2 id="dash-tournaments-title">{t("dash.tournaments")}</h2>
          </div>
          <Link className="secondary-button" to="/tournaments">{t("dash.toTournaments")}</Link>
        </div>
        {data.tournaments.filter((row) => row.tournaments).length === 0 ? (
          <p className="panel-empty">{t("dash.noTournaments")}</p>
        ) : (
          <ul className="public-game-list">
            {data.tournaments
              .filter((row) => row.tournaments)
              .map((row) => (
                <li key={row.tournament_id}>
                  <strong>{row.tournaments?.name}</strong>
                  <span className="public-game-meta">
                    {row.tournaments?.starts_at ? formatDate(locale, new Date(row.tournaments.starts_at)) : ""}
                    {row.tournaments?.status && TOURNAMENT_STATUS[row.tournaments.status] ? " · " + t(TOURNAMENT_STATUS[row.tournaments.status]) : ""}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>
    </>
  );
}
