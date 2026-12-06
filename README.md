# نَقْلة | NAQLA

**Every move tells a story.**  
An Arabic-first chess space built around learning, playing, and reviewing real games.

**Live site:** https://naqla-chess-test.pages.dev

## Current implementation

- Routed React + TypeScript + Vite application with a real i18n layer.
- Nine routed pages plus privacy, terms and licence pages.
- Responsive React + TypeScript + Vite application.
- Egyptian Arabic-first interface with English language option.
- RTL/LTR interface direction, independent from board orientation.
- Legal chess rules powered by `chess.js`.
- Local two-player mode.
- Play against Stockfish 19 lite single-threaded WebAssembly in the browser.
- Three computer difficulty presets.
- Move history, undo, reset, board flip, and game status.
- PGN import, display, clipboard copy, and download.
- Beginner chess principles page.
- Light/dark theme and local interface preferences.
- Automated tests for legal moves, castling, en passant, promotion, checkmate, PGN round-trip, evaluation maths, piece glyphs, translation key parity and routing.
- Per-page SEO metadata, `sitemap.xml`, `robots.txt`, installable PWA manifest and an offline app shell.
- Security headers and a report-only Content Security Policy in `public/_headers`, served by Cloudflare Pages, the only host.
- GitHub Actions checks for tests, TypeScript, and production build.

## Project layout

See [docs/architecture.md](docs/architecture.md). Messages live in `src/i18n/locales/`; `ar-EG.ts` is the key reference and every other locale must match it.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Type-check, tests, and production build:

```bash
npm test
npm run typecheck
npm run build
```

The build copies the browser Stockfish engine and its license notice to `public/engine/`.

## Audit

The 5 December 2026 audit in [docs/audit-2026-12-05.md](docs/audit-2026-12-05.md) records what was verified, including a production defect where the board rendered no pieces and a mirrored board under RTL. Both are fixed and covered by tests.

## Product roadmap

Not yet implemented: online multiplayer, accounts, player profiles, friends, chat, tournaments, ratings, cloud-saved games, anti-cheat, and server-side administration. A standalone tactical-puzzle library, verified puzzle solutions, adaptive long-term training plans, AI-generated explanations, multiplayer, accounts, and cloud-synced coaching history are not part of this release.

These features must not be presented as available until implemented and tested.

## Privacy and security

The current version is browser-based. Moves, PGN parsing, and computer play run on the user's device. Language and theme preferences plus a compact game-review summary are stored in local browser storage. The review does not upload PGN files or game moves. There is no authentication service or cloud database.

See [SECURITY.md](SECURITY.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No credentials or API keys are required.

## Open-source engine

The computer opponent uses Stockfish.js 19.0.1 under GPL-3.0. See [COPYING-Stockfish.txt](COPYING-Stockfish.txt) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Review the license implications before changing engine integration or redistribution.

