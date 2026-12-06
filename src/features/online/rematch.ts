import type { ChallengeInput, ColorChoice } from "../social/api.ts";

/** The fields of a finished game a rematch has to carry over. */
export type RematchSource = {
  time_category: string;
  initial_ms: number;
  increment_ms: number;
  rated: boolean;
};

/** Colours swap in a rematch: whoever had white asks for black, and the other way round. */
export function rematchColorChoice(myColor: "w" | "b" | null): ColorChoice {
  if (myColor === "w") return "black";
  if (myColor === "b") return "white";
  return "random";
}

/**
 * A rematch keeps the finished game's time control and rated setting and only swaps the colours.
 * It goes out as an ordinary challenge, so the opponent gets the challenge notification and accepts
 * with the same control as any other challenge.
 */
export function rematchChallengeInput(
  game: RematchSource,
  challengerId: string,
  opponentId: string,
  myColor: "w" | "b" | null,
): ChallengeInput {
  return {
    challengerId,
    opponentId,
    category: game.time_category as ChallengeInput["category"],
    initialMs: game.initial_ms,
    incrementMs: game.increment_ms,
    rated: game.rated,
    colorChoice: rematchColorChoice(myColor),
  };
}
