/**
 * Badges for the profile page (spec 5.14: الشارات).
 *
 * Every badge is derived from a stored row the reader can re-check; nothing here is invented and
 * there is no badges table. computeBadges is the single swap point: when an Accounts-owned badges
 * table lands, only this file changes and the component keeps working.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type Badge = { code: string; icon: string; label?: string };
export type AchievementBadge = { code: string; icon: string };

export type BadgeInputs = {
  /** Saved games the player owns (public.games, hidden ones excluded by the table's own policy). */
  games: number;
  /** Finished online games the player won (public.online_games: result 1-0 as white, 0-1 as black). */
  wins: number;
  /** Highest rating across the player's categories (public.user_ratings.rating). */
  maxRating: number;
  /** Categories with at least one rated game (public.user_ratings.games > 0). */
  categories: string[];
  /** Tournament entries not removed by the organiser (public.tournament_entries). */
  tournaments: number;
  /** Earned achievements (public.user_achievements joined to public.achievements.icon). */
  achievements: AchievementBadge[];
};

const ALL_THREE = ["bullet", "blitz", "rapid"];

export function computeBadges(input: BadgeInputs): Badge[] {
  const badges: Badge[] = [];
  // First rating: one rated game in any category.
  if (input.maxRating > 0) badges.push({ code: "firstRated", icon: "◆" });
  // Volume: 10, 50 and 100 saved games.
  if (input.games >= 10) badges.push({ code: "games10", icon: "10" });
  if (input.games >= 50) badges.push({ code: "games50", icon: "50" });
  if (input.games >= 100) badges.push({ code: "games100", icon: "100" });
  // Rating milestones: 1200, 1500 and 1800 in any category.
  if (input.maxRating >= 1200) badges.push({ code: "rating1200", icon: "↑" });
  if (input.maxRating >= 1500) badges.push({ code: "rating1500", icon: "↑↑" });
  if (input.maxRating >= 1800) badges.push({ code: "rating1800", icon: "★" });
  // First win: only counted from a finished online game whose result names the player's side.
  if (input.wins > 0) badges.push({ code: "firstWin", icon: "✦" });
  // Played all three fast categories, each with a real rated game.
  if (ALL_THREE.every((category) => input.categories.includes(category))) badges.push({ code: "allCategories", icon: "◈" });
  // Tournament record: a first entry, then three.
  if (input.tournaments >= 1) badges.push({ code: "firstTournament", icon: "⚑" });
  if (input.tournaments >= 3) badges.push({ code: "tournaments3", icon: "⚑⚑" });
  // Earned achievements ride along with their own icon; the panel still owns the full list.
  for (const achievement of input.achievements) badges.push({ code: achievement.code, icon: achievement.icon || "★", label: achievement.code });
  return badges;
}

export async function loadBadges(userId: string): Promise<Badge[]> {
  const client = await supabaseClient();
  if (!client) return [];
  const [games, online, ratings, entries, earned] = await Promise.all([
    client.from("games").select("id", { count: "exact", head: true }).eq("owner_id", userId),
    client.from("online_games").select("white_id, black_id, result").or(`white_id.eq.${userId},black_id.eq.${userId}`).limit(500),
    client.from("user_ratings").select("category, rating, games").eq("user_id", userId),
    client.from("tournament_entries").select("tournament_id").eq("user_id", userId).neq("status", "removed"),
    client.from("user_achievements").select("code, achievements(icon)").eq("user_id", userId).limit(50),
  ]);
  if (games.error || online.error || ratings.error || entries.error || earned.error) return [];

  const rows = (online.data ?? []) as { white_id: string | null; black_id: string | null; result: string | null }[];
  const wins = rows.filter((row) => (row.white_id === userId && row.result === "1-0") || (row.black_id === userId && row.result === "0-1")).length;
  const ratingRows = (ratings.data ?? []) as { category: string; rating: number; games: number }[];
  const earnedRows = (earned.data ?? []) as unknown as { code: string; achievements: { icon: string | null } | { icon: string | null }[] | null }[];
  const achievements = earnedRows.map((row) => {
    const joined = Array.isArray(row.achievements) ? row.achievements[0] : row.achievements;
    return { code: row.code, icon: joined?.icon ?? "" };
  });

  return computeBadges({
    games: games.count ?? 0,
    wins,
    maxRating: ratingRows.reduce((best, row) => Math.max(best, Number(row.rating) || 0), 0),
    categories: ratingRows.filter((row) => Number(row.games) > 0).map((row) => row.category),
    tournaments: (entries.data ?? []).length,
    achievements,
  });
}
