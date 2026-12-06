import { useCallback, useEffect, useState } from "react";
import { useI18n } from "../../../i18n/index.tsx";
import { PuzzleAuthor } from "./PuzzleAuthor.tsx";
import {
  loadPuzzleRows,
  loadPuzzleSummary,
  setPuzzleActive,
  type AdminFail,
  type PuzzleRow,
  type PuzzleStatusFilter,
  type PuzzleSummary,
} from "./api.ts";

/**
 * Puzzle management for the admin panel.
 *
 * Everything shown here comes from the database, not from the shipped bundle: an administrator
 * sees the puzzles the server will actually accept, with their real attempt counts, and publish
 * or unpublish them. The permission is decided by the database on every call, so mounting this
 * component anywhere never grants anything.
 */

const WORDS = {
  "ar-EG": {
    title: "إدارة الألغاز",
    intro: "كل لغز هنا من قاعدة البيانات مع محاولات اللاعبين الحقيقية. الإيقاف بيخفي اللغز من غير ما يمسح محاولات حد.",
    total: "كل الألغاز",
    active: "ظاهر",
    inactive: "موقوف",
    attempts: "محاولات",
    solved: "حلول",
    search: "دوّر بكود اللغز",
    theme: "النوع",
    status: "الحالة",
    all: "الكل",
    themes: { tactic: "تكتيك", mate: "كش مات", attack: "هجوم", defense: "دفاع", endgame: "نهايات" },
    edit: "تعديل",
    publish: "شغّل",
    unpublish: "وقّف",
    empty: "مفيش ألغاز بالفلتر ده.",
    loading: "بنجهّز القائمة…",
    forbidden: "مش من صلاحيتك.",
    invalid: "طلب غير صالح.",
    offline: "مفيش اتصال.",
    failed: "حصلت مشكلة، جرّب تاني.",
    level: "مستوى",
    solvedRate: "نسبة الحل",
    noAttempts: "لسه محدش جرّبه",
  },
  en: {
    title: "Puzzle management",
    intro: "Every puzzle here comes from the database with the players' real attempts. Unpublishing hides a puzzle and keeps every attempt.",
    total: "All puzzles",
    active: "Live",
    inactive: "Unpublished",
    attempts: "Attempts",
    solved: "Solves",
    search: "Search by puzzle id",
    theme: "Theme",
    status: "Status",
    all: "All",
    themes: { tactic: "Tactic", mate: "Mate", attack: "Attack", defense: "Defence", endgame: "Endgame" },
    edit: "Edit",
    publish: "Publish",
    unpublish: "Unpublish",
    empty: "No puzzles match this filter.",
    loading: "Loading the list…",
    forbidden: "Not your permission.",
    invalid: "Invalid request.",
    offline: "Offline.",
    failed: "Something went wrong, try again.",
    level: "Level",
    solvedRate: "Solve rate",
    noAttempts: "Nobody has tried it yet",
  },
} as const;

const THEMES = ["tactic", "mate", "attack", "defense", "endgame"] as const;
const STATUSES: PuzzleStatusFilter[] = ["all", "active", "inactive"];

