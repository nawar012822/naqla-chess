/**
 * What your friends have been doing: finished games, finished tournaments and new achievements.
 * One page at a time, newest first, with a المزيد button while there is more.
 */
import { useEffect, useState } from "react";
import { Link } from "../../lib/router.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { loadFriendsActivity, type ActivityRow } from "../../features/community/activity.ts";

const PAGE = 12;

export function FriendsActivity() {
  const { t, locale } = useI18n();
  const [rows, setRows] = useState<ActivityRow[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadFriendsActivity(PAGE)
      .then((page) => { if (!cancelled) setRows(page); })
      .catch(() => { if (!cancelled) setRows([]); });
    return () => { cancelled = true; };
  }, []);

  async function more() {
    if (!rows || rows.length === 0 || busy) return;
    setBusy(true);
    try {
      const page = await loadFriendsActivity(PAGE, rows[rows.length - 1].at);
      setRows((current) => (current ? [...current, ...page] : page));
    } catch {
      // Keep what is already on screen.
    } finally {
      setBusy(false);
    }
  }

  if (rows === null) return <p className="chat-empty" role="status">{t("community.activityLoading")}</p>;
  if (rows.length === 0) {
    return (
      <div className="tournament-empty">
        <strong>{t("community.activityEmpty")}</strong>
        <p>{t("community.activityEmptyBody")}</p>
      </div>
    );
  }

  const CATEGORY: Record<string, string> = {
    bullet: "import.bullet",
    blitz: "import.blitz",
    rapid: "import.rapid",
    classical: "community.catClassical",
  };
  const categoryLabel = (category: string) => {
    const key = CATEGORY[category];
    return key ? t(key as never) : category;
  };

  const placeLabel = (row: ActivityRow) => {
    const place = row.place;
    if (place === 1) return t("community.placeFirst", { tournament: row.tournament_name ?? "?" });
    if (place === 2) return t("community.placeSecond", { tournament: row.tournament_name ?? "?" });
    if (place === 3) return t("community.placeThird", { tournament: row.tournament_name ?? "?" });
    return t("community.actTournament", {
      tournament: row.tournament_name ?? "?",
      place: place === null ? "" : new Intl.NumberFormat(locale === "en" ? "en-GB" : "ar-EG").format(place),
    });
  };

  const resultLabel = (result: string | null) =>
    result === "white" ? t("play.whiteWins") : result === "black" ? t("play.blackWins") : t("play.draw");

  const when = (iso: string) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ar-EG", { day: "numeric", month: "short" }).format(new Date(iso));

  return (
    <div className="activity-feed">
      <ul className="activity-list">
        {rows.map((row) => (
          <li key={`${row.kind}-${row.actor_id}-${row.at}-${row.game_id ?? row.tournament_id ?? row.achievement ?? ""}`} className="activity-row">
            <Link className="post-author" to={`/players/${row.actor_id}`}>{row.actor_name}</Link>
            <span className="activity-text">
              {row.kind === "game" && (
                <>
                  {t("community.actGame", { opponent: row.opponent_name ?? "?", result: resultLabel(row.result) })}
                  {row.time_category && <em className="activity-meta">{categoryLabel(row.time_category)}</em>}
                </>
              )}
              {row.kind === "tournament" && placeLabel(row)}
              {row.kind === "achievement" && t("community.actAchievement")}
            </span>
            <time dateTime={row.at} className="activity-when">{when(row.at)}</time>
          </li>
        ))}
      </ul>
      {rows.length >= PAGE && (
        <button type="button" className="secondary-button activity-more" disabled={busy} onClick={() => void more()}>
          {busy ? t("community.activityLoading") : t("community.activityMore")}
        </button>
      )}
    </div>
  );
}
