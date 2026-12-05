/**
 * Direction isolation for text that arrives from a player.
 *
 * A display name, a handle or a username can be Arabic or Latin, so it is wrapped in a
 * first-strong isolate (U+2068 ... U+2069): the run keeps its own direction inside the Arabic
 * sentence around it, and the punctuation next to it stays where the sentence put it. This is
 * the Unicode equivalent of <bdi> for places where the text is already a string (a translated
 * sentence with a {name} placeholder).
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}
