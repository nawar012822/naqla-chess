import type { ReactNode } from "react";
import type { MessageKey } from "../i18n/translate.ts";
import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

/**
 * The home page as a map of the product: one tile per destination that exists today,
 * grouped the way a player thinks about the site. Icons are one family, drawn here:
 * 24px box, 1.7 stroke, round caps and joins, no fill, currentColor.
 */

type IconName =
  | "pawn" | "compass" | "book" | "puzzle" | "chart"
  | "trophy" | "globe" | "podium"
  | "person" | "people" | "envelope" | "bubbles" | "bell" | "sliders";

const ICONS: Record<IconName, ReactNode> = {
  pawn: (
    <>
      <circle cx="12" cy="6.2" r="2.6" />
      <path d="M9.6 20c0-3.1-2.7-4.6-2.7-7.4a5.1 5.1 0 0 1 10.2 0c0 2.8-2.7 4.3-2.7 7.4" />
      <path d="M8 20h8" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M14.9 9.1l-1.7 4.1-4.1 1.7 1.7-4.1z" />
    </>
  ),
  book: (
    <>
      <path d="M5 6.4A2.4 2.4 0 0 1 7.4 4H19v13.6H7.4A2.4 2.4 0 0 0 5 20z" />
      <path d="M19 17.6V20H7.4" />
    </>
  ),
  puzzle: (
    <path d="M10 4.5a1.9 1.9 0 0 1 3.8 0c0 .7-.3 1 .1 1.4.4.4 1 .1 1.6.1H18a1 1 0 0 1 1 1v2.4c0 .6-.3 1.2.1 1.6.4.4.7.1 1.4.1a1.9 1.9 0 0 1 0 3.8c-.7 0-1-.3-1.4.1-.4.4-.1 1-.1 1.6V19a1 1 0 0 1-1 1h-2.5c-.6 0-1.2.3-1.6-.1-.4-.4-.1-.7-.1-1.4a1.9 1.9 0 0 0-3.8 0c0 .7.3 1-.1 1.4-.4.4-1 .1-1.6.1H6a1 1 0 0 1-1-1v-2.5c0-.6-.3-1.2.1-1.6.4-.4.7-.1 1.4-.1a1.9 1.9 0 0 0 0-3.8c-.7 0-1 .3-1.4-.1C4.7 10.6 5 10 5 9.4V7a1 1 0 0 1 1-1h2.5c.6 0 1.2.3 1.6-.1.4-.4.1-.7.1-1.4z" />
  ),
  chart: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M8 20v-5.5M12.7 20v-9M17.4 20v-3.5" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v4.2a4 4 0 0 1-8 0z" />
      <path d="M8 5.6H5.2v1.9A3.1 3.1 0 0 0 8.3 10.6" />
      <path d="M16 5.6h2.8v1.9a3.1 3.1 0 0 1-3.1 3.1" />
      <path d="M12 12.2V16" />
      <path d="M9.2 20h5.6M10 20v-2.2h4V20" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M3.8 12h16.4" />
      <path d="M12 3.8c2.3 2.3 3.4 5.1 3.4 8.2s-1.1 5.9-3.4 8.2c-2.3-2.3-3.4-5.1-3.4-8.2S9.7 6.1 12 3.8z" />
    </>
  ),
  podium: (
    <>
      <path d="M9.2 20v-6.4h5.6V20" />
      <path d="M3.6 20v-3.2h5.6M14.8 20v-9.6h5.6" />
      <path d="M3.6 20h16.8" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.6 20a6.4 6.4 0 0 1 12.8 0" />
    </>
  ),
  people: (
    <>
      <circle cx="9.2" cy="8.6" r="2.9" />
      <path d="M3.8 19.4a5.4 5.4 0 0 1 10.8 0" />
      <path d="M15.6 6.2a2.9 2.9 0 0 1 0 5.4" />
      <path d="M15.4 14.6a5.4 5.4 0 0 1 4.8 4.8" />
    </>
  ),
  envelope: (
    <>
      <rect x="3.2" y="5.6" width="17.6" height="12.8" rx="2" />
      <path d="M3.6 7.4 12 13.2l8.4-5.8" />
    </>
  ),
  bubbles: (
    <>
      <path d="M4 5.6h9.6v7.2H8.4L4 16.2z" />
      <path d="M16.4 9.6h3.6v6.8h-3.2l-3.2 2.8v-9.6" />
    </>
  ),
  bell: (
    <>
      <path d="M12 4.2a5.2 5.2 0 0 0-5.2 5.2v3.2L5 16.6h14l-1.8-4V9.4A5.2 5.2 0 0 0 12 4.2z" />
      <path d="M10 19.4a2 2 0 0 0 4 0" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 8.4h16M4 15.6h16" />
      <circle cx="9.2" cy="8.4" r="2.1" />
      <circle cx="15.2" cy="15.6" r="2.1" />
    </>
  ),
};

type Tile = { to: string; label: MessageKey; icon: IconName };
type GroupKey = "play" | "compete" | "you";

const GROUPS: { key: GroupKey; tiles: Tile[] }[] = [
  {
    key: "play",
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
    tiles: [
      { to: "/tournaments", label: "nav.tournaments", icon: "trophy" },
      { to: "/play/online", label: "online.lobbyTitle", icon: "globe" },
      { to: "/leaderboard", label: "social.boardTitle", icon: "podium" },
    ],
  },
  {
    key: "you",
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
        <div className="dest-group" key={group.key}>
          <h2 className="dest-group-label">{labels[group.key]}</h2>
          <div className="dest-grid">
            {group.tiles.map((tile) => (
              <Link className="dest-tile" to={tile.to} key={tile.to}>
                <span className="dest-tile-icon">
                  <svg
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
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
