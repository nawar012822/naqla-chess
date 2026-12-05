import type { MessageKey } from "../i18n/translate.ts";

export type RouteId =
  | "home"
  | "play"
  | "coach"
  | "analysis"
  | "academy"
  | "puzzles"
  | "tournaments"
  | "community"
  | "account"
  | "forgotPassword"
  | "resetPassword"
  | "profile"
  | "player"
  | "settings"
  | "admin"
  | "privacy"
  | "terms"
  | "licenses"
  | "notFound";

export type RouteDef = {
  id: RouteId;
  path: string;
  titleKey: MessageKey;
  descriptionKey: MessageKey;
  navKey?: MessageKey;
  /** Included in sitemap.xml and crawlable. */
  public: boolean;
};

export const routes: RouteDef[] = [
  { id: "home", path: "/", titleKey: "nav.home", descriptionKey: "home.subtitle", navKey: "nav.home", public: true },
  { id: "play", path: "/play", titleKey: "play.title", descriptionKey: "play.subtitle", navKey: "nav.play", public: true },
  { id: "coach", path: "/coach", titleKey: "coach.title", descriptionKey: "coach.intro", navKey: "nav.coach", public: true },
  { id: "analysis", path: "/analysis", titleKey: "analysis.title", descriptionKey: "analysis.intro", navKey: "nav.analysis", public: true },
  { id: "academy", path: "/academy", titleKey: "academy.title", descriptionKey: "academy.intro", navKey: "nav.academy", public: true },
  { id: "puzzles", path: "/puzzles", titleKey: "puzzles.title", descriptionKey: "puzzles.intro", navKey: "nav.puzzles", public: true },
  { id: "tournaments", path: "/tournaments", titleKey: "tournaments.title", descriptionKey: "tournaments.intro", navKey: "nav.tournaments", public: true },
  { id: "community", path: "/community", titleKey: "community.title", descriptionKey: "community.intro", navKey: "nav.community", public: true },
  { id: "account", path: "/account", titleKey: "account.pageTitle", descriptionKey: "account.pageIntro", public: true },
  { id: "forgotPassword", path: "/forgot-password", titleKey: "forgot.title", descriptionKey: "forgot.intro", public: true },
  { id: "resetPassword", path: "/reset-password", titleKey: "reset.title", descriptionKey: "reset.intro", public: false },
  { id: "profile", path: "/profile", titleKey: "profile.title", descriptionKey: "profile.intro", navKey: "nav.profile", public: true },
  { id: "player", path: "/player", titleKey: "player.title", descriptionKey: "player.intro", public: false },
  { id: "settings", path: "/settings", titleKey: "settings.title", descriptionKey: "settings.intro", navKey: "nav.settings", public: true },
  { id: "admin", path: "/admin", titleKey: "admin.title", descriptionKey: "admin.intro", public: false },
  { id: "privacy", path: "/privacy", titleKey: "legal.privacy", descriptionKey: "meta.privacy", public: true },
  { id: "terms", path: "/terms", titleKey: "legal.terms", descriptionKey: "meta.terms", public: true },
  { id: "licenses", path: "/licenses", titleKey: "legal.licenses", descriptionKey: "meta.licenses", public: true },
];

export const notFoundRoute: RouteDef = {
  id: "notFound",
  path: "/404",
  titleKey: "notFound.title",
  descriptionKey: "notFound.body",
  public: false,
};

export const navRoutes = routes.filter((route) => route.navKey);

/** Trim query/hash and trailing slashes so /play and /play/ resolve to one route. */
export function normalizePath(input: string): string {
  const withoutQuery = input.split("#")[0].split("?")[0];
  const trimmed = withoutQuery.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function matchPath(input: string): RouteDef {
  const path = normalizePath(input);
  return routes.find((route) => route.path === path) ?? notFoundRoute;
}

export function pathFor(id: RouteId): string {
  return routes.find((route) => route.id === id)?.path ?? "/";
}

export function sitemapPaths(): string[] {
  return routes.filter((route) => route.public).map((route) => route.path);
}
