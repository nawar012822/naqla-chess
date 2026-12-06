import { useCallback, useEffect, useMemo, useState } from "react";
import { Board } from "../../../components/Board.tsx";
import { puzzles as shippedBank } from "../../../content/puzzles.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { levelForRating } from "../rating.ts";
import { deletePuzzle, loadAuthoredPuzzle, savePuzzle, type AdminFail } from "./api.ts";
import {
  AUTHORING_THEMES,
  EMPTY_DRAFT,
  IMPORT_COLUMNS,
  checkDraft,
  dryRunImport,
  previewPosition,
  type DraftCheck,
  type ImportReport,
  type Problem,
  type PuzzleDraft,
} from "./validate.ts";

/**
 * Authoring for puzzles: create one, edit one, or paste a set.
 *
 * Nothing is written until the position is valid and shown as a player will see it. The checks run
 * in the browser because they need a chess engine (is the FEN real, is every move of the line legal
 * from the position it is played from, does a mate puzzle end in mate); the database repeats the
 * checks it can do on its own, so a call that skips this screen is still refused.
 */

const WORDS = {
  "ar-EG": {
    heading: "لغز جديد أو تعديل لغز",
    intro: "اكتب اللغز وشوفه زي ما اللاعب هيشوفه قبل ما يتحفظ. مفيش حاجة بتتحفظ وهي مكسورة.",
    newPuzzle: "لغز جديد",
    importMode: "استيراد مجموعة",
    editMode: "تعديل لغز",
    id: "الكود (حروف إنجليزي صغيرة وأرقام وشرطات)",
    theme: "النوع",
    rating: "الصعوبة",
    level: "المستوى",
    fen: "الموضع (FEN)",
    moves: "خط الحل (نقلات UCI بينها مسافة)",
    titleAr: "العنوان بالعربي",
    titleEn: "العنوان بالإنجليزي",
    goalAr: "المطلوب بالعربي",
    goalEn: "المطلوب بالإنجليزي",
    explainAr: "الشرح بالعربي",
    explainEn: "الشرح بالإنجليزي",
    active: "ظاهر للاعبين",
    save: "احفظ اللغز",
    saving: "بنحفظ…",
    delete: "امسح اللغز",
    deleting: "بنمسح…",
    preview: "زي ما اللاعب هيشوفه",
    youAre: "أنت",
    yourMove: "دورك",
    problems: "لسه فيه مشاكل:",
    warnings: "ملاحظة:",
    saved: "اتحفظ اللغز.",
    shippedNote: "اللغز ده من بنك الألغاز الأصلي: نصه في الكود مش في قاعدة البيانات، فمش بيتعدل من هنا. تقدر توقفه أو تشغله من القائمة.",
    deleted: "اتمسح اللغز.",
    confirmDelete: "متأكد إنك عايز تمسح اللغز ده؟ المحاولات المسجلة بتمنع المسح.",
    importHeading: "استيراد مجموعة",
    importHint: "سطر لكل لغز، والعمود بيفصل بينهم |",
    importColumns: IMPORT_COLUMNS,
    dryRun: "افحص من غير ما تكتب",
    write: "اكتب الصالح",
    writing: "بنكتب…",
    total: "الأسطر",
    valid: "سليم",
    invalid: "فيه مشاكل",
    written: "اتكتب",
    problemsCodes: {
      "id-shape": "الكود لازم حروف إنجليزي صغيرة وأرقام وشرطات، ٣ حروف على الأقل.",
      "id-taken": "الكود ده مستخدم في بنك الألغاز الأصلي.",
      "id-duplicate": "الكود ده متكرر في نفس القائمة.",
      theme: "النوع مش معروف.",
      rating: "الصعوبة لازم بين ٤٠٠ و٣٠٠٠.",
      fen: "الموضع مش FEN سليم.",
      "fen-mated": "الموضع نفسه كش مات، مفيش نقلات تتحل.",
      "fen-stalemate": "الموضع نفسه تعادل بالحصار.",
      "line-empty": "محتاج خط حل.",
      "line-shape": "فيه نقلة مش مكتوبة صح (زي e2e4).",
      "line-ends-on-reply": "الخط لازم ينتهي بنقلة اللاعب، مش بنقلة الخصم.",
      "line-illegal": "نقلة في الخط مش قانونية في الموضع.",
      "mate-not-mate": "النوع كش مات والخط مش بينتهي بكش مات.",
      "goal-missing": "محتاج المطلوب بالعربي أو بالإنجليزي.",
      columns: "السطر ناقص أعمدة.",
      "no-deep-proof": "الخط بيتلعب صح، لكن الفحص العميق (depth 20) اللي بنك الألغاز بيعديه مش متاح هنا.",
    } as Record<string, string>,
    fail: { forbidden: "مش من صلاحيتك.", invalid: "الطلب مرفوض: راجع اللغز.", offline: "مفيش اتصال.", failed: "حصلت مشكلة، جرّب تاني." } as Record<AdminFail, string>,
    themes: { tactic: "تكتيك", mate: "كش مات", attack: "هجوم", defense: "دفاع", endgame: "نهايات" } as Record<string, string>,
    side: { w: "الأبيض", b: "الأسود" } as Record<string, string>,
  },
  en: {
    heading: "Create or edit a puzzle",
    intro: "Write the puzzle and look at it the way a player will before it is saved. Nothing is saved while it is broken.",
    newPuzzle: "New puzzle",
    importMode: "Import a set",
    editMode: "Edit a puzzle",
    id: "Id (lowercase letters, digits, dashes)",
    theme: "Theme",
    rating: "Difficulty",
    level: "Level",
    fen: "Position (FEN)",
    moves: "Solution line (UCI moves, space separated)",
    titleAr: "Title in Arabic",
    titleEn: "Title in English",
    goalAr: "Goal in Arabic",
    goalEn: "Goal in English",
    explainAr: "Explanation in Arabic",
    explainEn: "Explanation in English",
    active: "Visible to players",
    save: "Save the puzzle",
    saving: "Saving…",
    delete: "Delete the puzzle",
    deleting: "Deleting…",
    preview: "As a player will see it",
    youAre: "You are",
    yourMove: "your move",
    problems: "Still broken:",
    warnings: "Note:",
    saved: "Puzzle saved.",
    shippedNote: "This puzzle comes from the shipped bank: its text lives in the code, not in the database, so it cannot be edited here. Publish or unpublish it from the list.",
    deleted: "Puzzle deleted.",
    confirmDelete: "Delete this puzzle? Recorded attempts block a delete.",
    importHeading: "Import a set",
    importHint: "One puzzle per line, columns separated by |",
    importColumns: IMPORT_COLUMNS,
    dryRun: "Check without writing",
    write: "Write the valid ones",
    writing: "Writing…",
    total: "lines",
    valid: "valid",
    invalid: "broken",
    written: "written",
    problemsCodes: {
      "id-shape": "The id needs lowercase letters, digits and dashes, at least three characters.",
      "id-taken": "That id already belongs to a puzzle in the shipped bank.",
      "id-duplicate": "That id appears twice in this list.",
      theme: "Unknown theme.",
      rating: "Difficulty must be between 400 and 3000.",
      fen: "That is not a usable FEN.",
      "fen-mated": "The position is already checkmate, so there is nothing to solve.",
      "fen-stalemate": "The position is already stalemate.",
      "line-empty": "A solution line is required.",
      "line-shape": "A move is not written as a UCI move (like e2e4).",
      "line-ends-on-reply": "The line must end on the solver's move, not the opponent's reply.",
      "line-illegal": "A move in the line is not legal in the position.",
      "mate-not-mate": "The theme is mate but the line does not end in checkmate.",
      "goal-missing": "A goal in Arabic or English is required.",
      columns: "The line is missing columns.",
      "no-deep-proof": "The line replays, but the depth-20 engine proof the shipped bank carries is not available here.",
    } as Record<string, string>,
    fail: { forbidden: "Not your permission.", invalid: "The request was refused: check the puzzle.", offline: "Offline.", failed: "Something went wrong, try again." } as Record<AdminFail, string>,
    themes: { tactic: "Tactic", mate: "Mate", attack: "Attack", defense: "Defence", endgame: "Endgame" } as Record<string, string>,
    side: { w: "White", b: "Black" } as Record<string, string>,
  },
} as const;

