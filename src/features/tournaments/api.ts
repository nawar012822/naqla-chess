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
export type TournamentScope = "open" | "upcoming" | "running" | "past";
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

export async function createTournament(input: NewTournament): Promise<{ ok: true; id: string } | { ok: false; code: TournamentErrorCode }> {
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
  });
  if (error) return fail(error);
  const id = (data as { id?: string } | null)?.id;
  return id ? { ok: true, id } : { ok: false, code: "failed" };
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
  if (now >= new Date(row.starts_at).getTime()) return "closed";
  if (row.players >= row.max_players) return "full";
  if (!signedIn) return "signIn";
  return "open";
}
