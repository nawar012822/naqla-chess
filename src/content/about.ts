/**
 * Who runs NAQLA, and how to reach it.
 *
 * These are the owner's decisions, not copy decisions, so the page takes them from here and
 * nothing else in the app invents them. Both constants have exactly two shapes, and the page
 * renders the honest one:
 *
 *   operator "independent" -> an independent project, no company behind it
 *   operator "person"      -> the named person who runs it
 *   contact  "none"        -> no public inbox yet; the in-app report form is the only route
 *   contact  "email"       -> the project's own address (never a personal one)
 *
 * Filling one in is a one-line change here; no page, catalog or test needs to know.
 */
export type AboutOperator = { kind: "independent" } | { kind: "person"; name: string };
export type AboutContact = { kind: "none" } | { kind: "email"; address: string };

/** Who runs the project. */
export const ABOUT_OPERATOR: AboutOperator = { kind: "independent" };

/**
 * The one contact route the page publishes. Until the project has its own public address this
 * stays "none", and the page says so plainly instead of pointing at an address that does not
 * answer or at a private repository nobody outside can open.
 */
export const ABOUT_CONTACT: AboutContact = { kind: "none" };
