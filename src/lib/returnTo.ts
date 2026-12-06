/**
 * Where to send a person after they sign in, taken from the `next` parameter of the address.
 * Only an in-app path is accepted: an address from outside could turn the sign-in page into a
 * redirect to somewhere else.
 */
export function safeNextPath(search: string): string | null {
  const raw = new URLSearchParams(search.startsWith("?") ? search : "?" + search).get("next");
  if (!raw) return null;
  if (!raw.startsWith("/")) return null;
  if (raw.startsWith("//")) return null;
  if (raw.includes("\\") || raw.includes("://")) return null;
  return raw;
}
