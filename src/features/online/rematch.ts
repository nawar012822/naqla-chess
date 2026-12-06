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

/**
 * True when a challenge from this player to this opponent is still waiting, so a second press of
 * the rematch button cannot leave two identical cards on the opponent's screen.
 */
export function hasPendingChallengeTo(
  rows: { status: string; challenger_id: string; opponent_id: string }[],
  challengerId: string,
  opponentId: string,
): boolean {
  return rows.some(
    (row) => row.status === "pending" && row.challenger_id === challengerId && row.opponent_id === opponentId,
  );
}

/** What the site knows about the other player before a rematch is offered. */
export type RematchFriendState = {
  friends: boolean;
  incomingRequestId: string | null;
  outgoingRequestId: string | null;
  blocked: boolean;
};

/**
 * A challenge is refused for a stranger (the default privacy is friends only), so a rematch
 * against an invite-link opponent has to open the friendship in the same tap. The plan says
 * exactly what has to happen first, and each step reports its own failure.
 */
export type RematchStep =
  | { kind: "challenge" }
  | { kind: "acceptThenChallenge"; requestId: string }
  | { kind: "requestThenChallenge" }
  | { kind: "waitingOnRequest" }
  | { kind: "blocked" };

export function planRematch(state: RematchFriendState): RematchStep {
  if (state.blocked) return { kind: "blocked" };
  if (state.friends) return { kind: "challenge" };
  if (state.incomingRequestId) return { kind: "acceptThenChallenge", requestId: state.incomingRequestId };
  if (state.outgoingRequestId) return { kind: "waitingOnRequest" };
  return { kind: "requestThenChallenge" };
}
