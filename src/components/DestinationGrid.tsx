import type { ReactNode } from "react";
import type { MessageKey } from "../i18n/translate.ts";
import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

/**
 * The home page as a map of the product: one tile per destination that exists today,
 * grouped the way a player thinks about the site. Icons are one family, drawn here:
 * 24px box, 1.7 stroke, round caps and joins, no fill, currentColor.
 */

type Tile = { to: string; label: MessageKey; icon: IconName; brass?: boolean };

type IconName =
  | "pawn" | "compass" | "book" | "puzzle" | "chart"
  | "trophy" | "globe" | "podium"
  | "person" | "people" | "envelope" | "bubbles" | "bell" | "sliders";

const ICONS: Record<IconName, ReactNode> = {
  pawn: (
    <>
      <circle cx="12" cy="6.2" r="2.9" fill="currentColor" />
      <path fill="currentColor" d="M12 9.7c-2.1 0-3.8 1.6-3.8 3.6 0 1.7 1 2.6 1.9 3.4.6.6.9 1.2.9 1.9h2c0-.7.3-1.3.9-1.9.9-.8 1.9-1.7 1.9-3.4 0-2-1.7-3.6-3.8-3.6z" />
      <rect x="7.4" y="18.6" width="9.2" height="1.8" rx=".9" fill="currentColor" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.3" fill="currentColor" />
      <path className="cut" d="M15.4 8.6l-2.1 4.7-4.7 2.1 2.1-4.7z" />
    </>
  ),
  book: (
    <>
      <path fill="currentColor" d="M6.6 3.6h11.6c.7 0 1.2.5 1.2 1.2v13.4c0 .7-.5 1.2-1.2 1.2H8.4a2.8 2.8 0 0 0-2.8 2.8V6.4c0-1.5 1-2.8 1-2.8z" />
      <path className="cut" d="M8.6 6h8v1.6h-8z" />
    </>
  ),
  puzzle: (
    <path fill="currentColor" d="M10 3.6a2.3 2.3 0 0 1 4.5 0c0 .6-.2.9.1 1.2.3.3.7.1 1.2.1h1.9c.6 0 1.1.5 1.1 1.1v2.4c0 .5-.2.9.1 1.2.3.3.6.1 1.2.1a2.3 2.3 0 0 1 0 4.5c-.6 0-.9-.2-1.2.1-.3.3-.1.7-.1 1.2V18c0 .6-.5 1.1-1.1 1.1h-2.4c-.5 0-.9.2-1.2-.1-.3-.3-.1-.6-.1-1.2a2.3 2.3 0 0 0-4.5 0c0 .6.2.9-.1 1.2-.3.3-.7.1-1.2.1H6.9c-.6 0-1.1-.5-1.1-1.1v-2.4c0-.5-.2-.9.1-1.2.3-.3.6-.1 1.2-.1a2.3 2.3 0 0 0 0-4.5c-.6 0-.9.2-1.2-.1-.3-.3-.1-.7-.1-1.2V7.1c0-.6.5-1.1 1.1-1.1h2.4c.5 0 .9.2 1.2-.1.3-.3.1-.6.1-1.2z" />
  ),
  chart: (
    <>
      <rect x="4.6" y="12.4" width="3.6" height="7" rx="1" fill="currentColor" />
      <rect x="10.2" y="6.6" width="3.6" height="12.8" rx="1" fill="currentColor" />
      <rect x="15.8" y="9.6" width="3.6" height="9.8" rx="1" fill="currentColor" />
    </>
  ),
  trophy: (
    <>
      <path fill="currentColor" d="M7.6 3.4h8.8v4.4a4.4 4.4 0 0 1-8.8 0z" />
      <path fill="currentColor" opacity=".55" d="M7.4 4.8H4.6v1.9a3.4 3.4 0 0 0 3.2 3.4V8.3a1.9 1.9 0 0 1-1.7-1.9V4.8zM16.6 4.8h2.8v1.9a3.4 3.4 0 0 1-3.2 3.4V8.3a1.9 1.9 0 0 0 1.7-1.9V4.8z" />
      <path fill="currentColor" d="M11.1 11.9h1.8v3.4h-1.8z" />
      <rect x="8.4" y="15.1" width="7.2" height="1.7" rx=".85" fill="currentColor" />
      <rect x="9.6" y="17.8" width="4.8" height="1.8" rx=".9" fill="currentColor" opacity=".55" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.4" fill="currentColor" />
      <path className="cut" d="M3.7 11.2h16.6v1.6H3.7z" />
      <path className="cut" d="M11.2 3.7c1.6 2.1 2.4 4.9 2.4 8.3s-.8 6.2-2.4 8.3c-1.6-2.1-2.4-4.9-2.4-8.3s.8-6.2 2.4-8.3z" />
    </>
  ),
  podium: (
    <>
      <rect x="9.2" y="11.6" width="5.6" height="8.6" rx="1.2" fill="currentColor" />
      <rect x="3.4" y="15.4" width="5.4" height="4.8" rx="1.2" fill="currentColor" opacity=".55" />
      <rect x="15.2" y="8.4" width="5.4" height="11.8" rx="1.2" fill="currentColor" opacity=".55" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="7.8" r="3.5" fill="currentColor" />
      <path fill="currentColor" d="M4.9 19.8a7.1 7.1 0 0 1 14.2 0z" />
    </>
  ),
  people: (
    <>
      <circle cx="9.4" cy="8.2" r="3.1" fill="currentColor" />
      <path fill="currentColor" d="M3.6 19.4a5.8 5.8 0 0 1 11.6 0z" />
      <circle cx="16.6" cy="8.8" r="2.6" fill="currentColor" opacity=".55" />
      <path fill="currentColor" opacity=".55" d="M14.9 14.2a5.1 5.1 0 0 1 5.5 5.2h-3.1a6.9 6.9 0 0 0-2.4-5.2z" />
    </>
  ),
  envelope: (
    <>
      <rect x="3" y="5.4" width="18" height="13.2" rx="2.4" fill="currentColor" />
      <path className="cut" d="M4.6 7.6 12 12.7l7.4-5.1.9 1.3-8.3 5.7-8.3-5.7z" />
    </>
  ),
  bubbles: (
    <>
      <path fill="currentColor" d="M3.6 5.4h9.8a1.4 1.4 0 0 1 1.4 1.4v5.6a1.4 1.4 0 0 1-1.4 1.4H8.6l-3.6 3v-3H3.6a1.4 1.4 0 0 1-1.4-1.4V6.8a1.4 1.4 0 0 1 1.4-1.4z" />
      <path fill="currentColor" opacity=".55" d="M17 9.4h3.4a1.3 1.3 0 0 1 1.3 1.3v5a1.3 1.3 0 0 1-1.3 1.3h-1.2v2.6l-3.1-2.6h-2.6a1.3 1.3 0 0 1-1.3-1.3v-1.1h3.4a2.7 2.7 0 0 0 2.7-2.7z" />
    </>
  ),
  bell: (
    <>
      <path fill="currentColor" d="M12 3.4a5.6 5.6 0 0 0-5.6 5.6v3.2L4.6 16.6h14.8l-1.8-4.4V9a5.6 5.6 0 0 0-5.6-5.6z" />
      <path fill="currentColor" opacity=".55" d="M9.7 18.4h4.6a2.3 2.3 0 0 1-4.6 0z" />
    </>
  ),
  sliders: (
    <>
      <rect x="3.4" y="7.4" width="17.2" height="1.9" rx=".95" fill="currentColor" opacity=".55" />
      <rect x="3.4" y="14.7" width="17.2" height="1.9" rx=".95" fill="currentColor" opacity=".55" />
      <circle cx="8.6" cy="8.35" r="2.9" fill="currentColor" />
      <circle cx="15.4" cy="15.65" r="2.9" fill="currentColor" />
    </>
  ),
};

