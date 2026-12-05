/**
 * What a finished online game offers the person looking at it (spec 5.10: مشاركة مباراة، and the
 * review entry that sends a player to /analysis?game=<id>).
 *
 * Both buttons act on a row in public.games: the review page loads that row for its owner, and
 * create_post only accepts a game_id that belongs to the poster. An online game therefore gets the
 * buttons only when such a row exists for this player, so the page never shows a link that would
 * land on a denied page or a post that the server would refuse.
 */
export type Side = "w" | "b";

export function canOfferGameReview(finished: boolean, myColor: Side | null, reviewable: boolean): boolean {
  return reviewGameIdFor(finished, myColor, reviewable ? "present" : null) !== null;
}

/**
 * The public.games id to review and share, or null when this viewer gets neither entry.
 * The review link and create_post both need that row's id, never the online game id.
 */
export function reviewGameIdFor(finished: boolean, myColor: Side | null, savedGameId: string | null): string | null {
  if (!finished || myColor === null || !savedGameId) return null;
  return savedGameId;
}
