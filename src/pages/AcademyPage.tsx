import { useEffect, useMemo, useState } from "react";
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
import { isLessonUnlocked, lessonsCoveredByQuiz, quizMarker } from "../features/academy/unlock.ts";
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
  const { t, locale } = useI18n();
  const [completed, setCompleted] = useState<string[]>(readCompleted);
  const [openId, setOpenId] = useState<string | null>(null);
  const [quizLevel, setQuizLevel] = useState<string | null>(null);
  const [pendingLessonId, setPendingLessonId] = useState<string | null>(null);
  const [dailyOpen, setDailyOpen] = useState(false);
  const todayKey = new Date().toLocaleDateString("en-CA");
  /** Lessons the staff have not hidden in the admin panel; the unlock chain still uses the full catalog. */
  const shownLessons = useVisibleContent(lessons, "lesson");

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

  function finish(id: string) {
    setCompleted((current) => {
      if (current.includes(id)) return current;
      const next = [...current, id];
      writeCompleted(next);
      void saveCompletedToAccount(next);
      return next;
    });
  }

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [openId, quizLevel, dailyOpen]);

  const levelOrder = levels.map((level) => level.id);
  const requested = openId ? shownLessons.find((lesson) => lesson.id === openId) ?? null : null;
  const open = requested && isLessonUnlocked(lessons, requested, completed, levelOrder) ? requested : null;
  const dailyToday = useMemo(() => dailyQuiz(todayKey, completed.filter((id) => !id.startsWith("daily:"))), [todayKey, dailyOpen]);
  const quizOpen = dailyOpen ? dailyToday : quizLevel ? quizForLevel(quizLevel) ?? null : null;
  const isLevelReady = (levelId: string) => completed.includes(quizMarker(levelId as never));
  const unlocked = (lesson: Lesson) => isLessonUnlocked(lessons, lesson, completed, levelOrder);

  /** Passing a level quiz opens that level and marks every earlier lesson as done. */
  function passQuiz(levelId: string) {
    setCompleted((current) => {
      const marker = quizMarker(levelId as never);
      const covered = lessonsCoveredByQuiz(lessons, levelId as never, levels);
      const next = Array.from(new Set([...current, marker, ...covered]));
      writeCompleted(next);
      void saveCompletedToAccount(next);
      return next;
    });
  }

  const stats = academyStats(completed, todayKey);
  const dailyDoneToday = completed.includes(dailyMarker(todayKey));

  function passDaily() {
    setCompleted((current) => {
      const marker = dailyMarker(todayKey);
      if (current.includes(marker)) return current;
      const next = [...current, marker];
      writeCompleted(next);
      void saveCompletedToAccount(next);
      return next;
    });
  }

  return (
    <section className="content-page academy-page">
      <PageHeading eyebrow={t("academy.eyebrow")} title={t("academy.title")} intro={t("academy.intro")} />
      {!quizOpen && !open && !requested && (
        <>
          <div className="academy-progress" role="status">
            <strong>{completed.filter((id) => shownLessons.some((lesson) => lesson.id === id)).length}</strong>
            <span>{t("academy.progressOf")} {shownLessons.length}</span>
          </div>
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
      {requested && !open && !quizOpen && (
        <div className="account-note locked-panel" role="alert">
          <p><strong>{requested.title[locale]}</strong> 🔒</p>
          <p>{t("academy.lockedNote")}</p>
          <div className="lesson-actions">
            <button type="button" className="primary-button" onClick={() => { setPendingLessonId(requested.id); setQuizLevel(requested.level); }}>{t("academy.takeQuiz")}</button>
            <button type="button" className="text-button" onClick={() => setOpenId(null)}>{t("academy.back")}</button>
          </div>
        </div>
      )}
      {quizOpen ? (
        <QuizView quiz={quizOpen} onPass={() => (dailyOpen ? passDaily() : passQuiz(quizOpen.level))} onBack={() => { setQuizLevel(null); setPendingLessonId(null); setDailyOpen(false); }} locale={locale} daily={dailyOpen} continueLabel={pendingLessonId ? t("academy.quizContinue") : undefined} />
      ) : open ? (
        <LessonView lesson={open} done={completed.includes(open.id)} onFinish={() => finish(open.id)} onBack={() => setOpenId(null)} locale={locale} />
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
                  <span className="level-count" dir="ltr">{doneInLevel} / {inLevel.length}</span>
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
                        <span className="path-count" dir="ltr">{doneInPath} / {pathLessons.length}</span>
                      </header>
                      <ul className="lesson-list">
                        {pathLessons.map((lesson) => {
                          const done = completed.includes(lesson.id);
                          const isNext = nextLesson?.id === lesson.id;
                          return (
                            <li key={lesson.id} className={`lesson-card ${done ? "lesson-done" : ""} ${isNext ? "lesson-next" : ""} ${unlocked(lesson) ? "" : "lesson-blocked"}`}>
                              <div className="lesson-top">
                                <span className="lesson-index">{lesson.index}</span>
                                <b aria-hidden="true">{lesson.icon}</b>
                                {done && <span className="lesson-badge">{t("academy.completed")}</span>}
                                {isNext && !done && <span className="lesson-badge lesson-badge-next">{t("academy.next")}</span>}
                              </div>
                              <h2>{lesson.title[locale]}</h2>
                              <p>{lesson.goal[locale]}</p>
                              {unlocked(lesson) ? (
                                <button type="button" className="primary-button" onClick={() => setOpenId(lesson.id)}>
                                  {done ? t("academy.review") : t("academy.start")} <span aria-hidden="true">&#8599;</span>
                                </button>
                              ) : (
                                <button type="button" className="primary-button lesson-locked" onClick={() => setOpenId(lesson.id)}>
                                  {t("academy.locked")} <span aria-hidden="true">🔒</span>
                                </button>
                              )}
                            </li>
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
    </section>
  );
}

function QuizView({ quiz, onPass, onBack, locale, continueLabel, daily }: { daily?: boolean; quiz: Quiz; onPass: () => void; onBack: () => void; locale: "ar-EG" | "en"; continueLabel?: string }) {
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
          <p className="lesson-result lesson-ok">{daily ? t("academy.dailyPassed") : t("academy.quizPassed")}</p>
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
          <p className="academy-growing">{t("academy.quizNote")}</p>
        </>
      )}
    </div>
  );
}

function LessonView({ lesson, done, onFinish, onBack, locale }: { lesson: Lesson; done: boolean; onFinish: () => void; onBack: () => void; locale: "ar-EG" | "en" }) {
  const { t } = useI18n();
  const [fen, setFen] = useState(lesson.practice.fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [message, setMessage] = useState<"none" | "correct" | "wrong">("none");
  const game = useMemo(() => new Chess(fen), [fen]);
  const demo = useShowMe(lesson.practice.fen, lesson.practice);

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
        return;
      }
    }
    setSelected(piece && piece.color === game.turn() ? square : null);
  }

  const legalTargets = selected ? game.moves({ square: selected, verbose: true }).map((move) => move.to) : [];

  return (
    <div className="lesson-view">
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
          <Board board={game.board()} flipped={false} selected={demo.info ? demo.info.from : selected} legalTargets={demo.info ? demo.info.legal : legalTargets} lastMove={null} markSquare={(lesson.practice.mark as Square | undefined) ?? null} demo={demo.info} disabled={message === "correct"} onSelect={pick} label={t("academy.practice")} />
        </div>
        {message === "correct" && <p className="lesson-result lesson-ok" role="status">{t("academy.correct")}</p>}
        {message === "wrong" && <p className="lesson-result lesson-bad" role="alert">{t("academy.wrong")}</p>}
        {message !== "correct" && (
          <div className="lesson-actions">
            <button type="button" className="secondary-button show-me-button" onClick={() => { setFen(lesson.practice.fen); setSelected(null); setMessage("none"); demo.setOn(true); }}>{t("academy.showMe")}</button>
            <button type="button" className="text-button" onClick={() => { setFen(lesson.practice.fen); setSelected(null); setMessage("none"); demo.setOn(false); }}>{t("academy.reset")}</button>
          </div>
        )}
      </div>
      {lesson.cta === "coach" && (
        <div className="lesson-actions">
          <Link className="secondary-button" to={pathFor("coach")}>{t("academy.openCoach")}</Link>
        </div>
      )}
      <div className="lesson-finish">
        {done ? <p className="lesson-result lesson-ok">{t("academy.alreadyDone")}</p> : <button type="button" className="primary-button" onClick={onFinish}>{t("academy.markComplete")}</button>}
      </div>
    </div>
  );
}
