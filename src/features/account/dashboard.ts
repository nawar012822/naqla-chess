/** Pure rules for the player dashboard. Every number comes from rows the database returned. */

export type DashboardGameRow = {
  id: string;
  white_id: string | null;
  black_id: string | null;
  status: string;
  result: string | null;
  rated: boolean;
  time_category: string;
  created_at: string;
  ended_at: string | null;
};

export type DashboardRatingRow = { category: string; rating: number; games: number };
export type DashboardHistoryRow = { category: string; rating_after: number };

export type GameOutcome = "win" | "loss" | "draw";

export type GameRecord = {
  wins: number;
  losses: number;
  draws: number;
  played: number;
};

/** The player's outcome in a finished game, or null when the game has no result or does not include them. */
export function outcomeFor(userId: string, game: Pick<DashboardGameRow, "white_id" | "black_id" | "result" | "status">): GameOutcome | null {
  if (game.status !== "finished" || !game.result) return null;
  const isWhite = game.white_id === userId;
  const isBlack = game.black_id === userId;
  if (!isWhite && !isBlack) return null;
  if (game.result === "draw") return "draw";
  if (game.result === "white") return isWhite ? "win" : "loss";
  if (game.result === "black") return isBlack ? "win" : "loss";
  return null;
}

export function gameRecord(userId: string, games: DashboardGameRow[]): GameRecord {
  const record: GameRecord = { wins: 0, losses: 0, draws: 0, played: 0 };
  for (const game of games) {
    const outcome = outcomeFor(userId, game);
    if (!outcome) continue;
    record.played += 1;
    if (outcome === "win") record.wins += 1;
    else if (outcome === "loss") record.losses += 1;
    else record.draws += 1;
  }
  return record;
}

/** Most recent finished games first, newest ended_at first. */
export function recentGames(userId: string, games: DashboardGameRow[], limit = 5): DashboardGameRow[] {
  return games
    .filter((game) => outcomeFor(userId, game) !== null)
    .sort((a, b) => Date.parse(b.ended_at ?? b.created_at) - Date.parse(a.ended_at ?? a.created_at))
    .slice(0, limit);
}

export function gamesInProgress(userId: string, games: DashboardGameRow[]): DashboardGameRow[] {
  return games
    .filter((game) => game.status === "active" && (game.white_id === userId || game.black_id === userId))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

export function opponentId(userId: string, game: Pick<DashboardGameRow, "white_id" | "black_id">): string | null {
  if (game.white_id === userId) return game.black_id;
  if (game.black_id === userId) return game.white_id;
  return null;
}

/** The best rating reached per category: the higher of the history and the current rating. */
export function bestRatings(ratings: DashboardRatingRow[], history: DashboardHistoryRow[]): Record<string, number> {
  const best: Record<string, number> = {};
  for (const row of history) {
    const value = Number(row.rating_after);
    if (Number.isFinite(value) && (best[row.category] === undefined || value > best[row.category])) best[row.category] = value;
  }
  for (const row of ratings) {
    const value = Number(row.rating);
    if (Number.isFinite(value) && (best[row.category] === undefined || value > best[row.category])) best[row.category] = value;
  }
  return best;
}

export const RATING_ORDER = ["bullet", "blitz", "rapid", "classical"] as const;

export function orderRatings<T extends { category: string }>(rows: T[]): T[] {
  const rank = (category: string) => {
    const index = (RATING_ORDER as readonly string[]).indexOf(category);
    return index === -1 ? RATING_ORDER.length : index;
  };
  return [...rows].sort((a, b) => rank(a.category) - rank(b.category));
}

export type DashboardReviewRow = {
  id: string;
  game_id: string | null;
  blunders: number | null;
  mistakes: number | null;
  created_at: string;
};

export type TrainingPlan = {
  reviews: number;
  blunders: number;
  mistakes: number;
  /** The reviewed game with the most blunders, which is the one worth looking at again. */
  weakest: { gameId: string; blunders: number } | null;
};

/**
 * Spec 5.3 "suggested training": what the player should work on, taken from their own saved
 * reviews. Nothing here is invented - with no reviews the plan is empty and the panel says so.
 */
export function trainingPlan(reviews: DashboardReviewRow[]): TrainingPlan {
  let blunders = 0;
  let mistakes = 0;
  let weakest: TrainingPlan["weakest"] = null;
  for (const row of reviews) {
    const b = Number(row.blunders ?? 0);
    const m = Number(row.mistakes ?? 0);
    blunders += b;
    mistakes += m;
    if (row.game_id && b > 0 && (!weakest || b > weakest.blunders)) weakest = { gameId: row.game_id, blunders: b };
  }
  return { reviews: reviews.length, blunders, mistakes, weakest };
}
