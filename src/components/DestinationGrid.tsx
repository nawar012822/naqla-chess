import type { ReactNode } from "react";
import type { MessageKey } from "../i18n/translate.ts";
import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";

/**
 * The home page as a map of the product: one tile per destination that exists today,
 * grouped the way a player thinks about the site. Icons are one family, drawn here:
 * 24px box, 1.7 stroke, round caps and joins, no fill, currentColor.
 */

type Tile = { to: string; label: MessageKey; icon: IconName };

type IconName =
  | "pawn" | "coach" | "cap" | "puzzle" | "magnifier"
  | "cup" | "duel" | "podium"
  | "profile" | "friends" | "envelope" | "bubbles" | "bell" | "gear";

/**
 * One family, drawn as pictures rather than symbols: solid shapes, the same 2px optical
 * weight and 4.6 radius, and the same trick for detail - the secondary shape is knocked
 * out of the solid one with .cut, so a chip stays one flat colour.
 */
const ICONS: Record<IconName, ReactNode> = {
  pawn: (
    <>
      <rect x="2.2" y="2.8" width="19.6" height="18.4" rx="4.6" fill="currentColor" />
      <path className="cut" d="M7.1 2.8h4.9v4.6H7.1zM16.9 2.8h4.9v4.6h-4.9zM12 7.4h4.9v4.6H12zM2.2 7.4h4.9v4.6H2.2zM16.9 12h4.9v4.6h-4.9zM7.1 12h4.9v4.6H7.1zM12 16.6h4.9v4.6H12zM2.2 16.6h4.9v4.6H2.2z" />
      <path className="cut" d="M9.1 6.6L19.9 12 9.1 17.4z" />
      <path fill="currentColor" d="M10.2 8.2l7.6 3.8-7.6 3.8z" />
    </>
  ),
  coach: (
    <>
      <circle cx="8.2" cy="6.4" r="3" fill="currentColor" />
      <path fill="currentColor" d="M8.2 10.8c-3 0-5.4 2.2-5.4 5v2.5c0 .6.5 1.1 1.1 1.1h8.6c.6 0 1.1-.5 1.1-1.1V15.8c0-2.8-2.4-5-5.4-5z" />
      <rect x="14.4" y="8.6" width="7.2" height="10.8" rx="1.8" fill="currentColor" />
      <rect x="16.2" y="6.6" width="3.6" height="2.4" rx="1" fill="currentColor" />
      <path className="cut" d="M16 11.6h4v1.5h-4zM16 14.4h4v1.5h-4z" />
    </>
  ),
  /* A graduation cap. */
  cap: (
    <>
      <path fill="currentColor" d="M12 3.9l9.2 4.2-9.2 4.2L2.8 8.1z" />
      <path fill="currentColor" d="M6.3 10.6v4.2c0 2.1 2.6 3.8 5.7 3.8s5.7-1.7 5.7-3.8v-4.2l-5.7 2.6z" />
      <path fill="currentColor" d="M20.2 9.4h1.4v5.2a1.2 1.2 0 0 1-1.4 0z" />
    </>
  ),
  /* A jigsaw piece. */
  puzzle: (
    <path fill="currentColor" d="M10 3.6a2.3 2.3 0 0 1 4.5 0c0 .6-.2.9.1 1.2.3.3.7.1 1.2.1h1.9c.6 0 1.1.5 1.1 1.1v2.4c0 .5-.2.9.1 1.2.3.3.6.1 1.2.1a2.3 2.3 0 0 1 0 4.5c-.6 0-.9-.2-1.2.1-.3.3-.1.7-.1 1.2V18c0 .6-.5 1.1-1.1 1.1h-2.4c-.5 0-.9.2-1.2-.1-.3-.3-.1-.6-.1-1.2a2.3 2.3 0 0 0-4.5 0c0 .6.2.9-.1 1.2-.3.3-.7.1-1.2.1H6.9c-.6 0-1.1-.5-1.1-1.1v-2.4c0-.5-.2-.9.1-1.2.3-.3.6-.1 1.2-.1a2.3 2.3 0 0 0 0-4.5c-.6 0-.9.2-1.2-.1-.3-.3-.1-.7-.1-1.2V7.1c0-.6.5-1.1 1.1-1.1h2.4c.5 0 .9.2 1.2-.1.3-.3.1-.6.1-1.2z" />
  ),
  magnifier: (
    <>
      <circle cx="10.2" cy="10.2" r="6.9" fill="currentColor" />
      <path fill="currentColor" d="M15.6 14.1l1.9-1.9 4.1 4.1a1.35 1.35 0 0 1 0 1.9 1.35 1.35 0 0 1-1.9 0z" />
      <path className="cut" d="M6.9 13.6h1.7v2.4H6.9zM9.5 10.9h1.7v5.1H9.5zM12.1 8.1h1.7v7.9h-1.7z" />
    </>
  ),
  /* A cup. */
  cup: (
    <>
      <path fill="currentColor" d="M7.6 3.2h8.8v4.9a4.4 4.4 0 0 1-8.8 0z" />
      <path fill="currentColor" d="M7.2 4.9H4.4v1.8a3.6 3.6 0 0 0 3.3 3.6V7.9a1.8 1.8 0 0 1-1.5-1.8zM16.8 4.9h2.8v1.8a3.6 3.6 0 0 1-3.3 3.6V7.9a1.8 1.8 0 0 0 1.5-1.8z" />
      <rect x="11" y="11.9" width="2" height="3.4" fill="currentColor" />
      <rect x="8.2" y="15.1" width="7.6" height="2" rx="1" fill="currentColor" />
      <rect x="9.6" y="17.9" width="4.8" height="2.1" rx="1" fill="currentColor" />
    </>
  ),
  duel: (
    <>
      <g transform="translate(14.9 4.1) scale(-0.62 0.62)">
        <path fill="currentColor" d="M13.2 3.2c1.7 0 3.1 1 3.7 2.6l2 5c.2.5.3 1 .3 1.5v.9c0 .6-.5 1.1-1.1 1.1h-1.8l-.3 1.5c-.1.5-.3 1-.6 1.4l-.5.8v3.4c0 .6-.5 1.1-1.1 1.1H9.6c-.6 0-1.1-.5-1.1-1.1v-2.9c0-1.4.4-2.8 1.2-4l.9-1.4-1.5-2.6c-.2-.4-.1-.9.2-1.2l1.9-1.7c.4-.4.6-.9.6-1.4V4.3c0-.6.5-1.1 1.4-1.1z" />
      </g>
      <g transform="translate(9.1 4.1) scale(0.62 0.62)">
        <path fill="currentColor" d="M13.2 3.2c1.7 0 3.1 1 3.7 2.6l2 5c.2.5.3 1 .3 1.5v.9c0 .6-.5 1.1-1.1 1.1h-1.8l-.3 1.5c-.1.5-.3 1-.6 1.4l-.5.8v3.4c0 .6-.5 1.1-1.1 1.1H9.6c-.6 0-1.1-.5-1.1-1.1v-2.9c0-1.4.4-2.8 1.2-4l.9-1.4-1.5-2.6c-.2-.4-.1-.9.2-1.2l1.9-1.7c.4-.4.6-.9.6-1.4V4.3c0-.6.5-1.1 1.4-1.1z" />
      </g>
    </>
  ),
  podium: (
    <>
      <path fill="currentColor" d="M9.5 7.4V3.1l2.5 1.9 2.5-1.9v4.3z" />
      <rect x="3.1" y="10.1" width="5.4" height="8.4" rx="1.2" fill="currentColor" />
      <rect x="9.3" y="8.6" width="5.4" height="9.9" rx="1.2" fill="currentColor" />
      <rect x="15.5" y="12.4" width="5.4" height="6.1" rx="1.2" fill="currentColor" />
      <rect x="3.1" y="18.4" width="17.8" height="2.1" rx="1" fill="currentColor" />
    </>
  ),
  /* A portrait in a frame. */
  profile: (
    <>
      <path fill="currentColor" d="M7 2.8h10a4.2 4.2 0 0 1 4.2 4.2v10a4.2 4.2 0 0 1-4.2 4.2H7A4.2 4.2 0 0 1 2.8 17V7A4.2 4.2 0 0 1 7 2.8zm0 2A2.2 2.2 0 0 0 4.8 7v10A2.2 2.2 0 0 0 7 19.2h10a2.2 2.2 0 0 0 2.2-2.2V7A2.2 2.2 0 0 0 17 4.8z" />
      <circle cx="12" cy="9.3" r="2.7" fill="currentColor" />
      <path fill="currentColor" d="M7.1 17.9c0-2.7 2.2-4.9 4.9-4.9s4.9 2.2 4.9 4.9z" />
    </>
  ),
  /* Two people. */
  friends: (
    <>
      <circle cx="8.4" cy="7.6" r="3.2" fill="currentColor" />
      <circle cx="16.4" cy="8" r="2.8" fill="currentColor" />
      <path fill="currentColor" d="M8.4 12.4c-3.1 0-5.6 2.4-5.6 5.3v1.4h11.2v-1.4c0-2.9-2.5-5.3-5.6-5.3z" />
      <path fill="currentColor" d="M16.6 12.9c-1 0-1.9.3-2.7.8a6.5 6.5 0 0 1 1.7 4.4v1h4.2v-1.4c0-2.7-2.3-4.8-5.2-4.8z" />
    </>
  ),
  /* An envelope. */
  envelope: (
    <>
      <rect x="2.6" y="5.1" width="18.8" height="13.8" rx="2.8" fill="currentColor" />
      <path className="cut" d="M4.2 7.6L12 13.6l7.8-6 0 2.3L12 15.9 4.2 9.9z" />
    </>
  ),
  /* Speech bubbles. */
  bubbles: (
    <>
      <path fill="currentColor" d="M6 3.4h8.4a3.2 3.2 0 0 1 3.2 3.2v4.6a3.2 3.2 0 0 1-3.2 3.2h-4l-3.6 2.8v-2.8H6a3.2 3.2 0 0 1-3.2-3.2V6.6A3.2 3.2 0 0 1 6 3.4z" />
      <path fill="currentColor" d="M17.8 9.8h1a3 3 0 0 1 3 3v3.6a3 3 0 0 1-3 3h-.5v2.3l-3-2.3h-3.2a3 3 0 0 1-2.8-1.9 5.6 5.6 0 0 0 1.1-3.1V9.8z" />
    </>
  ),
  /* A bell. */
  bell: (
    <>
      <path fill="currentColor" d="M12 2.9c-3.4 0-6.1 2.7-6.1 6.1 0 3.6-.6 5.4-2 6.9-.5.6-.1 1.6.7 1.6h14.8c.8 0 1.2-1 .7-1.6-1.4-1.5-2-3.3-2-6.9 0-3.4-2.7-6.1-6.1-6.1z" />
      <path fill="currentColor" d="M9.5 18.6h5a2.5 2.5 0 0 1-5 0z" />
    </>
  ),
  /* A gear. */
  gear: (
    <>
      <circle cx="12" cy="12" r="6.6" fill="currentColor" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <rect key={a} x="10.3" y="2.6" width="3.4" height="4.6" rx="1.2" fill="currentColor" transform={`rotate(${a} 12 12)`} />
      ))}
      <circle className="cut" cx="12" cy="12" r="2.6" />
    </>
  ),
};

