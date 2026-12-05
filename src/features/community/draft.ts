/**
 * A post draft handed from another page (for example a saved analysis) to the community page.
 *
 * It travels through sessionStorage because the router only carries a path: one tab, one draft,
 * and the community page takes it once and clears it. Nothing is published until the person
 * presses نشر, so they always see and can edit the words first.
 *
 * A draft can also carry the game it is about. The composer then preselects that game, so the
 * selector and the draft's own game line cannot disagree, and publishing attaches the game the
 * draft names. Older drafts stored as plain text still load as text with no game.
 */
const KEY = "naqla-community-draft";

export type CommunityDraft = { text: string; gameId: string | null };

export function stashCommunityDraft(text: string, gameId: string | null = null) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ text, gameId }));
  } catch {
    // Storage blocked (private mode): the person can still write the post by hand.
  }
}

export function takeCommunityDraft(): CommunityDraft | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    if (!raw) return null;
    let text = raw;
    let gameId: string | null = null;
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw) as { text?: string; gameId?: string | null };
      text = parsed.text ?? "";
      gameId = parsed.gameId ?? null;
    }
    return text.trim().length > 0 ? { text, gameId } : null;
  } catch {
    return null;
  }
}
