# نَقْلة | NAQLA

**Every move tells a story.**  
An Arabic-first chess space built around learning, playing, and reviewing real games.\n\n**Live site:** https://naqla-chess.vercel.app

## Current implementation

This repository currently contains the first browser-playable MVP:

- Responsive React + TypeScript + Vite application.
- Arabic-first interface with Egyptian Arabic copy and an English option.
- RTL/LTR interface direction; chessboard orientation is controlled separately.
- Legal chess moves powered by `chess.js`, including check/checkmate, castling, en passant, and promotion.
- Local two-player play on one device.
- Move history, undo, reset, board flip, and game status.
- PGN import, display, clipboard copy, and download.
- Beginner chess principles page.
- Light/dark theme and local interface preferences.
- GitHub Actions workflow for six chess-rule tests, TypeScript checks, and production builds.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Type-check and build:

```bash
npm run typecheck
npm run build
```

## Product roadmap

Not yet implemented: online multiplayer, accounts, player profiles, friends, chat, tournaments, ratings, Stockfish engine analysis, interactive puzzle verification, cloud sync, anti-cheat, and server-side administration.

These features must not be presented as available until they have been implemented and tested.

## Privacy and security

The current version is browser-only. Moves and PGN parsing happen locally; language and theme preferences are stored in local browser storage. There is no authentication service or cloud database.

See [SECURITY.md](SECURITY.md) for the current security scope and development requirements. Never commit credentials or API keys.

## Verification status

Latest verified commit: `3801f331a24bed15b97653047047d2b1f32ff287`. GitHub Actions completed successfully: six rule tests passed, TypeScript passed, production build passed. Vercel deployment is READY and the live site returned HTTP 200.