type Tile = { to: string; label: MessageKey; icon: IconName };
type GroupKey = "play" | "compete" | "you";

const GROUPS: { key: GroupKey; accent: string; tiles: Tile[] }[] = [
  {
    key: "play",
    accent: "green",
    tiles: [
      { to: "/play", label: "nav.play", icon: "pawn" },
      { to: "/coach", label: "nav.coach", icon: "compass" },
      { to: "/academy", label: "nav.academy", icon: "book" },
      { to: "/puzzles", label: "nav.puzzles", icon: "puzzle" },
      { to: "/analysis", label: "nav.analysis", icon: "chart" },
    ],
  },
  {
    key: "compete",
    accent: "wood",
    tiles: [
      { to: "/tournaments", label: "nav.tournaments", icon: "trophy", brass: true },
      { to: "/play/online", label: "online.lobbyTitle", icon: "globe" },
      { to: "/leaderboard", label: "social.boardTitle", icon: "podium" },
    ],
  },
  {
    key: "you",
    accent: "ebony",
    tiles: [
      { to: "/profile", label: "nav.profile", icon: "person" },
      { to: "/friends", label: "nav.friends", icon: "people" },
      { to: "/messages", label: "social.dmTitle", icon: "envelope" },
      { to: "/community", label: "nav.community", icon: "bubbles" },
      { to: "/notifications", label: "nav.notifications", icon: "bell" },
      { to: "/settings", label: "nav.settings", icon: "sliders" },
    ],
  },
];

/** Group headings are the only new words here; everything else reuses the existing nav labels. */
const GROUP_LABELS: Record<GroupKey, string> = {
  play: "Play and learn",
  compete: "Compete",
  you: "You and the community",
};
const GROUP_LABELS_AR: Record<GroupKey, string> = {
  play: "العب واتعلّم",
  compete: "نافس",
  you: "أنت والمجتمع",
};

export function DestinationGrid() {
  const { t, uiLocale } = useI18n();
  const labels = uiLocale === "ar-EG" ? GROUP_LABELS_AR : GROUP_LABELS;
  return (
    <section className="home-map">
      {GROUPS.map((group) => (
        <div className="dest-group" data-accent={group.accent} key={group.key}>
          <h2 className="dest-group-label">{labels[group.key]}</h2>
          <div className="dest-grid">
            {group.tiles.map((tile) => (
              <Link className={`dest-tile${tile.brass ? " dest-tile-brass" : ""}`} to={tile.to} key={tile.to}>
                <span className="dest-tile-icon">
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                  >
                    {ICONS[tile.icon]}
                  </svg>
                </span>
                <span className="dest-tile-label">{t(tile.label)}</span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
