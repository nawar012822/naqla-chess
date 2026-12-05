# Coach explanation providers

The coach review runs on the engine alone. Stockfish produces the evaluations, the best move,
the loss per move and the phase summary; the report, the graph, the replay and the practice
puzzles all come from those numbers and work with no account, no key and no network beyond the
page itself.

A language model adds one thing on top: a short written explanation of a single position, in the
player's language. Spec 5.8 allows that, with two conditions this code keeps:

- the generated text is never the authority on legality or on the engine's evaluation, and
- if no free, stable service is available, the engine and rule based coach is delivered first,
  and any extra service is documented with its cost before it is switched on.

That is the state of this document: every provider below is implemented, tested and wired, and
each one is waiting for its key. Nothing is enabled until a key exists in the host environment.

## What the endpoint does

`POST /api/coach` with `{ facts: CoachFacts }` and the caller's Supabase access token.

1. Verifies the token (`401` when it is missing or invalid).
2. Validates the facts (`400` when the FEN, side or played move is unusable).
3. Builds one prompt from those facts. The prompt tells the model what the engine found and
   forbids it from judging legality, inventing moves or evaluation numbers, quoting an accuracy
   percentage, or claiming the evaluation measures skill.
4. Walks the provider chain in order and returns the first answer as
   `{ text, provider, label, model }`.
5. If no provider has a key: `503 { error: "no-provider" }`, which the page shows as
   "AI explanations are not enabled yet" next to the engine review, which is unaffected.
6. If every provider is out of free quota: `429`. If they all fail for other reasons:
   `502 { error: "all-failed", tried: [...] }`.

The same module (`src/features/coach/server.ts`) runs on both hosts:

- Cloudflare Pages: `functions/api/coach.ts` (the live site)
- Vercel: `api/coach.ts` (the backup host)

Keys are read from the host environment only. They are never in the bundle the browser
downloads, never in this repository, and never in a response body.

## The chain

Tried in this order. A missing or exhausted key only means the next provider is asked.

| Order | Provider | Environment variables | Default model | Free tier | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Google Gemini | `GEMINI_API_KEY`, optional `GEMINI_MODEL` | `gemini-2.5-flash` | Free tier on the API key's project, per-model request and token limits, resets daily | Ready, needs key |
| 2 | Groq | `GROQ_API_KEY`, optional `GROQ_MODEL` | `llama-3.3-70b-versatile` | Free developer tier with per-minute and per-day limits | Ready, needs key |
| 3 | OpenRouter | `OPENROUTER_API_KEY`, optional `OPENROUTER_MODEL` | `meta-llama/llama-3.3-70b-instruct:free` | `:free` models only, with request-per-minute and request-per-day caps | Ready, needs key |
| 4 | Cloudflare Workers AI | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`, optional `CLOUDFLARE_AI_MODEL` | `@cf/meta/llama-3.1-8b-instruct` | Daily free allowance measured in Neurons | Ready, needs key |

Optional: `COACH_TIMEOUT_MS` (default `12000`, clamped to 3000–30000) is how long one provider
gets before the chain moves on.

Limits and terms, as published by each provider:

- Gemini rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
- Gemini terms (the unpaid tier's data handling): https://ai.google.dev/gemini-api/terms
- Groq rate limits: https://console.groq.com/docs/rate-limits
- OpenRouter limits: https://openrouter.ai/docs/api-reference/limits
- Workers AI pricing and free allowance: https://developers.cloudflare.com/workers-ai/platform/pricing/

Those pages are the source of truth for the numbers; do not copy a quota into code or into a
page. Two facts worth knowing before choosing which key to add first:

- On Gemini's unpaid tier, prompts may be used to improve the product and may be reviewed by
  people. The prompt here contains only a FEN and engine facts, no account data, no email and no
  name, but the user is told the text is generated and the request carries nothing personal.
- OpenRouter's `:free` caps depend on whether the account has ever bought credits; the lowest
  cap is small enough that it is a last resort, not the first choice.

Mistral was checked and dropped: its free "experiment" plan allows no API usage at all
(requests are refused with HTTP 402), so it cannot serve a free tier.
https://docs.mistral.ai/deployment/laplateforme/tier/

## Turning a provider on

Cloudflare Pages, project `naqla-chess-test`, Settings → Environment variables: add the variable
as an encrypted secret for Production (and Preview if used), then redeploy from `main`. The value
is never pasted into a message, a file in the repository, or the front end. Vercel, if it is ever
used again, takes the same names.

The order is fixed in code (`PROVIDER_ORDER` in `src/features/coach/providers.ts`). Adding a
fifth provider means adding one adapter with `build` and `parse`, and putting it in that list.

## What the user sees

| Situation | The panel shows |
| --- | --- |
| No key configured | "AI explanations are not enabled yet" plus a line saying the engine review works without it |
| First provider answers | The explanation, the provider name and model, and a line that the text is generated and the evaluation is the engine's |
| Every provider out of quota | "The free quota is used up right now. Try again later." |
| Providers failed | "The service did not answer. The review above is unaffected." with a retry |
| Not signed in | "Sign in to ask for an explanation." |

The review itself never waits for this: evaluations, phases, graph, replay, practice and the
exported report are all engine-only.

## Known limits

- The request guard is per server instance: 10 explanation requests per account per 10 minutes
  (`RATE_MAX`, `RATE_WINDOW_MS` in `src/features/coach/server.ts`). On a serverless host a user
  could spread requests across instances, so the real cap is the provider's own free tier. A
  database counter is the next step if the free quotas ever become tight.
- Explanations are not stored. Each request is one call, nothing is written to the database.
- The model is asked for two to four sentences; the answer is trimmed to 1200 characters before
  it is returned.
- Tests never call a real provider. `tests/coach-providers.test.mjs` covers the request shape of
  all four adapters, the response parsing, the failure classification, the fallback order, the
  no-key answer, the auth and validation refusals, the rate guard, and that no key appears in a
  response.
