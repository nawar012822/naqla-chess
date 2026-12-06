import { useCallback, useEffect, useState } from "react";
import { useI18n } from "../../i18n/index.tsx";
import { gamesCountText } from "../../features/profile/counts.ts";
import { Avatar } from "../Avatar.tsx";
import { FriendActionButton } from "./FriendActionButton.tsx";
import { loadPublicAvatars } from "../../lib/supabase.ts";
import { Link } from "../../lib/router.tsx";
import { EmptyState } from "../EmptyState.tsx";
import {
  formatDelta,
  formatRating,
  loadFriendRows,
  loadLeaderboard,
  showsSinglePlayerNote,
  otherSide,
  type LeaderboardPeriod,
  type LeaderboardRow,
  type ProgressRow,
  type RatingCategory,
  filterByBand,
} from "../../features/social/api.ts";

const CATEGORIES: RatingCategory[] = ["bullet", "blitz", "rapid", "classical"];
const PERIODS: LeaderboardPeriod[] = ["now", "week", "month"];
const CATEGORY_KEY = {
  bullet: "social.categoryBullet",
  blitz: "social.categoryBlitz",
  rapid: "social.categoryRapid",
  classical: "social.categoryClassical",
} as const;

type Row = LeaderboardRow | ProgressRow;

function isProgress(row: Row): row is ProgressRow {
  return (row as ProgressRow).delta !== undefined;
}

/** The leaderboard itself (5.7): overall rating, and who gained the most this week or month. */
export function LeaderboardPanel({ signedIn, userId }: { signedIn: boolean; userId: string | null }) {
  const { t, locale } = useI18n();
  const [category, setCategory] = useState<RatingCategory>("rapid");
  const [period, setPeriod] = useState<LeaderboardPeriod>("now");
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [band, setBand] = useState<"all" | "u1200" | "m1200" | "p1600">("all");
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string>>({});

  useEffect(() => {
    const ids = rows.map((row) => row.user_id).filter(Boolean);
    if (ids.length === 0) return;
    let cancelled = false;
    void loadPublicAvatars(ids)
      .then((map) => {
        if (!cancelled) setAvatars(map);
      })
      .catch(() => {
        if (!cancelled) setAvatars({});
      });
    return () => {
      cancelled = true;
    };
  }, [rows]);

  useEffect(() => {
    if (!signedIn || !userId) {
      setFriendIds([]);
      return;
    }
    let cancelled = false;
    void loadFriendRows()
      .then((friends) => {
        if (!cancelled) setFriendIds(friends.map((row) => otherSide(row, userId)));
      })
      .catch(() => {
        if (!cancelled) setFriendIds([]);
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, userId]);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const result = await loadLeaderboard({
        category,
        period,
        friendIds: friendsOnly ? friendIds : undefined,
      });
      setRows(result.rows);
      setState("ready");
    } catch {
      setRows([]);
      setState("error");
    }
  }, [category, period, friendsOnly, friendIds]);

  useEffect(() => {
    void load();
  }, [load]);

  const progressBoard = rows.length > 0 && rows.every((row) => isProgress(row));
  const visible = progressBoard ? rows : filterByBand(rows, band);

  const empty = state === "ready" && visible.length === 0;

  return (
    <div className="social-board">
      <div className="social-filters" role="group" aria-label={t("social.boardTitle")}>
        <div className="chip-row">
          {CATEGORIES.map((value) => (
            <button
              key={value}
              type="button"
              className={value === category ? "chip active" : "chip"}
              aria-pressed={value === category}
              onClick={() => setCategory(value)}
            >
              {t(CATEGORY_KEY[value])}
            </button>
          ))}
        </div>
        <div className="chip-row">
          {PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              className={value === period ? "chip active" : "chip"}
              aria-pressed={value === period}
              onClick={() => setPeriod(value)}
            >
              {t(value === "now" ? "social.boardNow" : value === "week" ? "social.boardWeek" : "social.boardMonth")}
            </button>
          ))}
          {signedIn ? (
            <button
              type="button"
              className={friendsOnly ? "chip active" : "chip"}
              aria-pressed={friendsOnly}
              onClick={() => setFriendsOnly((value) => !value)}
            >
              {t("social.boardFriendsOnly")}
            </button>
          ) : null}
        </div>
        {progressBoard ? null : (
          <div className="chip-row">
            {(["all", "u1200", "m1200", "p1600"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={value === band ? "chip active" : "chip"}
                aria-pressed={value === band}
                onClick={() => setBand(value)}
              >
                {t(value === "all" ? "social.bandAll" : value === "u1200" ? "social.bandUnder" : value === "m1200" ? "social.bandMid" : "social.bandTop")}
              </button>
            ))}
          </div>
        )}
      </div>

      {state === "loading" ? <p className="social-muted" role="status">{t("social.loading")}</p> : null}

      {state === "error" ? (
        <div className="social-empty" role="status">
          <strong>{t("social.boardNotYet")}</strong>
          <p>{t("social.boardNotYetBody")}</p>
        </div>
      ) : null}

      {empty ? (
        <EmptyState
          title={t("social.boardEmpty")}
          body={t("social.boardEmptyBody")}
          action={{ label: t("empty.leaderboardAction"), to: "/play/online" }}
        />
      ) : null}

      {state === "ready" && showsSinglePlayerNote(rows.length, visible.length) ? (
        <p className="social-muted small board-single-player">{t("social.boardOnePlayer")}</p>
      ) : null}

      {state === "ready" && rows.length > 0 ? (
        <ol className="board-list">
          {visible.map((row, index) => (
            <li key={`${row.user_id}-${index}`} className={row.user_id === userId ? "board-row me" : "board-row"}>
              <span className="board-rank">{index + 1}</span>
              <Link className="board-name" to={`/players/${row.user_id}`}>
                <Avatar url={avatars[row.user_id]} name={row.display_name} className="board-avatar" />
                <bdi className="board-name-text" dir="ltr">{row.display_name?.trim() || t("social.unnamed")}</bdi>
              </Link>
              <FriendActionButton authorId={row.user_id} />
              <span className="board-games">
                {gamesCountText(t, locale, Number(row.games))}
              </span>
              <span className="board-value">
                <bdi dir="ltr">{isProgress(row) ? formatDelta(row.delta) : formatRating(row.rating)}</bdi>
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      <p className="social-muted small">{t("social.boardNote")}</p>
    </div>
  );
}
