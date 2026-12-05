import { MATE_LOSS_CP, isMateLoss } from "../../lib/analysis.ts";

export type ReviewMoveLike = {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  category: string;
  lossCp: number;
  bestMove: string;
};

export type PhaseId = "opening" | "middlegame" | "endgame";

/** Opening up to move 10 for each side, endgame from move 30, the rest is the middlegame. */
export function phaseOfPly(ply: number): PhaseId {
  const move = Math.ceil(ply / 2);
  if (move <= 10) return "opening";
  if (move <= 30) return "middlegame";
  return "endgame";
}

export type PhaseSummary = {
  phase: PhaseId;
  moves: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  /** Average loss in centipawns over the moves that were not mate swings. */
  averageLossCp: number;
  /** Moves whose loss was a mate swing; they are counted, not averaged. */
  mateLosses: number;
};

export function summarizePhases(moves: ReviewMoveLike[]): PhaseSummary[] {
  const order: PhaseId[] = ["opening", "middlegame", "endgame"];
  return order.map((phase) => {
    const inPhase = moves.filter((move) => phaseOfPly(move.ply) === phase);
    const count = (category: string) => inPhase.filter((move) => move.category === category).length;
    // A mate swing is not a pawn count, so it is reported on its own instead of
    // dragging the average to numbers like "51.51" that mean nothing to a person.
    const scored = inPhase.filter((move) => move.lossCp < MATE_LOSS_CP);
    const totalLoss = scored.reduce((sum, move) => sum + move.lossCp, 0);
    return {
      phase,
      moves: inPhase.length,
      blunders: count("blunder"),
      mistakes: count("mistake"),
      inaccuracies: count("inaccuracy"),
      averageLossCp: scored.length === 0 ? 0 : Math.round(totalLoss / scored.length),
      mateLosses: inPhase.length - scored.length,
    };
  });
}

export type ReportLabels = {
  title: string;
  phases: Record<PhaseId, string>;
  moves: string;
  blunders: string;
  mistakes: string;
  inaccuracies: string;
  averageLoss: string;
  critical: string;
  best: string;
  /** Singular label per move category, used on each line of the critical list. */
  categories: Record<string, string>;
  mateLoss: string;
  line: string;
};

/** Plain text report a person can save or send; no hidden state, no invented numbers. */
export function buildReportText(input: { white: string; black: string; result: string; moves: ReviewMoveLike[]; labels: ReportLabels }): string {
  const { white, black, result, moves, labels } = input;
  const lines: string[] = [];
  lines.push(labels.title);
  lines.push(`${white} - ${black}  ${result}`);
  lines.push("");
  for (const summary of summarizePhases(moves)) {
    const mate = summary.mateLosses > 0 ? `, ${labels.mateLoss} ${summary.mateLosses}` : "";
    lines.push(`${labels.phases[summary.phase]}: ${summary.moves} ${labels.moves}, ${labels.blunders} ${summary.blunders}, ${labels.mistakes} ${summary.mistakes}, ${labels.inaccuracies} ${summary.inaccuracies}, ${labels.averageLoss} ${(summary.averageLossCp / 100).toFixed(2)}${mate}`);
  }
  lines.push("");
  lines.push(labels.critical);
  const critical = moves.filter((move) => move.category !== "good").sort((a, b) => b.lossCp - a.lossCp);
  if (critical.length === 0) lines.push("-");
  for (const move of critical) {
    const number = `${move.moveNumber}${move.color === "w" ? "." : "..."}`;
    const label = labels.categories[move.category] ?? move.category;
    const cost = isMateLoss(move.lossCp) ? labels.mateLoss : `-${(move.lossCp / 100).toFixed(2)}`;
    const best = move.bestMove && move.bestMove !== "—" ? ` · ${labels.best}: ${move.bestMove}` : "";
    lines.push(`${number} ${move.san} (${label}, ${cost})${best}`);
  }
  return lines.join("\n");
}
