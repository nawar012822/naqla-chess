# Architecture

## Layout

```
src/
  App.tsx                 route switch and app shell
  main.tsx                providers: theme, i18n, router, game
  components/             Board, MoveList, Header, Footer, Toast, GameReview, shared blocks
  content/legal.ts        privacy, terms and licence text in both languages
  features/game/          useChessGame hook and the GameProvider context
  i18n/                   provider, translate helpers, locales/ar-EG.ts, locales/en.ts
  lib/                    analysis, chesscom, pieces, prefs, router, routes, seo, theme, Stockfish
  pages/                  one file per route
public/                   icons, manifest, robots.txt, sitemap.xml, sw.js, engine/
```

## Internationalisation

`src/i18n/locales/ar-EG.ts` is the source of truth for message keys. `en.ts` implements the same key set through the `Catalog` type, so a missing key is a TypeScript error and a test failure. Components never hold user-facing strings; they call `t("some.key")`. Adding a language means adding one catalog file and one entry in `translate.ts`.

Numbers and dates go through `Intl` with the active locale. Text direction is set on `<html>` from the locale; the chessboard is pinned to `direction: ltr` so it never mirrors.

## Routing

A small history-API router in `src/lib/router.tsx` with route metadata in `src/lib/routes.ts`. `Link` renders a real anchor, so middle-click, copy-link and search-engine crawling behave normally. `public/_redirects` rewrites unknown paths to `index.html` for the SPA while leaving assets, the engine and the manifest untouched.

## Game state

One game lives in `GameProvider`, above the routes, so the board, the coach and the PGN panel always see the same game. The live opponent engine and the analysis engine are separate `StockfishClient` / `StockfishAnalyzer` workers, so a review never blocks the opponent.

## Analysis rules

`src/lib/analysis.ts` holds the pure maths: Stockfish scores are normalised to White's perspective (`scoreAsWhite`), loss is measured from the mover's perspective, and the classification thresholds are exported constants (60 / 150 / 300 centipawns). Practice exercises accept any move whose evaluation is within 40 centipawns of the engine's choice, which is the documented tolerance in `EQUIVALENT_MOVE_CP`.

## Chess.com import

`src/lib/chesscom.ts` talks to the public Chess.com data API (`api.chess.com/pub`): it lists the player's monthly archives, reads the newest months the user asked for, and keeps standard chess games that carry a PGN. It needs no account, no key and no backend, and the browser calls it directly. Only the username is sent.

Two rules keep it a good citizen: months are requested one at a time instead of in parallel, and each month is cached in local storage (six hours for the archive index, fifteen minutes for the month in progress, a day for closed months), so a second visit makes no requests at all. A 404, a 429, a blocked network and an offline browser each map to their own message instead of a generic failure.

The import panel sits on the coach page. Choosing a game loads its PGN into the shared game and starts the review, so an imported game and a game played here go through exactly the same analysis path.

## Known limits

Analysis covers the first 100 plies to keep the browser responsive. Imported games are limited to the three most recent months and 24 games per load, and the import depends on Chess.com's public API staying reachable; a blocked network says so instead of failing silently. Nothing is uploaded; there is no backend yet.
