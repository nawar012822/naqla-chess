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
  | "friends"
  | "messages"
  | "leaderboard"
  | "player"
  | "account"
  | "forgotPassword"
  | "resetPassword"
  | "profile"
  | "playerById"
  | "onlineGame"
  | "onlineLobby"
  | "onlineInvite"
  | "settings"
  | "notifications"
  | "admin"
  | "about"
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

/** The lobby: choose a time control and find an opponent (spec 5.6). */
export const onlineLobbyRoute: RouteDef = {
  id: "onlineLobby",
  path: "/play/online",
  titleKey: "online.lobbyTitle",
  descriptionKey: "online.lobbyIntro",
  public: false,
};

export const routes: RouteDef[] = [
  onlineLobbyRoute,
  { id: "home", path: "/", titleKey: "nav.home", descriptionKey: "home.subtitle", navKey: "nav.home", public: true },
  { id: "play", path: "/play", titleKey: "play.title", descriptionKey: "play.subtitle", navKey: "nav.play", public: true },
  { id: "coach", path: "/coach", titleKey: "coach.title", descriptionKey: "coach.intro", navKey: "nav.coach", public: true },
  { id: "analysis", path: "/analysis", titleKey: "analysis.title", descriptionKey: "analysis.intro", navKey: "nav.analysis", public: true },
  { id: "academy", path: "/academy", titleKey: "academy.title", descriptionKey: "academy.intro", navKey: "nav.academy", public: true },
  { id: "puzzles", path: "/puzzles", titleKey: "puzzles.title", descriptionKey: "puzzles.intro", navKey: "nav.puzzles", public: true },
  { id: "tournaments", path: "/tournaments", titleKey: "tournaments.title", descriptionKey: "tournaments.intro", navKey: "nav.tournaments", public: true },
  { id: "community", path: "/community", titleKey: "community.title", descriptionKey: "community.intro", navKey: "nav.community", public: true },
  { id: "friends", path: "/friends", titleKey: "social.title", descriptionKey: "social.intro", navKey: "nav.friends", public: true },
  { id: "messages", path: "/messages", titleKey: "social.dmTitle", descriptionKey: "social.dmIntro", public: false },
  { id: "leaderboard", path: "/leaderboard", titleKey: "social.boardTitle", descriptionKey: "social.boardIntro", public: true },
  { id: "account", path: "/account", titleKey: "account.pageTitle", descriptionKey: "account.pageIntro", public: true },
  { id: "forgotPassword", path: "/forgot-password", titleKey: "forgot.title", descriptionKey: "forgot.intro", public: true },
  { id: "resetPassword", path: "/reset-password", titleKey: "reset.title", descriptionKey: "reset.intro", public: false },
  { id: "profile", path: "/profile", titleKey: "profile.title", descriptionKey: "profile.intro", navKey: "nav.profile", public: true },
  { id: "player", path: "/player", titleKey: "player.title", descriptionKey: "player.intro", public: false },
  { id: "settings", path: "/settings", titleKey: "settings.title", descriptionKey: "settings.intro", navKey: "nav.settings", public: true },
  { id: "notifications", path: "/notifications", titleKey: "notif.title", descriptionKey: "notif.intro", public: false },
  { id: "admin", path: "/admin", titleKey: "admin.title", descriptionKey: "admin.intro", public: false },
  { id: "about", path: "/about", titleKey: "about.nav", descriptionKey: "about.intro", public: true },
  { id: "privacy", path: "/privacy", titleKey: "legal.privacy", descriptionKey: "meta.privacy", public: true },
  { id: "terms", path: "/terms", titleKey: "legal.terms", descriptionKey: "meta.terms", public: true },
  { id: "licenses", path: "/licenses", titleKey: "legal.licenses", descriptionKey: "meta.licenses", public: true },
];

/** A player's public page. The id is in the address, so a profile can be shared. */
export const playerRoute: RouteDef = {
  id: "playerById",
  path: "/players/:id",
  titleKey: "social.playerTitle",
  descriptionKey: "social.playerIntro",
  public: false,
};

/** Opening an invite link. The code in the address is the whole invitation (spec 5.6). */
export const onlineInviteRoute: RouteDef = {
  id: "onlineInvite",
  path: "/play/online/invite/:code",
  titleKey: "online.inviteTitle",
  descriptionKey: "online.inviteFrom",
  public: false,
};

/** A live game. The id is in the address so a challenge or invite can link straight to it. */
export const onlineGameRoute: RouteDef = {
  id: "onlineGame",
  path: "/play/online/:id",
  titleKey: "online.title",
  descriptionKey: "online.intro",
  public: false,
};

export const paramRoutes: RouteDef[] = [playerRoute, onlineInviteRoute, onlineGameRoute];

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

export type RouteMatch = { route: RouteDef; params: Record<string, string> };

/** Fill a "/players/:id" style pattern; null when the address does not fit it. */
export function matchParamPath(pattern: string, path: string): Record<string, string> | null {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = path.split("/").filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;
  const params: Record<string, string> = {};
  for (let index = 0; index < patternParts.length; index += 1) {
    const expected = patternParts[index];
    if (expected.startsWith(":")) {
      const value = decodeURIComponent(pathParts[index]);
      if (!value) return null;
      params[expected.slice(1)] = value;
    } else if (expected !== pathParts[index]) {
      return null;
    }
  }
  return params;
}

export function matchRoute(input: string): RouteMatch {
  const path = normalizePath(input);
  const exact = routes.find((route) => route.path === path);
  if (exact) return { route: exact, params: {} };
  for (const route of paramRoutes) {
    const params = matchParamPath(route.path, path);
    if (params) return { route, params };
  }
  return { route: notFoundRoute, params: {} };
}

export function matchPath(input: string): RouteDef {
  return matchRoute(input).route;
}

export function pathForPlayer(id: string): string {
  return `/players/${encodeURIComponent(id)}`;
}

export function pathFor(id: RouteId): string {
  return routes.find((route) => route.id === id)?.path ?? "/";
}

export function sitemapPaths(): string[] {
  return routes.filter((route) => route.public).map((route) => route.path);
}
