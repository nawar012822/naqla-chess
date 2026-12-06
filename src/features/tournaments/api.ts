/**
 * Tournaments (commissioning document 5.13).
 *
 * Every rule lives in the database: `create_tournament`, `register_for_tournament`,
 * `withdraw_from_tournament`, `cancel_tournament`, `tournament_list` and `tournament_participants`
 * are security-definer functions, and the tables behind them grant nothing to the browser.
 * This module only calls them and turns their errors into a code the page can translate.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type TournamentFormat = "round_robin" | "swiss" | "knockout" | "friendly";
export type TournamentStatus = "published" | "running" | "finished" | "canceled";
export type TournamentScope = "open" | "upcoming" | "running" | "past" | "mine";
export type EntryStatus = "registered" | "withdrawn" | "removed";

export type TournamentRow = {
  id: string;
  name: string;
  description: string | null;
  format: TournamentFormat;
  time_control: string;
  max_players: number;
  rounds_planned: number;
  registration_opens_at: string;
  starts_at: string;
  status: TournamentStatus;
  cancel_reason: string | null;
  players: number;
  my_entry: EntryStatus | null;
  can_manage: boolean;
  created_at: string;
  visibility?: "public" | "private";
  invite_code?: string | null;
};

export type Participant = {
  user_id: string;
  display_name: string;
  seed: number | null;
  registered_at: string;
};

export type NewTournament = {
  name: string;
  format: TournamentFormat;
  timeControl: string;
  maxPlayers: number;
  startsAt: string;
  rounds?: number;
  description?: string;
  registrationOpensAt?: string;
  visibility?: "public" | "private";
};

export type TournamentErrorCode =
  | "notSignedIn"
  | "forbidden"
  | "suspended"
  | "full"
  | "closed"
  | "notOpen"
  | "started"
  | "notRegistered"
  | "removed"
  | "invalid"
  | "failed";

/**
 * The functions raise messages meant to be read by a person; the page needs a stable code.
 * Matching on the message keeps the database free of UI keys while staying testable.
 */
export function tournamentErrorCode(message: string): TournamentErrorCode {
  const text = message.toLowerCase();
  if (text.includes("sign in first")) return "notSignedIn";
  if (text.includes("permission denied")) return "notSignedIn";
  if (text.includes("suspended")) return "suspended";
  if (text.includes("only the owner and admins")) return "forbidden";
  if (text.includes("only the organizer")) return "forbidden";
  if (text.includes("removed this entry")) return "removed";
  if (text.includes("tournament is full")) return "full";
  if (text.includes("registration is closed")) return "closed";
  if (text.includes("has not opened yet")) return "notOpen";
  if (text.includes("has started")) return "started";
  if (text.includes("not registered")) return "notRegistered";
  if (text.includes("already closed")) return "closed";
  if (text.includes("no such tournament")) return "invalid";
  if (text.includes("knockout needs")) return "invalid";
  if (text.includes("must be") || text.includes("is required") || text.includes("unknown format")) return "invalid";
  return "failed";
}

type RpcError = { message?: string } | null;

function fail(error: RpcError): { ok: false; code: TournamentErrorCode } {
  return { ok: false, code: tournamentErrorCode(String(error?.message ?? "")) };
}

/** Starts every published tournament whose start time has arrived, then returns what it started. */
export async function startDueTournaments(): Promise<{ ok: true; count: number } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("start_due_tournaments");
  if (error) return fail(error);
  return { ok: true, count: Number((data as { count?: number } | null)?.count ?? 0) };
}

export async function listTournaments(scope: TournamentScope): Promise<{ ok: true; rows: TournamentRow[] } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("tournament_list", { p_scope: scope });
  if (error) return fail(error);
  return { ok: true, rows: ((data ?? []) as TournamentRow[]).map((row) => ({ ...row, players: Number(row.players ?? 0) })) };
}

export async function listParticipants(tournamentId: string): Promise<{ ok: true; rows: Participant[] } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("tournament_participants", { p_tournament_id: tournamentId });
  if (error) return fail(error);
  return { ok: true, rows: (data ?? []) as Participant[] };
}

export async function createTournament(input: NewTournament): Promise<{ ok: true; id: string; inviteCode: string | null } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("create_tournament", {
    p_name: input.name.trim(),
    p_format: input.format,
    p_time_control: input.timeControl.trim(),
    p_max_players: input.maxPlayers,
    p_starts_at: input.startsAt,
    p_rounds: input.rounds ?? null,
    p_description: input.description?.trim() || null,
    p_registration_opens_at: input.registrationOpensAt ?? null,
    p_visibility: input.visibility ?? "public",
  });
  if (error) return fail(error);
  const row = data as { id?: string; invite_code?: string | null } | null;
  return row?.id ? { ok: true, id: row.id, inviteCode: row.invite_code ?? null } : { ok: false, code: "failed" };
}

/** Redeeming a private tournament's code registers the caller, then the tournament becomes visible. */
export async function joinTournamentByCode(code: string): Promise<{ ok: true; id: string } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("join_tournament_by_code", { p_code: code.trim() });
  if (error) {
    if (error.code === "P0002") return { ok: false, code: "closed" };
    return fail(error);
  }
  return data ? { ok: true, id: data as string } : { ok: false, code: "failed" };
}

