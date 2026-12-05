/**
 * A post draft handed from another page (for example a saved analysis) to the community page.
 *
 * It travels through sessionStorage because the router only carries a path: one tab, one draft,
 * and the community page takes it once and clears it. Nothing is published until the person
 * presses نشر, so they always see and can edit the words first.
 */
const KEY = "naqla-community-draft";

export function stashCommunityDraft(text: string) {
  try {
    window.sessionStorage.setItem(KEY, text);
  } catch {
    // Storage blocked (private mode): the person can still write the post by hand.
  }
}

export function takeCommunityDraft(): string | null {
  try {
    const text = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return text && text.trim().length > 0 ? text : null;
  } catch {
    return null;
  }
}
