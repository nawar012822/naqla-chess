import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board } from "../components/Board.tsx";
import { useBoardStyle } from "../lib/boardStyle.tsx";
import { showMeFor } from "../features/academy/showme.ts";
import { PageHeading } from "../components/PageHeading.tsx";
import { Link } from "../lib/router.tsx";
import { pathFor } from "../lib/routes.ts";
import { lessons, levels, type Lesson, type LessonPractice } from "../content/lessons.ts";
import { lessonsInPath, pathsForLevel } from "../content/paths.ts";
import { quizForLevel, type Quiz } from "../content/quizzes.ts";
import { useI18n } from "../i18n/index.tsx";
import { loadCompletedFromAccount, readCompleted, saveCompletedToAccount, writeCompleted } from "../features/academy/progress.ts";
import {
  gateForLesson,
  nextStepAfter,
  positionOf,
  quizMarker,
  reviewCheckpointsFor,
  reviewQuiz,
  type NextStep,
} from "../features/academy/sequence.ts";
import { dailyMarker, academyStats } from "../features/academy/stats.ts";
import { dailyQuiz } from "../features/academy/daily.ts";
import { useVisibleContent } from "../features/content/overrides.ts";

/** The "show me" hint: shown on the board, not in words. It highlights the piece, every square it can reach, and animates the move to the goal. */
function useShowMe(fen: string, practice: LessonPractice) {
  const { pieceSet } = useBoardStyle();
  const [on, setOn] = useState(false);
  const info = useMemo(() => (on ? showMeFor(fen, practice.solutions, pieceSet) : null), [on, fen, practice.solutions, pieceSet]);
  return { info, on, setOn };
}