const shippedIds = shippedBank.map((puzzle) => puzzle.id);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="puzzle-author-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function PuzzleAuthor({ editingId, onEditingChange, onSaved }: { editingId: string | null; onEditingChange: (id: string | null) => void; onSaved: () => void }) {
  const { locale } = useI18n();
  const words = WORDS[locale === "ar-EG" ? "ar-EG" : "en"];

  const [draft, setDraft] = useState<PuzzleDraft>(EMPTY_DRAFT);
  const [creating, setCreating] = useState(true);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<AdminFail | null>(null);
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"single" | "import">("single");
  const [paste, setPaste] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [written, setWritten] = useState<number | null>(null);

  const check: DraftCheck = useMemo(() => checkDraft(draft, { creating, shippedIds }), [draft, creating]);
  /** A shipped puzzle is edited in the code, not here: its text is not in the database at all. */
  const shipped = !creating && shippedIds.includes(draft.id.trim());
  const preview = useMemo(() => previewPosition(draft.fen.trim()), [draft.fen]);

  const loadIntoEditor = useCallback(async (id: string) => {
    setBusy(true);
    setFail(null);
    setNotice("");
    const result = await loadAuthoredPuzzle(id);
    setBusy(false);
    if (!result.ok) {
      setFail(result.reason);
      return;
    }
    const row = result.value;
    setDraft({
      id: row.id,
      theme: row.theme,
      rating: String(row.rating),
      fen: row.fen,
      moves: (row.line ?? []).join(" "),
      titleAr: row.titleAr ?? "",
      titleEn: row.titleEn ?? "",
      goalAr: row.goalAr ?? "",
      goalEn: row.goalEn ?? "",
      explainAr: row.explainAr ?? "",
      explainEn: row.explainEn ?? "",
    });
    setActive(row.active);
    setCreating(false);
    setMode("single");
    setReport(null);
    setWritten(null);
  }, []);

  useEffect(() => {
    if (editingId) void loadIntoEditor(editingId);
  }, [editingId, loadIntoEditor]);

  function reset() {
    setDraft(EMPTY_DRAFT);
    setCreating(true);
    setActive(true);
    setFail(null);
    setNotice("");
    setReport(null);
    setWritten(null);
    onEditingChange(null);
  }

  function edit(patch: Partial<PuzzleDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setNotice("");
  }

  async function submit() {
    if (!check.ok) return;
    setBusy(true);
    setFail(null);
    const result = await savePuzzle({
      id: draft.id.trim(),
      theme: draft.theme,
      rating: Number(draft.rating),
      fen: draft.fen.trim(),
      line: check.line,
      titleAr: draft.titleAr.trim(),
      titleEn: draft.titleEn.trim(),
      goalAr: draft.goalAr.trim(),
      goalEn: draft.goalEn.trim(),
      explainAr: draft.explainAr.trim(),
      explainEn: draft.explainEn.trim(),
      active,
      creating,
    });
    setBusy(false);
    if (!result.ok) {
      setFail(result.reason);
      return;
    }
    setNotice(words.saved);
    setCreating(false);
    onSaved();
  }

  async function remove() {
    if (!window.confirm(words.confirmDelete)) return;
    setBusy(true);
    setFail(null);
    const result = await deletePuzzle(draft.id.trim());
    setBusy(false);
    if (!result.ok) {
      setFail(result.reason);
      return;
    }
    // Clear the form first, then say what happened: reset() empties the notice, so the message has
    // to be written after it or the administrator sees a silent panel after a delete.
    reset();
    setNotice(words.deleted);
    onSaved();
  }

  function runDry() {
    setWritten(null);
    setReport(dryRunImport(paste, { shippedIds }));
  }

  async function writeValid() {
    if (!report) return;
    setBusy(true);
    setFail(null);
    let count = 0;
    for (const row of report.drafts) {
      const single = checkDraft(row, { creating: true, shippedIds });
      if (!single.ok) continue;
      const result = await savePuzzle({
        id: row.id.trim(),
        theme: row.theme,
        rating: Number(row.rating),
        fen: row.fen.trim(),
        line: single.line,
        titleAr: row.titleAr.trim(),
        titleEn: row.titleEn.trim(),
        goalAr: row.goalAr.trim(),
        goalEn: row.goalEn.trim(),
        explainAr: row.explainAr.trim(),
        explainEn: row.explainEn.trim(),
        active: true,
        creating: true,
      });
      if (result.ok) count += 1;
    }
    setBusy(false);
    setWritten(count);
    onSaved();
  }

  const problemText = (problem: Problem) =>
    (words.problemsCodes[problem.code] ?? problem.code) + (problem.detail ? ` (${problem.detail})` : "");

  return (
    <section className="puzzle-author" aria-labelledby="puzzle-author-title">
      <h3 id="puzzle-author-title" className="admin-heading">{words.heading}</h3>
      <p className="account-note">{words.intro}</p>

      <div className="admin-filters" role="group" aria-label={words.heading}>
        <button type="button" className={mode === "single" ? "chosen" : ""} onClick={() => setMode("single")}>
          {creating ? words.newPuzzle : words.editMode}
        </button>
        <button type="button" className={mode === "import" ? "chosen" : ""} onClick={() => setMode("import")}>
          {words.importMode}
        </button>
      </div>

      {fail && <p className="account-error" role="status">{words.fail[fail]}</p>}
      {notice && <p className="account-note" role="status">{notice}</p>}

      {mode === "single" ? (
        <>
          <div className="puzzle-author-grid">
            <Field label={words.id}>
              <input dir="ltr" type="text" value={draft.id} disabled={!creating} onChange={(event) => edit({ id: event.target.value })} />
            </Field>
            <Field label={words.rating}>
              <input dir="ltr" type="number" min={400} max={3000} value={draft.rating} onChange={(event) => edit({ rating: event.target.value })} />
            </Field>
          </div>
          <p className="puzzle-author-level">{words.level}: {levelForRating(Number(draft.rating) || 800)}</p>

          <div className="admin-filters" role="group" aria-label={words.theme}>
            {AUTHORING_THEMES.map((theme) => (
              <button key={theme} type="button" className={draft.theme === theme ? "chosen" : ""} onClick={() => edit({ theme })}>
                {words.themes[theme]}
              </button>
            ))}
          </div>

          <Field label={words.fen}>
            <textarea dir="ltr" rows={2} value={draft.fen} onChange={(event) => edit({ fen: event.target.value })} />
          </Field>
          <Field label={words.moves}>
            <textarea dir="ltr" rows={2} value={draft.moves} onChange={(event) => edit({ moves: event.target.value })} />
          </Field>

          <div className="puzzle-author-grid">
            <Field label={words.titleAr}><input type="text" value={draft.titleAr} onChange={(event) => edit({ titleAr: event.target.value })} /></Field>
            <Field label={words.titleEn}><input dir="ltr" type="text" value={draft.titleEn} onChange={(event) => edit({ titleEn: event.target.value })} /></Field>
            <Field label={words.goalAr}><textarea rows={2} value={draft.goalAr} onChange={(event) => edit({ goalAr: event.target.value })} /></Field>
            <Field label={words.goalEn}><textarea dir="ltr" rows={2} value={draft.goalEn} onChange={(event) => edit({ goalEn: event.target.value })} /></Field>
            <Field label={words.explainAr}><textarea rows={2} value={draft.explainAr} onChange={(event) => edit({ explainAr: event.target.value })} /></Field>
            <Field label={words.explainEn}><textarea dir="ltr" rows={2} value={draft.explainEn} onChange={(event) => edit({ explainEn: event.target.value })} /></Field>
          </div>

          <label className="puzzle-author-check">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
            <span>{words.active}</span>
          </label>

          {shipped && <p className="puzzle-author-warnings" role="status">{words.shippedNote}</p>}

          {check.problems.length > 0 && (
            <div className="puzzle-author-problems" role="status">
              <strong>{words.problems}</strong>
              <ul>{check.problems.map((problem, index) => <li key={`${problem.code}-${index}`}>{problemText(problem)}</li>)}</ul>
            </div>
          )}
          {check.warnings.length > 0 && (
            <div className="puzzle-author-warnings" role="status">
              <strong>{words.warnings}</strong>
              <ul>{check.warnings.map((problem, index) => <li key={`${problem.code}-${index}`}>{problemText(problem)}</li>)}</ul>
            </div>
          )}

          {preview && (
            <div className="puzzle-author-preview">
              <p className="puzzle-author-preview-title">{words.preview}</p>
              <p className="online-status online-status-mine puzzle-turn" role="status">
                {words.youAre} {words.side[preview.sideToMove]} · {words.yourMove}
              </p>
              <div className="puzzle-board">
                <Board
                  board={preview.board}
                  flipped={preview.sideToMove === "b"}
                  selected={null}
                  legalTargets={[]}
                  lastMove={null}
                  disabled
                  onSelect={() => undefined}
                  label={words.preview}
                />
              </div>
              {(draft.goalAr.trim() || draft.goalEn.trim()) && (
                <p className="puzzle-solve-goal">{locale === "ar-EG" ? draft.goalAr.trim() || draft.goalEn.trim() : draft.goalEn.trim() || draft.goalAr.trim()}</p>
              )}
            </div>
          )}

          <div className="puzzle-actions">
            <button type="button" className="primary-button" disabled={busy || !check.ok || shipped} onClick={() => void submit()}>
              {busy ? words.saving : words.save}
            </button>
            {!creating && (
              <button type="button" className="secondary-button" disabled={busy} onClick={() => void remove()}>
                {busy ? words.deleting : words.delete}
              </button>
            )}
            <button type="button" className="text-button" onClick={reset}>{words.newPuzzle}</button>
          </div>
        </>
      ) : (
        <>
          <p className="account-note">
            {words.importHint} — <span dir="ltr">{words.importColumns}</span>
          </p>
          <Field label={words.importHeading}>
            <textarea dir="ltr" rows={8} value={paste} onChange={(event) => { setPaste(event.target.value); setReport(null); setWritten(null); }} />
          </Field>
          <div className="puzzle-actions">
            <button type="button" className="secondary-button" disabled={busy || paste.trim() === ""} onClick={runDry}>{words.dryRun}</button>
            <button
              type="button"
              className="primary-button"
              disabled={busy || !report || report.valid === 0}
              onClick={() => void writeValid()}
            >
              {busy ? words.writing : `${words.write} (${report?.valid ?? 0})`}
            </button>
          </div>
          {report && (
            <div className="puzzle-author-report" role="status">
              <p>
                {words.total} {report.total} · {words.valid} {report.valid} · {words.invalid} {report.invalid}
              </p>
              {report.rows.filter((row) => row.problems.length > 0).length > 0 && (
                <ul>
                  {report.rows.filter((row) => row.problems.length > 0).slice(0, 8).map((row) => (
                    <li key={row.index} dir="ltr">
                      #{row.index} {row.id || "—"}: {row.problems.map((problem) => problemText(problem)).join(" · ")}
                    </li>
                  ))}
                </ul>
              )}
              {written !== null && <p>{words.written} {written}</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default PuzzleAuthor;
