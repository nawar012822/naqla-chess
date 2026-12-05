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
  return finished && myColor !== null && reviewable;
}
