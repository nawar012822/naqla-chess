import type { MoveCategory } from "../lib/analysis.ts";

export type EvalPoint = {
  ply: number;
  /** Evaluation from White's side, in centipawns. Null when the engine gave no score. */
  scoreCp: number | null;
  category: MoveCategory;
};

const WIDTH = 640;
const HEIGHT = 160;
const PAD_X = 6;
const PAD_Y = 10;
/** Evaluations beyond this are clamped so one mate does not flatten the whole curve. */
const CLAMP_CP = 600;

function yFor(scoreCp: number): number {
  const clamped = Math.max(-CLAMP_CP, Math.min(CLAMP_CP, scoreCp));
  const ratio = (clamped + CLAMP_CP) / (2 * CLAMP_CP);
  return PAD_Y + (1 - ratio) * (HEIGHT - PAD_Y * 2);
}

function xFor(index: number, total: number): number {
  if (total <= 1) return PAD_X;
  return PAD_X + (index / (total - 1)) * (WIDTH - PAD_X * 2);
}

/**
 * The evaluation curve for one reviewed game: every ply is a clickable point, so a
 * person can see where the game turned and jump straight to that position.
 */
export function EvalGraph({ points, viewPly, onSelect, label, hint }: { points: EvalPoint[]; viewPly: number; onSelect: (ply: number) => void; label: string; hint: string }) {
  if (points.length === 0) return null;
  const known = points.filter((point) => point.scoreCp !== null) as Array<EvalPoint & { scoreCp: number }>;
  const path = known.map((point, index) => `${index === 0 ? "M" : "L"}${xFor(point.ply, points.length + 1).toFixed(1)},${yFor(point.scoreCp).toFixed(1)}`).join(" ");
  const zeroY = yFor(0);
  const cursor = points.find((point) => point.ply === viewPly);
  const cursorX = xFor(viewPly, points.length + 1);

  return (
    <section className="coach-graph" aria-label={label}>
      <div className="coach-graph-head">
        <h3>{label}</h3>
        <span className="coach-graph-hint">{hint}</span>
      </div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} preserveAspectRatio="none">
        <rect x="0" y="0" width={WIDTH} height={HEIGHT} className="coach-graph-bg" />
        <line x1="0" y1={zeroY} x2={WIDTH} y2={zeroY} className="coach-graph-zero" />
        <line x1={cursorX} y1="0" x2={cursorX} y2={HEIGHT} className="coach-graph-cursor" />
        {path && <path d={path} className="coach-graph-line" />}
        {points.filter((point) => point.category !== "good").map((point) => (
          <circle
            key={point.ply}
            cx={xFor(point.ply, points.length + 1)}
            cy={yFor(point.scoreCp ?? 0)}
            r={point.category === "blunder" ? 4 : 3}
            className={"coach-graph-dot coach-graph-dot-" + point.category}
          />
        ))}
        {points.map((point) => (
          <rect
            key={"hit-" + point.ply}
            x={xFor(point.ply, points.length + 1) - WIDTH / (points.length + 1) / 2}
            y="0"
            width={WIDTH / (points.length + 1)}
            height={HEIGHT}
            className="coach-graph-hit"
            onClick={() => onSelect(point.ply)}
          >
            <title>{`#${point.ply}${point.scoreCp === null ? "" : " · " + (point.scoreCp / 100).toFixed(2)}`}</title>
          </rect>
        ))}
      </svg>
      <div className="coach-graph-foot">
        <span>{cursor ? `#${cursor.ply}` : `#${viewPly}`}</span>
        <strong dir="ltr">{cursor && cursor.scoreCp !== null ? (cursor.scoreCp / 100).toFixed(2) : "—"}</strong>
        <span dir="ltr">{`${-(CLAMP_CP / 100)}…${CLAMP_CP / 100}`}</span>
      </div>
    </section>
  );
}
