import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board } from "../components/Board.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { puzzles as puzzleBank, themeLabels, themeOrder, type Puzzle, type PuzzleLevel } from "../content/puzzles.ts";
import { useVisibleContent } from "../features/content/overrides.ts";
import { useAuthoredPuzzles } from "../features/puzzles/authored.ts";
import { useI18n } from "../i18n/index.tsx";
import { levelInfo, levelForRating, puzzleLevels, puzzlesForLevel } from "../features/puzzles/rating.ts";
import { applyMove, hintFor, solverColor, solutionText, startSolve, type SolveState } from "../features/puzzles/solve.ts";
import { dailyPuzzle, dayKey, streakFrom } from "../features/puzzles/daily.ts";
import { isSolved, readProgress, recordAttempt, solvedCount, writeProgress, type PuzzleProgress } from "../features/puzzles/progress.ts";
import { tagLabels, tagOrder, tagsFor, type PuzzleTag } from "../features/puzzles/tags.ts";
import { loadAccountProgress, loadAccountReview, mergeAccountProgress, pushLocalHistory, sendAttemptV2 } from "../features/puzzles/account.ts";
import { duePuzzles, mergeReview, readReview, recordReview, reviewCounts, writeReview, type ReviewState } from "../features/puzzles/review.ts";
import { useAuth } from "../features/auth/useAuth.ts";

type Filter = { level: PuzzleLevel | "all"; theme: Puzzle["theme"] | "all"; tag: PuzzleTag | "all" };

const PROMISE_KEY = "naqla-puzzle-promise-hidden";
const PROMISE_SEEN_KEY = "naqla-puzzle-promise-seen";

/**
 * The explainer and the long page description are for a first visit. After that the page opens
 * straight onto the puzzles: on a phone the board sat below the fold, behind a wall of prose.
 * "إيه ده؟" brings the description and the explainer back on demand.
 */
/** Decided once per page load: the page remounts when the session resolves, and the explainer
 *  must not vanish on the reader in the middle of the first visit. */
let aboutOpenThisLoad: boolean | null = null;

function readAboutOpen(): boolean {
  if (aboutOpenThisLoad !== null) return aboutOpenThisLoad;
  try {
    aboutOpenThisLoad = window.localStorage.getItem(PROMISE_SEEN_KEY) !== "1";
  } catch {
    aboutOpenThisLoad = true;
  }
  return aboutOpenThisLoad;
}

function readPromiseHidden(): boolean {
  try {
    return window.localStorage.getItem(PROMISE_KEY) === "1";
  } catch {
    return false;
  }
}

