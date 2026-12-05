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
  averageLossCp: number;
};

export function summarizePhases(moves: ReviewMoveLike[]): PhaseSummary[] {
  const order: PhaseId[] = ["opening", "middlegame", "endgame"];
  return order.map((phase) => {
    const inPhase = moves.filter((move) => phaseOfPly(move.ply) === phase);
    const count = (category: string) => inPhase.filter((move) => move.category === category).length;
    const totalLoss = inPhase.reduce((sum, move) => sum + move.lossCp, 0);
    return {
      phase,
      moves: inPhase.length,
      blunders: count("blunder"),
      mistakes: count("mistake"),
      inaccuracies: count("inaccuracy"),
      averageLossCp: inPhase.length === 0 ? 0 : Math.round(totalLoss / inPhase.length),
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
};

/** Plain text report a person can save or send; no hidden state, no invented numbers. */
export function buildReportText(input: { white: string; black: string; result: string; moves: ReviewMoveLike[]; labels: ReportLabels }): string {
  const { white, black, result, moves, labels } = input;
  const lines: string[] = [];
  lines.push(labels.title);
  lines.push(`${white} - ${black}  ${result}`);
  lines.push("");
  for (const summary of summarizePhases(moves)) {
    lines.push(`${labels.phases[summary.phase]}: ${summary.moves} ${labels.moves}, ${labels.blunders} ${summary.blunders}, ${labels.mistakes} ${summary.mistakes}, ${labels.inaccuracies} ${summary.inaccuracies}, ${labels.averageLoss} ${(summary.averageLossCp / 100).toFixed(2)}`);
  }
  lines.push("");
  lines.push(labels.critical);
  const critical = moves.filter((move) => move.category !== "good").sort((a, b) => b.lossCp - a.lossCp);
  if (critical.length === 0) lines.push("-");
  for (const move of critical) {
    const number = `${move.moveNumber}${move.color === "w" ? "." : "..."}`;
    lines.push(`${number} ${move.san} (${move.category}, -${(move.lossCp / 100).toFixed(2)})${move.bestMove && move.bestMove !== "—" ? ` · ${labels.best}: ${move.bestMove}` : ""}`);
  }
  return lines.join("\n");
}