function normalize(san: string): string {
  return san.replace(/[+#!?]/g, "");
}

export function AcademyPage() {
  const { t, locale, isRtl } = useI18n();
  const [completed, setCompleted] = useState<string[]>(readCompleted);
  const [openId, setOpenId] = useState<string | null>(null);
  const [quizLevel, setQuizLevel] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [dailyOpen, setDailyOpen] = useState(false);
  const todayKey = new Date().toLocaleDateString("en-CA");
  /** Lessons the staff have not hidden in the admin panel. This list is the sequence, in order. */
  const shownLessons = useVisibleContent(lessons, "lesson");
  const gatePanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const fromAccount = await loadCompletedFromAccount();
      if (cancelled || !fromAccount) return;
      const merged = Array.from(new Set([...readCompleted(), ...fromAccount]));
      setCompleted(merged);
      writeCompleted(merged);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** One place where progress is written: a lesson, a review or a quiz all end up here. */
  function markDone(marker: string) {
    setCompleted((current) => {
      if (current.includes(marker)) return current;
      const next = [...current, marker];
      writeCompleted(next);
      void saveCompletedToAccount(next);
      return next;
    });
  }

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [openId, quizLevel, dailyOpen, reviewId]);

  const checkpoints = useMemo(() => reviewCheckpointsFor(shownLessons), [shownLessons]);
  const checkpointAt = useMemo(() => new Map(checkpoints.map((checkpoint) => [checkpoint.after, checkpoint])), [checkpoints]);
  const gateOf = (lesson: Lesson) => gateForLesson(shownLessons, lesson, completed, checkpoints);
  const requested = openId ? shownLessons.find((lesson) => lesson.id === openId) ?? null : null;
  const gate = requested ? gateOf(requested) : null;
  const open = requested && !gate ? requested : null;
  const step = openId ? nextStepAfter(shownLessons, openId, completed, checkpoints) : null;
  const review = reviewId ? checkpoints.find((checkpoint) => checkpoint.id === reviewId) ?? null : null;
  const reviewQuizOpen = review ? reviewQuiz(review, shownLessons) : null;
  const dailyToday = useMemo(() => dailyQuiz(todayKey, completed.filter((id) => !id.startsWith("daily:"))), [todayKey, dailyOpen]);
  const quizOpen = dailyOpen ? dailyToday : quizLevel ? quizForLevel(quizLevel) ?? null : null;
  const isLevelReady = (levelId: string) => completed.includes(quizMarker(levelId as never));
  const dailyDoneToday = completed.includes(dailyMarker(todayKey));

  /** A tapped lesson behind an unpassed review lands on that review, with the way in spelled out. */
  const gateId = gate ? gate.id : null;
  useEffect(() => {
    if (gateId) gatePanel.current?.focus();
  }, [gateId, openId]);

  const stats = academyStats(completed, todayKey);

  const doneCount = completed.filter((id) => shownLessons.some((lesson) => lesson.id === id)).length;
  const currentLesson = shownLessons.find((lesson) => !completed.includes(lesson.id)) ?? shownLessons[shownLessons.length - 1];
  const currentLevel = currentLesson ? levels.find((level) => level.id === currentLesson.level) : undefined;
  const currentPosition = currentLesson ? positionOf(shownLessons, currentLesson.id) : 0;

  return (
    <section className="content-page academy-page">
      <PageHeading eyebrow={t("academy.eyebrow")} title={t("academy.title")} intro={t("academy.intro")} />
      {!quizOpen && !reviewQuizOpen && !open && !requested && (
        <div className="academy-progress" role="status">
          <button type="button" className="text-button academy-daily-link" onClick={() => setDailyOpen(true)}>
            {t("academy.daily")} <span aria-hidden="true">{isRtl ? "←" : "→"}</span>
          </button>
        </div>
      )}
      {requested && gate && !reviewQuizOpen && !quizOpen && (
        <div className="account-note locked-panel" role="alert" ref={gatePanel} tabIndex={-1}>
          <p><strong>{requested.title[locale]}</strong> 🔒</p>
          <p>{t("academy.reviewRequiredNote", { from: gate.from, to: gate.to })}</p>
          <div className="lesson-actions">
            <button type="button" className="primary-button" onClick={() => setReviewId(gate.id)}>{t("academy.reviewStart")}</button>
            <button type="button" className="text-button" onClick={() => setOpenId(null)}>{t("academy.back")}</button>
          </div>
        </div>
      )}
      {reviewQuizOpen ? (
        <QuizView
          quiz={reviewQuizOpen}
          onPass={() => {
            if (review) markDone(review.id);
          }}
          onBack={() => setReviewId(null)}
          locale={locale}
          continueLabel={t("academy.back")}
          passedLabel={t("academy.reviewPassed")}
          note={t("academy.reviewNote")}
        />
      ) : quizOpen ? (
        <QuizView
          quiz={quizOpen}
          onPass={() => markDone(quizMarker(quizOpen.level))}
          onBack={() => {
            setQuizLevel(null);
            setDailyOpen(false);
          }}
          locale={locale}
          daily={dailyOpen}
          passedLabel={dailyOpen ? t("academy.dailyPassed") : t("academy.quizPassed")}
          note={t("academy.quizNote")}
        />
      ) : open ? (
        <LessonView
          key={open.id}
          lesson={open}
          done={completed.includes(open.id)}
          step={step}
          dailyDoneToday={dailyDoneToday}
          onFinish={() => markDone(open.id)}
          onBack={() => setOpenId(null)}
          onOpenLesson={(id) => setOpenId(id)}
          onOpenReview={(id) => setReviewId(id)}
          onOpenDaily={() => {
            setOpenId(null);
            setDailyOpen(true);
          }}
          locale={locale}
        />
      ) : requested ? null : (
        <div className="level-stack">
          {levels.map((level) => {
            const inLevel = shownLessons.filter((lesson) => lesson.level === level.id);
            if (inLevel.length === 0) return null;
            const doneInLevel = inLevel.filter((lesson) => completed.includes(lesson.id)).length;
            const nextLesson = inLevel.find((lesson) => !completed.includes(lesson.id));
            return (
              <section className="level-block" key={level.id} aria-labelledby={`level-${level.id}`}>
                <header className="level-head">
                  <span className="level-icon" aria-hidden="true">{level.icon}</span>
                  <div className="level-copy">
                    <h2 id={`level-${level.id}`}>{level.title[locale]}</h2>
                    <p>{level.goal[locale]}</p>
                  </div>
                  {currentLevel?.id === level.id && (
                    <div className="level-orient">
                      <span className="level-position">
                        {t("academy.lessonOf", { n: currentPosition, total: shownLessons.length })}
                      </span>
                      <div
                        className="level-bar"
                        role="progressbar"
                        aria-label={t("academy.progressLabel")}
                        aria-valuemin={0}
                        aria-valuemax={shownLessons.length}
                        aria-valuenow={doneCount}
                      >
                        <div
                          className="level-bar-fill"
                          style={{ width: (shownLessons.length ? Math.round((doneCount / shownLessons.length) * 100) : 0) + "%" }}
                        />
                      </div>
                    </div>
                  )}
                  <span className="level-count">
                    {doneInLevel === 0
                      ? t("academy.levelMetaNone", { total: inLevel.length })
                      : doneInLevel === inLevel.length
                        ? t("academy.levelMetaAll", { total: inLevel.length })
                        : t("academy.levelMeta", { total: inLevel.length, done: doneInLevel })}
                  </span>
                  {isLevelReady(level.id) && <span className="lesson-badge level-ready">{t("academy.quizReady")}</span>}
                  {!isLevelReady(level.id) && (
                    <button type="button" className="text-button level-quiz-button" onClick={() => setQuizLevel(level.id)}>
                      {t("academy.quizStart")}
                    </button>
                  )}
                </header>
                {pathsForLevel(level.id).map((path) => {
                  const pathLessons = lessonsInPath(path, inLevel);
                  if (pathLessons.length === 0) return null;
                  const doneInPath = pathLessons.filter((lesson) => completed.includes(lesson.id)).length;
                  return (
                    <section className="path-block" key={path.id} aria-labelledby={`path-${path.id}`}>
                      <header className="path-head">
                        <span className="path-icon" aria-hidden="true">{path.icon}</span>
                        <div className="path-copy">
                          <h3 id={`path-${path.id}`}>{path.title[locale]}</h3>
                          <p>{path.goal[locale]}</p>
                        </div>
                        <span className="path-count">
                          {doneInPath === 0
                            ? t("academy.levelMetaNone", { total: pathLessons.length })
                            : doneInPath === pathLessons.length
                              ? t("academy.levelMetaAll", { total: pathLessons.length })
                              : t("academy.levelMeta", { total: pathLessons.length, done: doneInPath })}
                        </span>
                      </header>
                      <ul className="lesson-list">
                        {pathLessons.map((lesson) => {
                          const done = completed.includes(lesson.id);
                          const isNext = nextLesson?.id === lesson.id;
                          const lessonGate = gateOf(lesson);
                          const checkpoint = checkpointAt.get(positionOf(shownLessons, lesson.id));
                          const reviewDone = checkpoint ? completed.includes(checkpoint.id) : false;
                          return (
                            <Fragment key={lesson.id}>
                              <li className={`lesson-card ${done ? "lesson-done" : ""} ${isNext ? "lesson-next" : ""} ${lessonGate ? "lesson-blocked" : ""}`}>
                                <div className="lesson-top">
                                  <span className="lesson-index">{lesson.index}</span>
                                  <b aria-hidden="true">{lesson.icon}</b>
                                  {done && <span className="lesson-badge">{t("academy.completed")}</span>}
                                  {isNext && !done && <span className="lesson-badge lesson-badge-next">{t("academy.next")}</span>}
                                </div>
                                <h2>{lesson.title[locale]}</h2>
                                <p>
                                  {lesson.can[locale]}{" "}
                                  <span style={{ whiteSpace: "nowrap" }}>
                                    · {lesson.minutes} {t("academy.minutes")}
                                  </span>
                                </p>
                                {lessonGate ? (
                                  <button type="button" className="primary-button lesson-locked" onClick={() => setOpenId(lesson.id)}>
                                    {t("academy.locked")} <span aria-hidden="true">🔒</span>
                                  </button>
                                ) : (
                                  <button type="button" className="primary-button" onClick={() => setOpenId(lesson.id)}>
                                    {done ? t("academy.review") : t("academy.start")} <span aria-hidden="true">&#8599;</span>
                                  </button>
                                )}
                              </li>
                              {checkpoint && (
                                <li className={`lesson-card review-card ${reviewDone ? "lesson-done" : "review-required"}`}>
                                  <div className="lesson-top">
                                    <span className="lesson-index" aria-hidden="true">↻</span>
                                    <span className={`lesson-badge ${reviewDone ? "" : "lesson-badge-next"}`}>
                                      {reviewDone ? t("academy.reviewDone") : t("academy.reviewRequired")}
                                    </span>
                                  </div>
                                  <h2>{t("academy.reviewTitle", { from: checkpoint.from, to: checkpoint.to })}</h2>
                                  <p>{t("academy.reviewIntro")}</p>
                                  <button type="button" className={reviewDone ? "secondary-button" : "primary-button"} onClick={() => setReviewId(checkpoint.id)}>
                                    {reviewDone ? t("academy.reviewAgain") : t("academy.reviewStart")}
                                  </button>
                                </li>
                              )}
                            </Fragment>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}
      {!quizOpen && !reviewQuizOpen && !open && !requested && (
        <>
          <div className="academy-daily" role="group" aria-label={t("academy.daily")}>
            <div>
              <strong>{t("academy.daily")}</strong>
              <span>{dailyDoneToday ? t("academy.dailyDone") : t("academy.dailyIntro")}</span>
              <span className="academy-streak">{t("academy.dailyStreak")}: {stats.dailyStreak}</span>
            </div>
            <button type="button" className="primary-button" onClick={() => setDailyOpen(true)}>{dailyDoneToday ? t("academy.dailyAgain") : t("academy.dailyStart")}</button>
          </div>
          <p className="academy-growing">{t("academy.growing")}</p>
        </>
      )}
    </section>
  );
}

function QuizView({
  quiz,
  onPass,
  onBack,
  locale,
  continueLabel,
  daily,
  passedLabel,
  note,
}: {
  daily?: boolean;
  quiz: Quiz;
  onPass: () => void;
  onBack: () => void;
  locale: "ar-EG" | "en";
  continueLabel?: string;
  passedLabel?: string;
  note?: string;
}) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [fen, setFen] = useState(quiz.questions[0].fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [message, setMessage] = useState<"none" | "correct" | "wrong">("none");
  const question: LessonPractice = quiz.questions[step] ?? quiz.questions[quiz.questions.length - 1];
  const game = useMemo(() => new Chess(fen), [fen]);
  const finished = step >= quiz.questions.length;
  const demo = useShowMe(question.fen, question);

  function pick(square: Square) {
    demo.setOn(false);
    if (message === "correct" || finished) return;
    const piece = game.get(square);
    if (selected) {
      const legal = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
      if (legal.length > 0) {
        const move = legal.find((option) => question.solutions.some((solution) => normalize(solution) === normalize(option.san))) ?? legal[0];
        const probe = new Chess(fen);
        const played = probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
        const ok = question.solutions.some((solution) => normalize(solution) === normalize(played.san));
        setSelected(null);
        setFen(probe.fen());
        setMessage(ok ? "correct" : "wrong");
        if (ok) {
          window.setTimeout(() => {
            const next = step + 1;
            setStep(next);
            setFen(quiz.questions[next]?.fen ?? probe.fen());
            setMessage("none");
            if (next >= quiz.questions.length) onPass();
          }, 650);
        }
        return;
      }
    }
    setSelected(piece && piece.color === game.turn() ? square : null);
  }

  const legalTargets = selected ? game.moves({ square: selected, verbose: true }).map((move) => move.to) : [];

  return (
    <div className="lesson-view quiz-view">
      <button type="button" className="text-button lesson-back" onClick={onBack}>{t("academy.back")}</button>
      <h2>{quiz.title[locale]}</h2>
      <p className="lesson-goal">{quiz.intro[locale]}</p>
      {finished ? (
        <div className="quiz-done">
          <p className="lesson-result lesson-ok">{passedLabel ?? (daily ? t("academy.dailyPassed") : t("academy.quizPassed"))}</p>
          <button type="button" className="primary-button" onClick={onBack}>{continueLabel ?? t("academy.back")}</button>
        </div>
      ) : (
        <>
          <p className="quiz-step">{t("academy.quizQuestion")} <span dir="ltr">{step + 1} / {quiz.questions.length}</span></p>
          <div className="lesson-practice">
            <p>{question.prompt[locale]}</p>
            <div className="lesson-board">
              <Board board={game.board()} flipped={false} selected={demo.info ? demo.info.from : selected} legalTargets={demo.info ? demo.info.legal : legalTargets} lastMove={null} markSquare={(question.mark as Square | undefined) ?? null} demo={demo.info} disabled={message === "correct"} onSelect={pick} label={quiz.title[locale]} />
            </div>
            {message === "correct" && <p className="lesson-result lesson-ok" role="status">{t("academy.correct")}</p>}
            {message === "wrong" && <p className="lesson-result lesson-bad" role="alert">{t("academy.wrong")}</p>}
            {message !== "correct" && (
              <div className="lesson-actions">
                <button type="button" className="secondary-button show-me-button" onClick={() => { setFen(question.fen); setSelected(null); setMessage("none"); demo.setOn(true); }}>{t("academy.showMe")}</button>
                <button type="button" className="text-button" onClick={() => { setFen(question.fen); setSelected(null); setMessage("none"); demo.setOn(false); }}>{t("academy.reset")}</button>
              </div>
            )}
          </div>
          <p className="academy-growing">{note ?? t("academy.quizNote")}</p>
        </>
      )}
    </div>
  );
}

function LessonView({
  lesson,
  done,
  step,
  dailyDoneToday,
  onFinish,
  onBack,
  onOpenLesson,
  onOpenReview,
  onOpenDaily,
  locale,
}: {
  lesson: Lesson;
  done: boolean;
  step: NextStep | null;
  dailyDoneToday: boolean;
  onFinish: () => void;
  onBack: () => void;
  onOpenLesson: (id: string) => void;
  onOpenReview: (id: string) => void;
  onOpenDaily: () => void;
  locale: "ar-EG" | "en";
}) {
  const { t, isRtl } = useI18n();
  const [fen, setFen] = useState(lesson.practice.fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [message, setMessage] = useState<"none" | "correct" | "wrong">("none");
  const [justFinished, setJustFinished] = useState(false);
  // Set when the player's move is the lesson's authored trap: the opponent answers it on the board.
  const [punish, setPunish] = useState<{ cost: { "ar-EG": string; en: string } } | null>(null);
  const trapTimer = useRef<number | null>(null);
  const panel = useRef<HTMLElement>(null);
  const game = useMemo(() => new Chess(fen), [fen]);
  const demo = useShowMe(lesson.practice.fen, lesson.practice);

  // Finishing the task puts the next step on screen; the person is taken to it and a screen reader
  // lands on the action itself instead of hunting for it further down the lesson.
  useEffect(() => {
    if (!done || !justFinished) return;
    panel.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    panel.current?.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
    setJustFinished(false);
  }, [done, justFinished]);

  function complete() {
    setJustFinished(true);
    onFinish();
  }

  function clearTrap() {
    if (trapTimer.current !== null) {
      window.clearTimeout(trapTimer.current);
      trapTimer.current = null;
    }
  }

  useEffect(() => clearTrap, []);

  function resetBoard(show: boolean) {
    clearTrap();
    setFen(lesson.practice.fen);
    setSelected(null);
    setMessage("none");
    setPunish(null);
    demo.setOn(show);
  }

  function pick(square: Square) {
    demo.setOn(false);
    if (message === "correct") return;
    const piece = game.get(square);
    if (selected) {
      const legal = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
      if (legal.length > 0) {
        // A promotion offers four moves to the same square; pick the one the lesson accepts.
        const move = legal.find((option) => lesson.practice.solutions.some((solution) => normalize(solution) === normalize(option.san))) ?? legal[0];
        const probe = new Chess(fen);
        const played = probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
        const ok = lesson.practice.solutions.some((solution) => normalize(solution) === normalize(played.san));
        setSelected(null);
        setFen(probe.fen());
        setMessage(ok ? "correct" : "wrong");
        // A wrong move that the position actually punishes: the opponent answers it on the board, so
        // the learner sees what the move cost instead of being told only that it was wrong.
        const trap = lesson.practice.trap;
        if (ok || !trap || normalize(trap.move) !== normalize(played.san)) {
          setPunish(null);
        } else {
          setPunish({ cost: trap.cost });
          if (trap.reply) {
            const answer = new Chess(probe.fen());
            try {
              answer.move(trap.reply);
              const answerFen = answer.fen();
              clearTrap();
              trapTimer.current = window.setTimeout(() => setFen(answerFen), 700);
            } catch {
              // An authored reply that does not fit its position is caught by tests/lessons.test.mjs.
            }
          }
        }
        // The board task is the lesson: solving it is what finishes the lesson.
        if (ok) complete();
        return;
      }
    }
    setSelected(piece && piece.color === game.turn() ? square : null);
  }

  const legalTargets = selected ? game.moves({ square: selected, verbose: true }).map((move) => move.to) : [];
  const target = step?.target ?? null;
  const kicker = !target
    ? ""
    : target.kind === "end"
      ? t("academy.courseDone")
      : step?.gate
        ? t("academy.reviewRequired")
        : target.kind === "level"
          ? t("academy.nextLevel")
          : t("academy.next");

  return (
    <div className="lesson-view" style={{ marginInline: "auto", width: "100%" }}>
      <button type="button" className="text-button lesson-back" onClick={onBack}>{t("academy.back")}</button>
      <h2>{lesson.title[locale]}</h2>
      <p className="lesson-goal">{lesson.goal[locale]}</p>
      <div className="lesson-points">
        <h3>{t("academy.points")}</h3>
        <ul className="check-list">{lesson.points[locale].map((point) => <li key={point}>{point}</li>)}</ul>
      </div>
      <div className="lesson-practice">
        <h3>{t("academy.practice")}</h3>
        <p>{lesson.practice.prompt[locale]}</p>
        <div className="lesson-board">
          <Board board={game.board()} flipped={false} selected={demo.info ? demo.info.from : selected} legalTargets={demo.info ? demo.info.legal : legalTargets} lastMove={null} markSquare={(lesson.practice.mark as Square | undefined) ?? null} demo={demo.info} disabled={message === "correct" || punish !== null} onSelect={pick} label={t("academy.practice")} />
        </div>
        {message === "correct" && (
          <p className="lesson-result lesson-ok" role="status">{lesson.practice.gain ? lesson.practice.gain[locale] : t("academy.correct")}</p>
        )}
        {message === "wrong" && (
          <p className="lesson-result lesson-bad" role="alert">
            {punish ? punish.cost[locale] : lesson.practice.why ? lesson.practice.why[locale] : t("academy.wrong")}
          </p>
        )}
        {done && message !== "correct" && <p className="lesson-result lesson-ok">{t("academy.alreadyDone")}</p>}
        {message !== "correct" && (
          <div className="lesson-actions">
            <button type="button" className="secondary-button show-me-button" onClick={() => resetBoard(true)}>{t("academy.showMe")}</button>
            <button type="button" className="text-button" onClick={() => resetBoard(false)}>{t("academy.reset")}</button>
          </div>
        )}
      </div>
      {done && step && (
        <section className="lesson-next" ref={panel} aria-labelledby="academy-next-label">
          <p className="lesson-result lesson-ok" role="status">{t("academy.markComplete")}</p>
          <p className="lesson-next-label" id="academy-next-label">{kicker}</p>
          {target && target.kind !== "end" ? (
            <>
              <p className="lesson-next-name">
                <span className="lesson-index" dir="ltr">{target.lesson.index}</span>{" "}
                <b>{target.lesson.title[locale]}</b>
              </p>
              {step.gate ? (
                <>
                  <p className="lesson-next-note">{t("academy.reviewGateNote", { from: step.gate.from, to: step.gate.to })}</p>
                  <button type="button" className="primary-button" onClick={() => onOpenReview(step.gate!.id)}>{t("academy.reviewStart")}</button>
                </>
              ) : (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => onOpenLesson(target.lesson.id)}
                  aria-label={`${t("academy.nextUp")}: ${target.lesson.title[locale]}`}
                >
                  {t("academy.nextUp")} <span aria-hidden="true">{isRtl ? "←" : "→"}</span>
                </button>
              )}
            </>
          ) : (
            <>
              <p className="lesson-next-note">{t("academy.courseDoneBody")}</p>
              <Link className="primary-button" to={pathFor("play")}>{t("academy.playGame")}</Link>
              <button type="button" className="text-button" onClick={onOpenDaily}>{dailyDoneToday ? t("academy.dailyAgain") : t("academy.dailyStart")}</button>
            </>
          )}
          <button type="button" className="text-button" onClick={onBack}>{t("academy.back")}</button>
        </section>
      )}
      {lesson.cta === "coach" && (
        <div className="lesson-actions">
          <Link className="secondary-button" to={pathFor("coach")}>{t("academy.openCoach")}</Link>
        </div>
      )}
      {!done && (
        <div className="lesson-finish">
          <button type="button" className="primary-button" onClick={complete}>{t("academy.markComplete")}</button>
        </div>
      )}
    </div>
  );
}
