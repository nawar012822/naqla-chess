import { Chess } from "chess.js";
import type { GameForSync } from "../../lib/supabase.ts";

/**
 * A finished offline game saved for review (spec 5.4/5.5 + 5.11).
 *
 * An online game gets its public.games row from the server-side review bridge. An offline or
 * computer game has no server event, so the board saves its own row when the game ends: the same
 * table, the same review page, a different source ("local" for both, because the row must never look
 * like an online game). The PGN carries the mode, so a computer game is still recognisable later.
 */

export type OfflineSaveInput = {
  mode: "local" | "computer";
  /** SAN moves in order, as chess.js recorded them. */
  moves: string[];
  result: "1-0" | "0-1" | "1/2-1/2" | "*";
  whiteName: string;
  blackName: string;
  /** "600+0", the same shape the online bridge writes. */
  timeControlLabel: string;
  timeClass: string;
  playedAt: string;
  externalId: string;
};

/** PGN dates are YYYY.MM.DD. */
export function pgnDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "????.??.??";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}.${pad(date.getUTCMonth() + 1)}.${pad(date.getUTCDate())}`;
}

export type OfflinePgnInput = Omit<OfflineSaveInput, "externalId">;

/**
 * The PGN a person actually gets from the play page. chess.js fills every unfilled tag with "?"
 * ("[Event \"?\"]", "[Date \"????.??.??\"]"), which reads as a file list that means nothing, so the
 * board writes the real values: who played, the mode, the time control, the date and the result.
 */
export function offlinePgnOf(input: OfflinePgnInput): string {
  const replay = new Chess();
  for (const san of input.moves) replay.move(san);
  replay.setHeader("Event", input.mode === "computer" ? "NAQLA computer game" : "NAQLA local game");
  replay.setHeader("Site", "naqla-chess-test.pages.dev");
  replay.setHeader("Date", pgnDate(input.playedAt));
  replay.setHeader("Round", "-");
  replay.setHeader("White", input.whiteName);
  replay.setHeader("Black", input.blackName);
  replay.setHeader("Result", input.result);
  replay.setHeader("TimeControl", input.timeControlLabel);
  // A tag of its own, so the mode survives even though both modes share the "local" source.
  replay.setHeader("NAQLAMode", input.mode);
  return replay.pgn({ maxWidth: 80, newline: "\n" });
}

/** The row a finished offline game saves. Throws when the move list cannot be replayed. */
export function offlineGameForSave(input: OfflineSaveInput): GameForSync {
  const pgn = offlinePgnOf(input);
  return {
    source: "local",
    externalId: input.externalId,
    pgn,
    whiteName: input.whiteName,
    blackName: input.blackName,
    result: input.result,
    timeClass: input.timeClass,
    playedAt: input.playedAt,
  };
}

/**
 * A file name that names the game: a second download of another game must not land as a duplicate
 * of "naqla-game.pgn".
 *
 * ASCII only. Chrome refuses a download name with Arabic letters in it and saves the file as
 * "download", which is exactly the case an Arabic player hits, so a non-Latin name falls back to the
 * colour it played and the time of day keeps two games of the same day apart.
 */
export function offlineFileName(input: { playedAt: string; whiteName: string; blackName: string }): string {
  const asciiSlug = (value: string, fallback: string) => {
    const cleaned = value
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return (cleaned.slice(0, 24) || fallback).toLowerCase();
  };
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(input.playedAt) ? input.playedAt : new Date().toISOString();
  const date = iso.slice(0, 10);
  const time = iso.slice(11, 16).replace(":", "");
  return `naqla-${date}-${time}-${asciiSlug(input.whiteName, "white")}-vs-${asciiSlug(input.blackName, "black")}.pgn`;
}

/** A fresh id per finished game, so saving twice cannot make a second row for the same game. */
export function offlineExternalId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const PENDING_KEY = "naqla.offline.pending";

type StorageLike = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };

function sessionStore(): StorageLike | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/**
 * A finished game played before signing in. It waits here so the promise on the board ("sign in to
 * save this game for review") is kept when the person comes back signed in, instead of being a label.
 */
export function stashPendingOfflineGame(game: GameForSync, storage: StorageLike | null = sessionStore()): void {
  try {
    storage?.setItem(PENDING_KEY, JSON.stringify(game));
  } catch {
    // A full or blocked storage only costs the save, never the game on screen.
  }
}

export function readPendingOfflineGame(storage: StorageLike | null = sessionStore()): GameForSync | null {
  try {
    const raw = storage?.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameForSync;
    if (!parsed || typeof parsed.pgn !== "string" || parsed.pgn.trim() === "") return null;
    if (parsed.source !== "local" || typeof parsed.externalId !== "string" || parsed.externalId === "") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingOfflineGame(storage: StorageLike | null = sessionStore()): void {
  try {
    storage?.removeItem(PENDING_KEY);
  } catch {
    // Nothing to do: the next read simply finds the old value again.
  }
}
