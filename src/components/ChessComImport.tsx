import { useState, type FormEvent } from "react";
import {
  ChessComError,
  fetchRecentGames,
  normalizeUsername,
  summarize,
  type ChessComErrorCode,
  type ChessComGame,
  type ChessComGameSummary,
} from "../lib/chesscom.ts";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";

const RECENT_MONTHS = 3;
const MAX_GAMES = 24;
const LAST_USERNAME_KEY = "naqla-chesscom-username";

type LoadedGame = { summary: ChessComGameSummary; pgn: string };
type Phase = "idle" | "loading" | "ready" | "error";

const ERROR_KEYS: Record<ChessComErrorCode, MessageKey> = {
  invalidUsername: "import.invalidUsername",
  notFound: "import.notFound",
  rateLimited: "import.rateLimited",
  blocked: "import.blocked",
  network: "import.networkError",
  server: "import.serverError",
};

const TIME_CLASS_KEYS: Record<string, MessageKey> = {
  bullet: "import.bullet",
  blitz: "import.blitz",
  rapid: "import.rapid",
  daily: "import.daily",
};

function readLastUsername(): string {
  try {
    return window.localStorage.getItem(LAST_USERNAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function rememberUsername(username: string) {
  try {
    window.localStorage.setItem(LAST_USERNAME_KEY, username);
  } catch {
    // Remembering the name is a convenience; blocked storage must not break the import.
  }
}

export function ChessComImport({ onImport }: { onImport: (pgn: string, summary: ChessComGameSummary) => void }) {
  const { t, locale } = useI18n();
  const [username, setUsername] = useState(readLastUsername);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorKey, setErrorKey] = useState<MessageKey>("import.networkError");
  const [games, setGames] = useState<LoadedGame[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [chosen, setChosen] = useState("");

  // Latin digits in Arabic too: game dates read better next to ratings and move numbers.
  const dateFormat = { format: (date: Date) => formatDate(locale, date) };

  async function load(event: FormEvent) {
    event.preventDefault();
    const wanted = normalizeUsername(username);
    if (!wanted) {
      setPhase("error");
      setErrorKey("import.invalidUsername");
      return;
    }
    setPhase("loading");
    setGames([]);
    setChosen("");
    try {
      const fetched = await fetchRecentGames(wanted, { months: RECENT_MONTHS, maxGames: MAX_GAMES });
      if (fetched.length === 0) {
        setPhase("error");
        setErrorKey("import.noGames");
        return;
      }
      setGames(fetched.map((game: ChessComGame) => ({ summary: summarize(game, wanted), pgn: game.pgn })));
      setLoadedFor(wanted);
      setPhase("ready");
      rememberUsername(wanted);
    } catch (error) {
      setPhase("error");
      setErrorKey(error instanceof ChessComError ? ERROR_KEYS[error.code] : "import.networkError");
    }
  }

  function pick(game: LoadedGame) {
    setChosen(game.summary.url);
    onImport(game.pgn, game.summary);
  }

  const timeClassLabel = (timeClass: string) => {
    const key = TIME_CLASS_KEYS[timeClass];
    return key ? t(key) : timeClass;
  };

  return (
    <section className="import-panel">
      <div className="import-copy">
        <span className="card-kicker">CHESS.COM / IMPORT</span>
        <h2>{t("import.title")}</h2>
        <p>{t("import.intro")}</p>
      </div>

      <form className="import-form" onSubmit={(event) => void load(event)}>
        <label htmlFor="chesscom-username">{t("import.usernameLabel")}</label>
        <div className="import-row">
          <input
            id="chesscom-username"
            className="import-input"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={t("import.usernamePlaceholder")}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            maxLength={30}
          />
          <button type="submit" className="primary-button" disabled={phase === "loading"}>
            {phase === "loading" ? t("import.loading") : t("import.load")}
          </button>
        </div>
      </form>

      {phase === "error" && (
        <p className="coach-error import-error" role="alert">
          {t(errorKey, { months: RECENT_MONTHS })}
        </p>
      )}

      {phase === "ready" && (
        <div className="import-results">
          <p className="import-summary">{t("import.gamesFound", { count: games.length, months: RECENT_MONTHS, user: loadedFor })}</p>
          <ul className="import-games">
            {games.map((game) => (
              <li className="import-game" key={game.summary.url || `${game.summary.endTime}-${game.summary.opponent.username}`}>
                <div className="import-game-main">
                  {/* Latin name then a dot then digits: both are level 2, so this reads correctly in
                      RTL. Checked 2026-12-06; do not add dir here. */}
                  <strong>
                    {game.summary.opponent.username}
                    {game.summary.opponent.rating ? ` · ${game.summary.opponent.rating}` : ""}
                  </strong>
                  <span className="import-game-meta">
                    {game.summary.endTime > 0 ? dateFormat.format(new Date(game.summary.endTime * 1000)) : "—"}
                    {" · "}
                    {timeClassLabel(game.summary.timeClass)}
                    {" · "}
                    {game.summary.colour === "w" ? t("import.white") : t("import.black")}
                    {" · "}
                    {t(`import.${game.summary.result}` as MessageKey)}
                    {game.summary.rated ? ` · ${t("import.rated")}` : ""}
                  </span>
                </div>
                <button type="button" className="secondary-button" onClick={() => pick(game)} disabled={chosen === game.summary.url}>
                  {chosen === game.summary.url ? t("import.imported") : t("import.analyze")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="coach-note import-privacy">{t("import.privacy")}</p>
    </section>
  );
}
