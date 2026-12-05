import { useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board } from "../components/Board.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { lessons, levels, type Lesson } from "../content/lessons.ts";
import { useI18n } from "../i18n/index.tsx";
import { loadCompletedFromAccount, readCompleted, saveCompletedToAccount, writeCompleted } from "../features/academy/progress.ts";

function normalize(san: string): string {
  return san.replace(/[+#!?]/g, "");
}

export function AcademyPage() {
  const { t, locale } = useI18n();
  const [completed, setCompleted] = useState<string[]>(readCompleted);
  const [openId, setOpenId] = useState<string | null>(null);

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

  const open = openId ? lessons.find((lesson) => lesson.id === openId) ?? null : null;

  return (
    <section className="content-page academy-page">
      <PageHeading eyebrow={t("academy.eyebrow")} title={t("academy.title")} intro={t("academy.intro")} />
      <div className="academy-progress" role="status">
        <strong>{completed.length}</strong>
        <span>{t("academy.progressOf")} {lessons.length}</span>
      </div>
      <p className="academy-growing">{t("academy.growing")}</p>
      {open ? (
        <LessonView lesson={open} done={completed.includes(open.id)} onFinish={() => finish(open.id)} onBack={() => setOpenId(null)} locale={locale} />
      ) : (
        <div className="level-stack">
          {levels.map((level) => {
            const inLevel = lessons.filter((lesson) => lesson.level === level.id);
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
                  <span className="level-count">{doneInLevel} / {inLevel.length}</span>
                </header>
                <ul className="lesson-list">
                  {inLevel.map((lesson) => {
                    const done = completed.includes(lesson.id);
                    const isNext = nextLesson?.id === lesson.id;
                    return (
                      <li key={lesson.id} className={`lesson-card ${done ? "lesson-done" : ""} ${isNext ? "lesson-next" : ""}`}>
                        <div className="lesson-top">
                          <span className="lesson-index">{lesson.index}</span>
                          <b aria-hidden="true">{lesson.icon}</b>
                          {done && <span className="lesson-badge">{t("academy.completed")}</span>}
                          {isNext && !done && <span className="lesson-badge lesson-badge-next">{t("academy.next")}</span>}
                        </div>
                        <h2>{lesson.title[locale]}</h2>
                        <p>{lesson.goal[locale]}</p>
                        <button type="button" className="primary-button" onClick={() => setOpenId(lesson.id)}>
                          {done ? t("academy.review") : t("academy.start")} <span aria-hidden="true">&#8599;</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

function LessonView({ lesson, done, onFinish, onBack, locale }: { lesson: Lesson; done: boolean; onFinish: () => void; onBack: () => void; locale: "ar-EG" | "en" }) {
  const { t } = useI18n();
  const [fen, setFen] = useState(lesson.practice.fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [message, setMessage] = useState<"none" | "correct" | "wrong">("none");
  const [showHint, setShowHint] = useState(false);
  const game = useMemo(() => new Chess(fen), [fen]);

  function pick(square: Square) {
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
          <Board board={game.board()} flipped={false} selected={selected} legalTargets={legalTargets} lastMove={null} disabled={message === "correct"} onSelect={pick} label={t("academy.practice")} />
        </div>
        {message === "correct" && <p className="lesson-result lesson-ok" role="status">{t("academy.correct")}</p>}
        {message === "wrong" && <p className="lesson-result lesson-bad" role="alert">{t("academy.wrong")}</p>}
        {message !== "correct" && (
          <div className="lesson-actions">
            <button type="button" className="secondary-button" onClick={() => setShowHint(true)}>{t("academy.hint")}</button>
            <button type="button" className="text-button" onClick={() => { setFen(lesson.practice.fen); setSelected(null); setMessage("none"); }}>{t("academy.reset")}</button>
          </div>
        )}
        {showHint && message !== "correct" && <p className="lesson-hint">{lesson.practice.hint[locale]}</p>}
      </div>
      <div className="lesson-finish">
        {done ? <p className="lesson-result lesson-ok">{t("academy.alreadyDone")}</p> : <button type="button" className="primary-button" onClick={onFinish}>{t("academy.markComplete")}</button>}
      </div>
    </div>
  );
}
