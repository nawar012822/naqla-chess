import { Chess } from "chess.js";
import type { ExplainInput } from "./explain.ts";
import type { CoachFacts, CoachLocale } from "./providers.ts";

/**
 * The bridge from the panel's engine facts to the explanation endpoint.
 *
 * The model is only ever given what the engine already decided: the position, the move that was
 * played, the engine's own move, the loss, and the engine's label for the move. It is never given
 * a board it could argue with, and nothing it writes can change the review on the page.
 *
 * Returns null when the position cannot be read, so a caller has one thing to check instead of a
 * half-filled request.
 */
export function factsFromInput(input: ExplainInput, locale: string): CoachFacts | null {
  let chess: Chess;
  try {
    chess = new Chess(input.fenBefore);
  } catch {
    return null;
  }
  const side = chess.turn();
  const fullmove = Number(input.fenBefore.split(" ")[5] ?? "1");
  const playedSan = input.played.san.trim();
  if (!playedSan) return null;

  const bestSan = input.bestSan && input.bestSan !== playedSan ? input.bestSan : undefined;
  const coachLocale: CoachLocale = locale === "ar-EG" ? "ar-EG" : "en";

  return {
    fen: input.fenBefore,
    side,
    moveNumber: Number.isFinite(fullmove) && fullmove > 0 ? Math.floor(fullmove) : 1,
    playedSan,
    ...(bestSan ? { bestSan } : {}),
    // A mate swing has no centipawn number of its own; the flag says what happened instead.
    lossCp: input.mateLoss ? null : Math.max(0, Math.round(input.lossCp)),
    mateLoss: input.mateLoss,
    category: input.category,
    locale: coachLocale,
  };
}
