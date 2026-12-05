/**
 * One label for a game, wherever it is shown: the composer's game picker and the draft text a
 * shared review produces. Each name is cut to a fixed length with an ellipsis that keeps the head,
 * so a long username cannot be clipped from the visual start by a right-to-left container, and the
 * same string appears in both places.
 */
const MAX_NAME = 12;

export function shortPlayerName(name: string | null | undefined): string {
  const value = (name ?? "").trim() || "?";
  return value.length > MAX_NAME ? `${value.slice(0, MAX_NAME)}…` : value;
}

export function gameLabel(white: string | null | undefined, black: string | null | undefined): string {
  return `${shortPlayerName(white)} — ${shortPlayerName(black)}`;
}