/** Invites the organizer's friends to this tournament; each one gets a notification. */
export async function inviteFriendsToTournament(tournamentId: string): Promise<{ ok: true; invited: number; alreadyIn: number } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("invite_friends_to_tournament", { p_tournament_id: tournamentId });
  if (error) return fail(error);
  const row = data as { invited?: number; already_in?: number } | null;
  return { ok: true, invited: Number(row?.invited ?? 0), alreadyIn: Number(row?.already_in ?? 0) };
}

export async function registerForTournament(tournamentId: string): Promise<{ ok: true; changed: boolean } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("register_for_tournament", { p_tournament_id: tournamentId });
  if (error) return fail(error);
  const changed = Boolean((data as { changed?: boolean } | null)?.changed);
  return { ok: true, changed };
}

export async function withdrawFromTournament(tournamentId: string): Promise<{ ok: true } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("withdraw_from_tournament", { p_tournament_id: tournamentId });
  if (error) return fail(error);
  return { ok: true };
}

export async function cancelTournament(tournamentId: string, reason?: string): Promise<{ ok: true } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("cancel_tournament", { p_tournament_id: tournamentId, p_reason: reason ?? null });
  if (error) return fail(error);
  return { ok: true };
}

/** A registration button's state, decided from the row the database returned, not from guesses. */
export function registrationState(row: TournamentRow, signedIn: boolean): "signIn" | "registered" | "full" | "closed" | "notOpen" | "open" | "removed" {
  if (row.status !== "published") return "closed";
  if (row.my_entry === "registered") return "registered";
  if (row.my_entry === "removed") return "removed";
  const now = Date.now();
  if (now < new Date(row.registration_opens_at).getTime()) return "notOpen";
  if (row.players >= row.max_players) return "full";
  if (!signedIn) return "signIn";
  return "open";
}

// ---------------------------------------------------------------------------
// Part 2: rounds, pairings, results and standings, all from `tournament_detail`.
// ---------------------------------------------------------------------------

export type Pairing = {
  id: string;
  board_no: number;
  white_id: string | null;
  black_id: string | null;
  white_name: string | null;
  black_name: string | null;
  result: "1-0" | "0-1" | "1/2-1/2" | null;
  result_status: "pending" | "reported" | "confirmed";
  reported_by: string | null;
  confirmed_by: string | null;
  /** The board this pairing is played on, once someone opens it. */
  game_id: string | null;
  game_status: "waiting" | "active" | "finished" | "aborted" | null;
};

export type Round = { id: string; round_no: number; status: "running" | "finished"; pairings: Pairing[] };

export type Standing = {
  user_id: string;
  display_name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  buchholz: number;
  rank: number;
  /** True only when the tournament is finished and every pairing has a confirmed result. */
  is_champion: boolean;
  /** Knockout only: won at least one confirmed pairing, so advanced past a round. */
  is_qualified: boolean;
};

export type TournamentDetail = {
  tournament: Omit<TournamentRow, "created_at">;
  rounds: Round[];
  standings: Standing[];
};

export async function getTournamentDetail(id: string): Promise<{ ok: true; detail: TournamentDetail } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("tournament_detail", { p_tournament_id: id });
  if (error) return fail(error);
  if (!data) return { ok: false, code: "invalid" };
  return { ok: true, detail: data as TournamentDetail };
}

type SimpleResult = { ok: true } | { ok: false; code: TournamentErrorCode };

async function callTournamentRpc(fn: string, args: Record<string, unknown>): Promise<SimpleResult> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc(fn, args);
  if (error) return fail(error);
  return { ok: true };
}

export const startTournament = (id: string) => callTournamentRpc("start_tournament", { p_tournament_id: id });
export const generateRound = (id: string) => callTournamentRpc("generate_round", { p_tournament_id: id });
export const finishTournament = (id: string) => callTournamentRpc("finish_tournament", { p_tournament_id: id });
export const confirmResult = (pairingId: string) => callTournamentRpc("confirm_result", { p_pairing_id: pairingId });
/** Opens the board for a pairing and returns the game id, reusing one that is already open. */
export async function startPairingGame(pairingId: string): Promise<{ ok: true; gameId: string } | { ok: false; code: TournamentErrorCode }> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("start_pairing_game", { p_pairing_id: pairingId });
  if (error) return fail(error);
  if (typeof data !== "string") return { ok: false, code: "failed" };
  return { ok: true, gameId: data };
}

export const reportResult = (pairingId: string, result: "1-0" | "0-1" | "1/2-1/2") =>
  callTournamentRpc("report_result", { p_pairing_id: pairingId, p_result: result });

/** What a player can do with a game: report it, confirm the opponent's report, or nothing. */
export function pairingAction(pairing: Pairing, userId: string | null, canManage: boolean): "report" | "confirm" | "wait" | "done" | "none" {
  if (!pairing.white_id || !pairing.black_id) return "done";
  if (pairing.result_status === "confirmed") return "done";
  const mine = userId !== null && (pairing.white_id === userId || pairing.black_id === userId);
  if (pairing.result_status === "reported") {
    if (canManage) return "confirm";
    if (!mine) return "none";
    return pairing.reported_by === userId ? "wait" : "confirm";
  }
  if (canManage) return "report";
  return mine ? "report" : "none";
}

/** The result a player records when they say they won, lost or drew, given their colour. */
export function resultFor(claim: "win" | "loss" | "draw", isWhite: boolean): "1-0" | "0-1" | "1/2-1/2" {
  if (claim === "draw") return "1/2-1/2";
  if (claim === "win") return isWhite ? "1-0" : "0-1";
  return isWhite ? "0-1" : "1-0";
}
