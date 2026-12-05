/**
 * Who, if anyone, has a draw offer standing in a live game (spec 5.6). The database stores the
 * offer on the game row itself, so both players read the same fact and a reload cannot lose it.
 */

export type DrawOfferState = "none" | "sent" | "received" | "closed";

export function drawOfferState(
  drawOfferedBy: string | null | undefined,
  userId: string | null | undefined,
  status: string,
): DrawOfferState {
  if (status !== "active") return "closed";
  if (!drawOfferedBy || !userId) return "none";
  return drawOfferedBy === userId ? "sent" : "received";
}

/** Which action buttons a player gets right now: the offer states drive them. */
export type GameActions = {
  canResign: boolean;
  canOfferDraw: boolean;
  canAnswerDraw: boolean;
};

export function gameActions(status: string, offer: DrawOfferState): GameActions {
  const active = status === "active";
  return {
    canResign: active,
    canOfferDraw: active && offer === "none",
    canAnswerDraw: active && offer === "received",
  };
}
