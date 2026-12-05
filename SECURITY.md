# Security notes

## Current release scope

NAQLA is a browser-based chess application. It supports local two-player play and a local Stockfish computer opponent. It does not provide accounts, multiplayer networking, chat, cloud storage, payments, or server APIs.

## Data handling

- Game moves, PGN import, and Stockfish computer moves are processed in the browser.
- The computer opponent and post-game review run in separate Web Workers and do not require a NAQLA server connection.
- Interface language, theme preferences, and compact review summaries are stored in local browser storage.
- PGN files and move histories are not uploaded by the review feature; only aggregate review counts are retained locally.
- PGN export is initiated by the user as a local download.
- Do not paste private information into PGN headers.

## Transport and headers

`vercel.json` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS and a Content Security Policy. The CSP ships in report-only mode until it has been verified in a real browser session, because a wrong policy silently breaks the WebAssembly engine. Enforce it only after that check.

## Service worker

`public/sw.js` caches the app shell. Navigation is network-first so a new deploy is picked up on the next visit; hashed assets are cache-first. The engine directory is never cached. The worker stores no user data.

## Development requirements

- Never commit API keys, tokens, passwords, service-role keys, or private credentials.
- Do not add authentication or multiplayer until server-side authorization, rate limits, abuse controls, and data retention policies are designed and tested.
- Treat imported PGN as untrusted user input and keep parsing on the client unless there is a reviewed reason to move it server-side.
- Do not describe local play as online play, Stockfish strength presets as a user rating, or static educational tips as engine analysis.
- Keep the Stockfish engine unmodified when copying it from its pinned package version, and preserve the GPL-3.0 license text and attribution.

## Reporting

Please report security concerns privately to the repository owner rather than publishing exploit details in an issue.