export function PuzzlesPage() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const [progress, setProgress] = useState<PuzzleProgress>(readProgress);
  /** Puzzles already rated in this visit; a retry of one of them is recorded without moving the rating. */
  const ratedThisVisit = useRef<Set<string>>(new Set());
  const [review, setReview] = useState<ReviewState>(readReview);
  const [sync, setSync] = useState<"off" | "pending" | "on" | "failed">("off");
  const [filter, setFilter] = useState<Filter>({ level: "all", theme: "all", tag: "all" });
  const [openId, setOpenId] = useState<string | null>(null);
  // The promise line explains the bank once; a reader who has read it can put it away for good.
  const [promiseHidden, setPromiseHidden] = useState(readPromiseHidden);
  const [aboutOpen, setAboutOpen] = useState(readAboutOpen);
  // The explainer counts as read once it has been on screen for a few seconds, or the moment the
  // reader puts it away. It is not stamped at mount: a fresh visit reloads once when the service
  // worker takes over, and a stamp written before that reload would hide the block from the very
  // person it was written for.
  useEffect(() => {
    if (!aboutOpen) return;
    const timer = window.setTimeout(() => {
      aboutOpenThisLoad = false;
      try {
        window.localStorage.setItem(PROMISE_SEEN_KEY, "1");
      } catch {
        // Without storage the explainer opens once per page load, which is the safe way round.
      }
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [aboutOpen]);
  function hidePromise() {
    setPromiseHidden(true);
    try {
      window.localStorage.setItem(PROMISE_KEY, "1");
    } catch {
      // Stays hidden for this visit when storage is unavailable.
    }
  }
  const today = dayKey(new Date());
  // The admin can hide a puzzle; hidden ones leave the list and the daily pick. Puzzles written in
  // the admin panel come from the database and sit in the same bank, so the filters, the cards, the
  // board and the rating treat them exactly like the shipped ones.
  const authored = useAuthoredPuzzles();
  const bank = useMemo(() => {
    const shipped = new Set(puzzleBank.map((puzzle) => puzzle.id));
    return [...puzzleBank, ...authored.filter((puzzle) => !shipped.has(puzzle.id))];
  }, [authored]);
  const puzzles = useVisibleContent(bank, "puzzle");
  const daily = useMemo(() => dailyPuzzle(today, puzzles), [today, puzzles]);
  const streak = streakFrom(progress.dailyDays, today);
  const due = useMemo(() => duePuzzles(puzzles, review, today), [review, today]);
  const reviewStats = useMemo(() => reviewCounts(review, today), [review, today]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [openId]);

  /** Signed in, the account is the record: adopt its rating, and carry a device history into it once. */
  useEffect(() => {
    if (auth.status !== "signedIn") {
      setSync("off");
      return;
    }
    let cancelled = false;
    setSync("pending");
    void (async () => {
      // A read that never answers (offline, blocked, a stuck request) must not leave the tiles
      // saying "…" forever: after eight seconds it counts as failed and the tiles say so.
      const account = await Promise.race([
        loadAccountProgress().catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
      ]);
      if (cancelled) return;
      if (!account) {
        setSync("failed");
        return;
      }
      /** The review list is a second read; the four tiles must not wait on it. */
      const loadReviewInBackground = () => {
        void loadAccountReview()
          .catch(() => null)
          .then((accountReview) => {
            if (!accountReview || cancelled) return;
            setReview((current) => {
              const combined = mergeReview(current, accountReview);
              writeReview(combined);
              return combined;
            });
          });
      };
      if (account.attempts === 0 && progress.attempts > 0) {
        const carried = await pushLocalHistory(progress.recent);
        if (cancelled) return;
        if (!carried) {
          setSync("failed");
          return;
        }
        const merged = mergeAccountProgress(progress, carried);
        writeProgress(merged);
        setProgress(merged);
        setSync("on");
        loadReviewInBackground();
        return;
      }
      const merged = mergeAccountProgress(progress, account);
      writeProgress(merged);
      setProgress(merged);
      setSync("on");
      loadReviewInBackground();
    })();
    return () => {
      cancelled = true;
    };
    // Runs when the sign-in state changes; the local progress is read once per run on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status]);

  const shown = useMemo(() => {
    const list = filter.level === "all" ? puzzles : puzzlesForLevel(puzzles, filter.level);
    const themed = filter.theme === "all" ? list : list.filter((puzzle) => puzzle.theme === filter.theme);
    const tagged = filter.tag === "all" ? themed : themed.filter((puzzle) => tagsFor(puzzle).includes(filter.tag as PuzzleTag));
    return [...tagged].sort((a, b) => a.rating - b.rating);
  }, [filter, puzzles]);

  const open = openId ? puzzles.find((puzzle) => puzzle.id === openId) ?? null : null;
  const level = levelInfo(levelForRating(progress.rating));

  /**
   * Records one attempt and returns the rating it produced, so the puzzle view can show it.
   *
   * The first attempt at a puzzle in this visit is rated; retries of the same puzzle in the same
   * visit are recorded but cost nothing, so trying again is never punished twice for one puzzle.
   * Coming back to the puzzle in a later visit is a fresh attempt and is rated again.
   */
  function saveAttempt(puzzle: Puzzle, solved: boolean, hints: number): { rating: number; delta: number; rated: boolean } {
    const rated = !ratedThisVisit.current.has(puzzle.id);
    ratedThisVisit.current.add(puzzle.id);
    const result = recordAttempt(progress, puzzle, {
      solved,
      hints,
      rate: rated,
      day: daily && puzzle.id === daily.id ? today : undefined,
    });
    writeProgress(result.progress);
    setProgress(result.progress);
    setReview((current) => {
      const next = recordReview(current, puzzle.id, solved, hints, today);
      writeReview(next);
      return next;
    });
    if (auth.status === "signedIn" && rated) {
      setSync("pending");
      void sendAttemptV2({ puzzleId: puzzle.id, solved, hints, day: daily && puzzle.id === daily.id ? today : undefined }).then((saved) => {
        if (!saved) {
          setSync("failed");
          return;
        }
        setSync("on");
        setProgress((current) => {
          const next = { ...current, rating: saved.rating };
          writeProgress(next);
          return next;
        });
        // The database owns the schedule: adopt the box and the day it returns.
        setReview((current) => {
          const next = { ...current, [puzzle.id]: { box: saved.box, dueOn: saved.dueOn, lastResult: saved.result } };
          writeReview(next);
          return next;
        });
      });
    }
    return { rating: result.progress.rating, delta: result.delta, rated };
  }

  function openPuzzle(id: string) {
    setOpenId(id);
  }

  function nextPuzzleAfter(puzzle: Puzzle): Puzzle | null {
    const list = shown.length > 0 ? shown : puzzles;
    const index = list.findIndex((item) => item.id === puzzle.id);
    if (index < 0) return list[0] ?? null;
    return list[index + 1] ?? null;
  }

  // A signed-in player's numbers come from the account. Until that read lands, and if it fails,
  // the tiles say so instead of showing this device's starter numbers as if they were theirs.
  const signedIn = auth.status === "signedIn";
  const authSettled = signedIn || auth.status === "signedOut" || auth.status === "unconfigured";
  // If the session check itself never answers, the tiles stop waiting and say the numbers are
  // unavailable, the same as a failed read.
  const [authStuck, setAuthStuck] = useState(false);
  useEffect(() => {
    if (authSettled) {
      setAuthStuck(false);
      return;
    }
    const timer = window.setTimeout(() => setAuthStuck(true), 10000);
    return () => window.clearTimeout(timer);
  }, [authSettled]);
  // A visitor who is not signed in sees this device's numbers. A signed-in player sees the
  // account's, and while the session is still resolving or the read is in flight the tiles stay
  // blank instead of showing the device defaults as if they were the player's.
  const statsKnown = signedIn ? sync === "on" : authSettled;
  const statsFailed = (signedIn && sync === "failed") || authStuck;
  const placeholder = statsFailed ? "—" : "…";

  return (
    <section className="content-page puzzles-page">
      <PageHeading
        eyebrow={t("puzzles.eyebrow")}
        title={t("puzzles.title")}
        intro={!open && aboutOpen ? t("puzzles.intro") : undefined}
      >
        {!open && (
          <button type="button" className="text-button puzzle-about-toggle" aria-expanded={aboutOpen} onClick={() => setAboutOpen((current) => {
              aboutOpenThisLoad = !current;
              if (current) {
                try {
                  window.localStorage.setItem(PROMISE_SEEN_KEY, "1");
                } catch {
                  // Nothing to remember without storage.
                }
              }
              return !current;
            })}>
            {t("puzzles.about")}
          </button>
        )}
        {!open && aboutOpen && !promiseHidden && (
          <p className="puzzle-promise">
            <span>{t("puzzles.promise")}</span>
            <button type="button" className="puzzle-promise-close" aria-label={t("common.close")} onClick={hidePromise}>
              ×
            </button>
          </p>
        )}
      </PageHeading>

      {open ? (
        <SolveView
          key={open.id}
          puzzle={open}
          rating={progress.rating}
          isDaily={daily?.id === open.id}
          onAttempt={(solved, hints) => saveAttempt(open, solved, hints)}
          onBack={() => setOpenId(null)}
          onNext={(next) => setOpenId(next.id)}
          next={nextPuzzleAfter(open)}
        />
      ) : (
        <>
          <div className="puzzle-stats" role="status" aria-label={t("puzzles.progressLabel")} data-sync={sync} data-auth={auth.status}>
            <div className="puzzle-stat">
              <strong>{statsKnown ? progress.rating : placeholder}</strong>
              <span>{t("puzzles.rating")}</span>
            </div>
            <div className="puzzle-stat">
              <strong>{statsKnown ? level.title[locale] : placeholder}</strong>
              <span>{t("puzzles.level")}</span>
            </div>
            <div className="puzzle-stat">
              <strong dir="ltr">{statsKnown ? `${solvedCount(progress)} / ${puzzles.length}` : placeholder}</strong>
              <span>{t("puzzles.solvedCount")}</span>
            </div>
            <div className="puzzle-stat">
              <strong>{statsKnown ? streak : placeholder}</strong>
              <span>{t("puzzles.streak")}</span>
            </div>
          </div>
          {statsFailed ? (
            <p className="puzzle-note puzzle-note-warn">{t("puzzles.statsUnavailable")}</p>
          ) : (
            <p className="puzzle-note">{t("puzzles.ratingNote")}</p>
          )}

          {daily && (
            <section className="puzzle-daily" aria-labelledby="daily-title">
              <div>
                <h2 id="daily-title">{t("puzzles.daily")}</h2>
                <p>{t("puzzles.dailyIntro")}</p>
                <p className="puzzle-daily-meta">
                  {themeLabels[daily.theme][locale]} · {daily.rating} · {t("puzzles.level")} {daily.level}
                </p>
              </div>
              <button type="button" className="primary-button" onClick={() => openPuzzle(daily.id)}>
                {isSolved(progress, daily.id) ? t("puzzles.dailyAgain") : t("puzzles.dailyStart")}
              </button>
            </section>
          )}

          <section className="puzzle-daily puzzle-review" aria-labelledby="review-title">
            <div>
              <h2 id="review-title">{t("puzzles.reviewTitle")}</h2>
              <p>{due.length > 0 ? t("puzzles.reviewIntro") : t("puzzles.reviewNone")}</p>
              <p className="puzzle-daily-meta">
                {reviewStats.due} {t("puzzles.reviewDue")} · {reviewStats.waiting} {t("puzzles.reviewWaiting")}
              </p>
            </div>
            {due.length > 0 && (
              <button type="button" className="primary-button" onClick={() => openPuzzle(due[0].id)}>
                {t("puzzles.reviewStart")}
              </button>
            )}
          </section>

          <div className="puzzle-filters">
            <div className="puzzle-filter-row" role="group" aria-label={t("puzzles.filterLevel")}>
              <button
                type="button"
                className={filter.level === "all" ? "puzzle-chip chosen" : "puzzle-chip"}
                aria-pressed={filter.level === "all"}
                onClick={() => setFilter((current) => ({ ...current, level: "all" }))}
              >
                {t("puzzles.allLevels")}
              </button>
              {puzzleLevels.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={filter.level === item.id ? "puzzle-chip chosen" : "puzzle-chip"}
                  aria-pressed={filter.level === item.id}
                  onClick={() => setFilter((current) => ({ ...current, level: item.id }))}
                >
                  {item.title[locale]}
                </button>
              ))}
            </div>
            <div className="puzzle-filter-row" role="group" aria-label={t("puzzles.filterTheme")}>
              <button
                type="button"
                className={filter.theme === "all" ? "puzzle-chip chosen" : "puzzle-chip"}
                aria-pressed={filter.theme === "all"}
                onClick={() => setFilter((current) => ({ ...current, theme: "all" }))}
              >
                {t("puzzles.allThemes")}
              </button>
              {themeOrder.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  className={filter.theme === theme ? "puzzle-chip chosen" : "puzzle-chip"}
                  aria-pressed={filter.theme === theme}
                  onClick={() => setFilter((current) => ({ ...current, theme }))}
                >
                  {themeLabels[theme][locale]}
                </button>
              ))}
            </div>
            <div className="puzzle-filter-row" role="group" aria-label={t("puzzles.filterTag")}>
              <button
                type="button"
                className={filter.tag === "all" ? "puzzle-chip chosen" : "puzzle-chip"}
                aria-pressed={filter.tag === "all"}
                onClick={() => setFilter((current) => ({ ...current, tag: "all" }))}
              >
                {t("puzzles.allTags")}
              </button>
              {tagOrder
                .filter((tag) => puzzles.some((puzzle) => tagsFor(puzzle).includes(tag)))
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={filter.tag === tag ? "puzzle-chip chosen" : "puzzle-chip"}
                    aria-pressed={filter.tag === tag}
                    onClick={() => setFilter((current) => ({ ...current, tag }))}
                  >
                    {tagLabels[tag][locale]}
                  </button>
                ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="puzzle-empty">{t("puzzles.empty")}</p>
          ) : (
            <ul className="puzzle-list">
              {shown.map((puzzle) => {
                const record = progress.perPuzzle[puzzle.id];
                return (
                  <li key={puzzle.id}>
                    <button type="button" className={record?.solved ? "puzzle-card puzzle-card-done" : "puzzle-card"} onClick={() => openPuzzle(puzzle.id)}>
                      <span className="puzzle-card-top">
                        <span className="puzzle-theme">{themeLabels[puzzle.theme][locale]}</span>
                        <span className="puzzle-rating">{puzzle.rating}</span>
                      </span>
                      <span className="puzzle-goal">{puzzle.goal[locale]}</span>
                      <span className="puzzle-tags">
                        {tagsFor(puzzle).slice(0, 3).map((tag) => (
                          <span key={tag} className="puzzle-tag">{tagLabels[tag][locale]}</span>
                        ))}
                      </span>
                      <span className="puzzle-card-bottom">
                        <span>{t("puzzles.level")} {puzzle.level}</span>
                        {record?.solved && <span className="puzzle-done">{t("puzzles.solvedBadge")}</span>}
                        {!record && <span>{t("puzzles.notTried")}</span>}
                        {record && !record.solved && <span>{t("puzzles.triedNotSolved")}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="puzzle-note">
            {sync === "off" ? t("puzzles.syncOff") : sync === "pending" ? t("puzzles.syncPending") : sync === "failed" ? t("puzzles.syncFailed") : t("puzzles.syncOn")}
          </p>
        </>
      )}
    </section>
  );
}

function SolveView({
  puzzle,
  rating,
  isDaily,
  next,
  onAttempt,
  onBack,
  onNext,
}: {
  puzzle: Puzzle;
  rating: number;
  isDaily: boolean;
  next: Puzzle | null;
  onAttempt: (solved: boolean, hints: number) => { rating: number; delta: number; rated: boolean };
  onBack: () => void;
  onNext: (puzzle: Puzzle) => void;
}) {
  const { t, locale } = useI18n();
  const [state, setState] = useState<SolveState>(() => startSolve(puzzle));
  const [selected, setSelected] = useState<Square | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [recorded, setRecorded] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [outcome, setOutcome] = useState<{ before: number; after: number; delta: number; rated: boolean; hints: number } | null>(null);
  const game = useMemo(() => new Chess(state.fen), [state.fen]);
  const hint = hintLevel === 0 || state.status !== "solving" ? null : hintFor(puzzle, hintLevel === 1 ? 1 : 2);

  const legalTargets = selected
    ? game.moves({ square: selected, verbose: true }).map((move) => move.to)
    : hint && hint.showTarget
      ? [hint.to]
      : [];

  function finish(solved: boolean, hintsUsed: number) {
    if (recorded) return;
    setRecorded(true);
    const before = rating;
    const result = onAttempt(solved, hintsUsed);
    setOutcome({ before, after: result.rating, delta: result.delta, rated: result.rated, hints: hintsUsed });
  }

  useEffect(() => {
    if (state.status === "solved" && !recorded) finish(true, hintLevel);
    if (state.status === "failed" && !recorded) finish(false, hintLevel);
    // finish is stable enough for this effect: it only fires on a status change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  function pick(square: Square) {
    if (state.status !== "solving") return;
    if (selected) {
      const legal = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
      if (legal.length > 0) {
        const move = legal[0];
        setSelected(null);
        setState((current) =>
          applyMove(puzzle, current, { from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) }),
        );
        return;
      }
    }
    const piece = game.get(square);
    setSelected(piece && piece.color === game.turn() ? square : null);
  }

  function reset() {
    setState(startSolve(puzzle));
    setSelected(null);
    setHintLevel(0);
    setRecorded(false);
    setShowSolution(false);
    setOutcome(null);
  }

  const boardSelected = selected ?? (hint ? hint.from : null);

  return (
    <div className="puzzle-solve">
      <button type="button" className="text-button" onClick={onBack}>{t("puzzles.back")}</button>
      <div className="puzzle-solve-head">
        <span className="puzzle-theme">{themeLabels[puzzle.theme][locale]}</span>
        <span className="puzzle-rating">{puzzle.rating}</span>
        {isDaily && <span className="puzzle-daily-badge">{t("puzzles.daily")}</span>}
      </div>
      <p className="puzzle-solve-goal">{puzzle.goal[locale]}</p>

      {/* The same turn chip the online board shows, in the same place: above the board. A newcomer
          has to know which side they are solving and that it is their move. */}
      <p className="online-status online-status-mine puzzle-turn" role="status" aria-live="polite">
        {t("puzzles.youAreSide", { side: solverColor(puzzle) === "w" ? t("play.white") : t("play.black") })}
        {state.status === "solving" ? ` · ${t("online.yourMove")}` : ""}
      </p>

      <div className="puzzle-board">
        <Board
          board={game.board()}
          flipped={solverColor(puzzle) === "b"}
          selected={boardSelected}
          legalTargets={legalTargets}
          lastMove={state.lastMove}
          disabled={state.status !== "solving"}
          onSelect={pick}
          label={t("puzzles.board")}
        />
      </div>

      {state.status === "solving" && (
        <div className="puzzle-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => setHintLevel((current) => (current === 0 ? 1 : 2))}
            disabled={hintLevel === 2}
          >
            {hintLevel === 0 ? t("puzzles.hint") : hintLevel === 1 ? t("puzzles.hintMore") : t("puzzles.hintDone")}
          </button>
          <button type="button" className="text-button" onClick={reset}>{t("puzzles.reset")}</button>
        </div>
      )}

      {state.status === "solving" && hintLevel > 0 && (
        <p className="puzzle-hint-note" role="status">{hintLevel === 1 ? t("puzzles.hintPiece") : t("puzzles.hintTarget")}</p>
      )}

      {state.status === "solved" && (
        <div className="puzzle-result puzzle-result-ok" role="status">
          <p className="puzzle-result-line">{t("puzzles.correct")}</p>
          <p className="puzzle-rating-line">
            {t("puzzles.ratingNow")}: {outcome ? outcome.before : rating}
            {outcome && outcome.rated ? ` → ${outcome.after} (${outcome.delta > 0 ? "+" : ""}${outcome.delta})` : ""}
          </p>
          {outcome && outcome.rated && outcome.delta === 0 && outcome.hints > 0 && (
            <p className="puzzle-note">{t("puzzles.ratingFlatHint")}</p>
          )}
          <p className="puzzle-explain">{puzzle.explain[locale]}</p>
          <div className="puzzle-actions">
            {next && <button type="button" className="primary-button" onClick={() => onNext(next)}>{t("puzzles.next")}</button>}
            <button type="button" className="text-button" onClick={onBack}>{t("puzzles.back")}</button>
          </div>
        </div>
      )}

      {state.status === "failed" && (
        <div className="puzzle-result puzzle-result-bad" role="alert">
          <p className="puzzle-result-line">{t("puzzles.wrong")}</p>
          <p className="puzzle-rating-line">
            {t("puzzles.ratingNow")}: {outcome ? outcome.before : rating}
            {outcome && outcome.rated ? ` → ${outcome.after} (${outcome.delta > 0 ? "+" : ""}${outcome.delta})` : ""}
          </p>
          {showSolution ? (
            <p className="puzzle-solution">{t("puzzles.solution")}: <strong>{solutionText(puzzle)}</strong></p>
          ) : (
            <button type="button" className="secondary-button" onClick={() => setShowSolution(true)}>{t("puzzles.showSolution")}</button>
          )}
          {showSolution && <p className="puzzle-explain">{puzzle.explain[locale]}</p>}
          <div className="puzzle-actions">
            <button type="button" className="primary-button" onClick={reset}>{t("puzzles.tryAgain")}</button>
            <button type="button" className="text-button" onClick={onBack}>{t("puzzles.back")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
