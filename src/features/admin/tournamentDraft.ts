/**
 * The tournament form's rules, in one place and with no imports, so the panel and the tests agree.
 *
 * The database enforces the same rules again (create_tournament and update_tournament). This is the
 * cheap first check that keeps an obviously wrong form from making a round trip.
 */

export type TournamentDraftLike = {
  name: string;
  startsAt: string;
  maxPlayers: number;
  rounds: number;
  format: string;
  timeControl: string;
  description: string;
};

export type TournamentDraftProblem =
  | "admin.tourNameShort"
  | "admin.tourStartsPast"
  | "admin.tourPlayersRange"
  | "admin.tourRoundsRange"
  | "admin.tourKnockoutPower"
  | "admin.tourTimeRequired"
  | null;

/**
 * Exactly the formats the database accepts (create_tournament and update_tournament both check this
 * list). The panel renders its select from here so the two cannot drift again: the form used to offer
 * "arena", which no function accepts, and hid round_robin and friendly, which it does.
 */
export const TOURNAMENT_FORMATS = ["swiss", "round_robin", "knockout", "friendly"] as const;

function isPowerOfTwo(value: number): boolean {
  return value > 0 && (value & (value - 1)) === 0;
}

/** Null when the draft may be sent, otherwise the message key for the first thing wrong with it. */
export function tournamentDraftProblem(draft: TournamentDraftLike, now: number = Date.now()): TournamentDraftProblem {
  const name = draft.name.trim();
  if (name.length < 3 || name.length > 80) return "admin.tourNameShort";
  if (draft.timeControl.trim() === "") return "admin.tourTimeRequired";
  const players = Number(draft.maxPlayers);
  if (!Number.isFinite(players) || players < 2 || players > 128) return "admin.tourPlayersRange";
  const rounds = Number(draft.rounds);
  if (!Number.isFinite(rounds) || rounds < 1 || rounds > 30) return "admin.tourRoundsRange";
  if (draft.format === "knockout" && !isPowerOfTwo(players)) return "admin.tourKnockoutPower";
  const starts = draft.startsAt ? new Date(draft.startsAt) : null;
  if (!starts || Number.isNaN(starts.getTime()) || starts.getTime() <= now) return "admin.tourStartsPast";
  return null;
}
