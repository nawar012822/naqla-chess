/**
 * Chess.com public API client.
 *
 * Uses the published data API (https://www.chess.com/news/view/published-data-api).
 * No account, no API key and no cost. Only the username leaves the device, and the
 * monthly archives are cached locally so a second visit does not hit their servers.
 */

export type ChessComColour = "w" | "b";
export type ChessComResult = "win" | "loss" | "draw" | "unknown";
export type ChessComErrorCode =
  | "invalidUsername"
  | "notFound"
  | "rateLimited"
  | "blocked"
  | "network"
  | "server";

export type ChessComSide = {
  username: string;
  rating?: number;
  /** Chess.com's own result word: win, checkmated, agreed, timeout, resigned, ... */
  result?: string;
};

export type ChessComGame = {
  url: string;
  pgn: string;
  timeClass: string;
  timeControl: string;
  rated: boolean;
  /** Unix seconds. */
  endTime: number;
  white: ChessComSide;
  black: ChessComSide;
  eco?: string;
};

export type ChessComMonth = { year: number; month: number; url: string };

export type ChessComGameSummary = {
  url: string;
  opponent: ChessComSide;
  colour: ChessComColour | null;
  result: ChessComResult;
  timeClass: string;
  rated: boolean;
  endTime: number;
  eco?: string;
};

export class ChessComError extends Error {
  readonly code: ChessComErrorCode;

  constructor(code: ChessComErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "ChessComError";
  }
}

const USERNAME_PATTERN = /^[a-z0-9_-]{2,30}$/;

export const API_ROOT = "https://api.chess.com/pub";

/** Chess.com usernames are case-insensitive; reject anything that cannot be one before calling out. */
export function normalizeUsername(raw: string): string | null {
  const cleaned = raw.trim().replace(/^@/, "").toLowerCase();
  return USERNAME_PATTERN.test(cleaned) ? cleaned : null;
}

export function archivesUrl(username: string): string {
  return `${API_ROOT}/player/${encodeURIComponent(username)}/games/archives`;
}

export function monthUrl(username: string, year: number, month: number): string {
  return `${API_ROOT}/player/${encodeURIComponent(username)}/games/${year}/${String(month).padStart(2, "0")}`;
}

/** Months newest first, so callers can ask for "the last N" without re-sorting. */
export function parseArchives(payload: unknown): ChessComMonth[] {
  const archives = (payload as { archives?: unknown } | null)?.archives;
  if (!Array.isArray(archives)) return [];
  const months: ChessComMonth[] = [];
  for (const entry of archives) {
    if (typeof entry !== "string") continue;
    const match = /\/games\/(\d{4})\/(\d{2})$/.exec(entry);
    if (!match) continue;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) continue;
    months.push({ year, month, url: entry });
  }
  return months.sort((a, b) => b.year - a.year || b.month - a.month);
}

/** Standard chess only: variants (chess960, bughouse, ...) are skipped because the coach assumes standard rules. */
export function parseMonth(payload: unknown): ChessComGame[] {
  const games = (payload as { games?: unknown } | null)?.games;
  if (!Array.isArray(games)) return [];
  const parsed: ChessComGame[] = [];
  for (const entry of games) {
    const game = toGame(entry);
    if (game) parsed.push(game);
  }
  return parsed.sort((a, b) => b.endTime - a.endTime);
}

function toGame(entry: unknown): ChessComGame | null {
  if (!entry || typeof entry !== "object") return null;
  const record = entry as Record<string, unknown>;
  if (typeof record.rules === "string" && record.rules !== "chess") return null;
  const pgn = typeof record.pgn === "string" ? record.pgn : "";
  if (!pgn.trim()) return null;
  const white = toSide(record.white);
  const black = toSide(record.black);
  if (!white || !black) return null;
  return {
    url: typeof record.url === "string" ? record.url : "",
    pgn,
    timeClass: typeof record.time_class === "string" ? record.time_class : "unknown",
    timeControl: typeof record.time_control === "string" ? record.time_control : "",
    rated: record.rated === true,
    endTime: typeof record.end_time === "number" ? record.end_time : 0,
    white,
    black,
    eco: typeof record.eco === "string" && record.eco.length <= 12 ? record.eco : undefined,
  };
}

function toSide(entry: unknown): ChessComSide | null {
  if (!entry || typeof entry !== "object") return null;
  const record = entry as Record<string, unknown>;
  if (typeof record.username !== "string" || record.username.length === 0) return null;
  return {
    username: record.username,
    rating: typeof record.rating === "number" ? record.rating : undefined,
    result: typeof record.result === "string" ? record.result : undefined,
  };
}

export function colourFor(game: ChessComGame, username: string): ChessComColour | null {
  const wanted = username.trim().toLowerCase();
  if (game.white.username.toLowerCase() === wanted) return "w";
  if (game.black.username.toLowerCase() === wanted) return "b";
  return null;
}

const DRAW_RESULTS = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);
const LOSS_RESULTS = new Set(["checkmated", "timeout", "resigned", "lose", "abandoned", "bughousepartnerlose"]);