type GroupKey = "play" | "compete" | "you";

const GROUPS: { key: GroupKey; accent: string; tiles: Tile[] }[] = [
  {
    key: "play",
    accent: "green",
    tiles: [
      { to: "/play", label: "nav.play", icon: "pawn" },
      { to: "/coach", label: "nav.coach", icon: "coach" },
      { to: "/academy", label: "nav.academy", icon: "cap" },
      { to: "/puzzles", label: "nav.puzzles", icon: "puzzle" },
      { to: "/analysis", label: "nav.analysis", icon: "magnifier" },
    ],
  },
  {
    key: "compete",
    accent: "wood",
    tiles: [
      { to: "/tournaments", label: "nav.tournaments", icon: "cup" },
      { to: "/play/online", label: "online.lobbyTitle", icon: "duel" },
      { to: "/leaderboard", label: "social.boardTitle", icon: "podium" },
    ],
  },
  {
    key: "you",
    accent: "ebony",
    tiles: [
      { to: "/profile", label: "nav.profile", icon: "profile" },
      { to: "/friends", label: "nav.friends", icon: "friends" },
      { to: "/messages", label: "social.dmTitle", icon: "envelope" },
      { to: "/community", label: "nav.community", icon: "bubbles" },
      { to: "/notifications", label: "nav.notifications", icon: "bell" },
      { to: "/settings", label: "nav.settings", icon: "gear" },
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
              <Link className="dest-tile" to={tile.to} key={tile.to}>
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