export function PuzzleAdmin() {
  const { locale } = useI18n();
  const words = WORDS[locale === "ar-EG" ? "ar-EG" : "en"];

  const [summary, setSummary] = useState<PuzzleSummary | null>(null);
  const [rows, setRows] = useState<PuzzleRow[]>([]);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<string | null>(null);
  const [status, setStatus] = useState<PuzzleStatusFilter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminFail | null>(null);
  const [ready, setReady] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const refresh = useCallback(async (nextQuery: string, nextTheme: string | null, nextStatus: PuzzleStatusFilter) => {
    setBusy(true);
    const [list, totals] = await Promise.all([
      loadPuzzleRows(nextQuery, nextTheme, nextStatus),
      loadPuzzleSummary(),
    ]);
    if (!list.ok) {
      setError(list.reason);
      setRows([]);
    } else {
      setError(null);
      setRows(list.value ?? []);
    }
    if (totals.ok) setSummary(totals.value);
    setReady(true);
    setBusy(false);
  }, []);

  useEffect(() => {
    void refresh("", null, "all");
  }, [refresh]);

  const toggle = async (row: PuzzleRow) => {
    setBusy(true);
    const result = await setPuzzleActive(row.id, !row.active);
    if (!result.ok) {
      setError(result.reason);
      setBusy(false);
      return;
    }
    setError(null);
    await refresh(query, theme, status);
  };

  const rate = (row: PuzzleRow) => (row.attempts === 0 ? words.noAttempts : `${Math.round((row.solved / row.attempts) * 100)}%`);

  return (
    <section className="puzzle-admin" aria-labelledby="puzzle-admin-title">
      <h2 id="puzzle-admin-title" className="admin-heading">{words.title}</h2>
      <p className="account-note">{words.intro}</p>

      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginBlock: 12 }}>
          {[
            [summary.total, words.total],
            [summary.active, words.active],
            [summary.inactive, words.inactive],
            [summary.attempts, words.attempts],
            [summary.solved, words.solved],
          ].map(([value, label]) => (
            <div
              key={String(label)}
              style={{ border: "1px solid var(--line, #e2ded4)", borderRadius: 12, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 2 }}
            >
              <strong style={{ fontSize: 20 }}>{value}</strong>
              <span style={{ fontSize: 12, opacity: 0.75 }}>{label}</span>
            </div>
          ))}
        </div>
      )}

      <div className="puzzle-admin-filters">
        <label style={{ display: "flex", flexDirection: "column", gap: 6, marginBlock: 8 }}>
          <span style={{ fontSize: 13, opacity: 0.8 }}>{words.search}</span>
          <input
            style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line, #e2ded4)", font: "inherit" }}
            type="search"
            dir="ltr"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onBlur={() => void refresh(query, theme, status)}
            onKeyDown={(event) => { if (event.key === "Enter") void refresh(query, theme, status); }}
          />
        </label>
        <div className="admin-filters" role="group" aria-label={words.theme}>
          <button type="button" className={theme === null ? "chosen" : ""} onClick={() => { setTheme(null); void refresh(query, null, status); }}>
            {words.all}
          </button>
          {THEMES.map((value) => (
            <button key={value} type="button" className={theme === value ? "chosen" : ""} onClick={() => { setTheme(value); void refresh(query, value, status); }}>
              {words.themes[value]}
            </button>
          ))}
        </div>
        <div className="admin-filters" role="group" aria-label={words.status}>
          {STATUSES.map((value) => (
            <button key={value} type="button" className={status === value ? "chosen" : ""} onClick={() => { setStatus(value); void refresh(query, theme, value); }}>
              {value === "all" ? words.all : value === "active" ? words.active : words.inactive}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="account-error" role="status">{words[error]}</p>}
      {!ready && <p className="account-note">{words.loading}</p>}
      {ready && rows.length === 0 && !error && <p className="account-note">{words.empty}</p>}

      <ul className="admin-content-list puzzle-admin-list">
        {rows.map((row) => (
          <li key={row.id} className={row.active ? "" : "is-off"}>
            <span className="admin-user-email" dir="ltr">{row.id}</span>
            <span className="admin-user-meta">
              {words.themes[row.theme as (typeof THEMES)[number]] ?? row.theme} · {words.level} {row.level} · {row.rating} ·{" "}
              {words.attempts} {row.attempts} · {words.solvedRate} {rate(row)}
            </span>
            {!row.active && <span className="role-pill role-suspended">{words.inactive}</span>}
            <button type="button" className="secondary-button" disabled={busy} onClick={() => void toggle(row)}>
              {row.active ? words.unpublish : words.publish}
            </button>
            <button type="button" className="text-button" onClick={() => setEditingId(row.id)}>{words.edit}</button>
          </li>
        ))}
      </ul>

      <PuzzleAuthor editingId={editingId} onEditingChange={setEditingId} onSaved={() => void refresh(query, theme, status)} />
    </section>
  );
}

export default PuzzleAdmin;