export function resultFor(game: ChessComGame, username: string): ChessComResult {
  const colour = colourFor(game, username);
  if (!colour) return "unknown";
  const word = (colour === "w" ? game.white : game.black).result ?? "";
  if (word === "win") return "win";
  if (DRAW_RESULTS.has(word)) return "draw";
  if (LOSS_RESULTS.has(word)) return "loss";
  return "unknown";
}

export function summarize(game: ChessComGame, username: string): ChessComGameSummary {
  const colour = colourFor(game, username);
  return {
    url: game.url,
    opponent: colour === "w" ? game.black : game.white,
    colour,
    result: resultFor(game, username),
    timeClass: game.timeClass,
    rated: game.rated,
    endTime: game.endTime,
    eco: game.eco,
  };
}

export function errorForStatus(status: number): ChessComErrorCode {
  if (status === 404) return "notFound";
  if (status === 429) return "rateLimited";
  if (status === 403) return "blocked";
  return "server";
}

export type CacheStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

type CachedEntry<T> = { savedAt: number; value: T };

export const CACHE_PREFIX = "naqla-chesscom-v1";
export const CACHE_TTL_MS = {
  archives: 6 * 60 * 60 * 1000,
  pastMonth: 24 * 60 * 60 * 1000,
  currentMonth: 15 * 60 * 1000,
};

export function archivesCacheKey(username: string): string {
  return `${CACHE_PREFIX}:archives:${username}`;
}

export function monthCacheKey(username: string, month: ChessComMonth): string {
  return `${CACHE_PREFIX}:month:${username}:${month.year}-${String(month.month).padStart(2, "0")}`;
}

export function ttlForMonth(month: ChessComMonth, now: Date = new Date()): number {
  const isCurrent = now.getUTCFullYear() === month.year && now.getUTCMonth() + 1 === month.month;
  return isCurrent ? CACHE_TTL_MS.currentMonth : CACHE_TTL_MS.pastMonth;
}

export function readCache<T>(store: CacheStore, key: string, maxAgeMs: number, now: number = Date.now()): T | null {
  let raw: string | null = null;
  try {
    raw = store.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw) as CachedEntry<T>;
    if (typeof entry?.savedAt !== "number") return null;
    if (now - entry.savedAt > maxAgeMs) return null;
    return entry.value;
  } catch {
    return null;
  }
}

export function writeCache<T>(store: CacheStore, key: string, value: T, now: number = Date.now()): void {
  try {
    store.setItem(key, JSON.stringify({ savedAt: now, value } satisfies CachedEntry<T>));
  } catch {
    // A full or blocked storage is not worth failing the import over.
  }
}

export type ChessComOptions = {
  fetchImpl?: typeof fetch;
  /** Pass null to bypass the cache, or a fake store in tests. */
  store?: CacheStore | null;
  now?: () => number;
};

function defaultStore(): CacheStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, { headers: { Accept: "application/json" } });
  } catch {
    throw new ChessComError("network", `Could not reach ${url}`);
  }
  if (!response.ok) {
    throw new ChessComError(errorForStatus(response.status), `${url} returned ${response.status}`);
  }
  try {
    return await response.json();
  } catch {
    throw new ChessComError("server", `${url} did not return JSON`);
  }
}

export async function fetchArchives(username: string, options: ChessComOptions = {}): Promise<ChessComMonth[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const store = options.store === undefined ? defaultStore() : options.store;
  const now = options.now ?? Date.now;
  const key = archivesCacheKey(username);
  if (store) {
    const cached = readCache<ChessComMonth[]>(store, key, CACHE_TTL_MS.archives, now());
    if (cached && cached.length > 0) return cached;
  }
  const months = parseArchives(await getJson(archivesUrl(username), fetchImpl));
  if (store && months.length > 0) writeCache(store, key, months, now());
  return months;
}

export async function fetchMonth(username: string, month: ChessComMonth, options: ChessComOptions = {}): Promise<ChessComGame[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const store = options.store === undefined ? defaultStore() : options.store;
  const now = options.now ?? Date.now;
  const key = monthCacheKey(username, month);
  if (store) {
    const cached = readCache<ChessComGame[]>(store, key, ttlForMonth(month), now());
    if (cached) return cached;
  }
  const games = parseMonth(await getJson(monthUrl(username, month.year, month.month), fetchImpl));
  if (store) writeCache(store, key, games, now());
  return games;
}

/**
 * Newest games across the most recent `months` archives, newest first.
 * Months are fetched one at a time on purpose: a burst of parallel requests is what
 * gets a public API to rate-limit a client.
 */
export async function fetchRecentGames(
  username: string,
  { months = 3, maxGames = 24, ...options }: ChessComOptions & { months?: number; maxGames?: number } = {},
): Promise<ChessComGame[]> {
  const archives = await fetchArchives(username, options);
  const collected: ChessComGame[] = [];
  for (const month of archives.slice(0, months)) {
    try {
      collected.push(...(await fetchMonth(username, month, options)));
    } catch (error) {
      // Keep whatever already arrived, but surface a failure when there is nothing to show.
      if (collected.length === 0) throw error;
      break;
    }
    if (collected.length >= maxGames * 2) break;
  }
  return collected.sort((a, b) => b.endTime - a.endTime).slice(0, maxGames);
}
