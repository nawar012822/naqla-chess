# External services

Free plans only. "Limits" were not re-checked against each provider's current page on 2026-12-05; read the provider page before relying on a number.

| Service | What it does here | Cost now | Single-provider risk | Swap difficulty |
| --- | --- | --- | --- | --- |
| Cloudflare Pages | Hosts the site and `/api/*` functions (test host `naqla-chess-test.pages.dev`) | Free plan | Site and API down together | Low: Vercel config is kept (`vercel.json`, `api/`) |
| Vercel | Backup host config | Free plan, not the live host now | None while unused | n/a |
| Supabase | Database, sign-in, realtime, storage | Free plan, no automatic backups | High: everything player-related lives here | High: SQL files in `docs/` rebuild the schema, auth users need an export |
| GitHub | Source code, CI | Free | Code only | Low |
| Gemini, Groq, OpenRouter, Cloudflare AI | Coach explanations (chain of providers, engine facts only) | Free tiers | Low: chain, any can fail | Low: `docs/coach-providers.md` |
| Google Fonts | Cairo and DM Sans | Free | Third-party request on every page load | Low: self-host the font files |
| chess.com public API | Optional game import by username | Free | Import stops if it changes | Low |
| Web Push (browser vendors) | Push notifications, VAPID keys | Free | None | n/a |
| Stockfish.js (npm package) | Computer opponent and analysis, runs in the browser | Free, GPL-3.0 | None | n/a |

Rule in force: nothing paid is switched on without the owner's explicit approval.
