type HistoryMove = { san: string };

export function MoveList({ history, emptyLabel }: { history: HistoryMove[]; emptyLabel: string }) {
  if (history.length === 0) {
    return <div className="empty-moves"><span>♙</span><p>{emptyLabel}</p></div>;
  }
  const rows: { number: number; white?: HistoryMove; black?: HistoryMove }[] = [];
  for (let index = 0; index < history.length; index += 2) {
    rows.push({ number: Math.floor(index / 2) + 1, white: history[index], black: history[index + 1] });
  }
  return (
    <div className="move-list">
      {rows.map((row) => (
        <div className="move-row" key={row.number}>
          <span className="move-number">{row.number}.</span>
          <strong>{row.white?.san ?? "—"}</strong>
          <strong>{row.black?.san ?? "…"}</strong>
        </div>
      ))}
    </div>
  );
}
