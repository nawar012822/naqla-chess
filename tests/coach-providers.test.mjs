import test from "node:test";
import assert from "node:assert/strict";
import {
  buildExplanationPrompt,
  clampExplanation,
  classifyStatus,
  providerChain,
  PROVIDER_ORDER,
} from "../src/features/coach/providers.ts";
import { handleCoachRequest, resetCoachRateLimit } from "../src/features/coach/server.ts";

const ALL_KEYS = {
  GEMINI_API_KEY: "g-key",
  GROQ_API_KEY: "q-key",
  OPENROUTER_API_KEY: "o-key",
  CLOUDFLARE_ACCOUNT_ID: "acct",
  CLOUDFLARE_AI_TOKEN: "cf-key",
};

const SUPABASE = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon" };
const USER = { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", role: "authenticated", email: "qa@example.com" };

const facts = {
  fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
  side: "b",
  moveNumber: 3,
  playedSan: "Nf6",
  bestSan: "d6",
  lossCp: 240,
  category: "blunder",
  phase: "opening",
  locale: "ar-EG",
};

/** A fetch that answers the Supabase token check, then hands provider calls to `provider`. */
function fakeFetch(provider, log = []) {
  return async (url, init) => {
    const target = String(url);
    log.push(target);
    if (target.includes("/auth/v1/user")) {
      if (provider.auth === "deny") return new Response(JSON.stringify({ message: "bad token" }), { status: 401 });
      return new Response(JSON.stringify(USER), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return provider(target, init);
  };
}

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("the chain follows the designed order and only includes providers with keys", () => {
  assert.deepEqual(providerChain({}), []);
  assert.deepEqual(providerChain({ GEMINI_API_KEY: " " }), []);
  // Workers AI needs both the account and the token.
  assert.deepEqual(providerChain({ CLOUDFLARE_ACCOUNT_ID: "acct" }), []);
  assert.deepEqual(providerChain(ALL_KEYS).map((p) => p.id), PROVIDER_ORDER);
  assert.deepEqual(providerChain({ OPENROUTER_API_KEY: "k" }).map((p) => p.id), ["openrouter"]);
});

test("each provider builds its own request shape and reads its own answer", async () => {
  const [gemini, groq, openrouter, workers] = providerChain(ALL_KEYS);
  const prompt = buildExplanationPrompt(facts);

  const g = gemini.build(prompt);
  assert.match(g.url, /generativelanguage\.googleapis\.com\/v1beta\/models\/.+:generateContent$/);
  assert.equal(g.headers["x-goog-api-key"], "g-key");
  assert.equal(g.body.generationConfig.maxOutputTokens, 400);
  assert.match(g.body.systemInstruction.parts[0].text, /المحرك/);
  assert.equal(gemini.parse({ candidates: [{ content: { parts: [{ text: "جزء أول " }, { text: "وجزء ثاني" }] } }] }), "جزء أول وجزء ثاني");
  assert.equal(gemini.parse({ candidates: [] }), null);

  const q = groq.build(prompt);
  assert.equal(q.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(q.headers.Authorization, "Bearer q-key");
  assert.equal(q.body.messages[0].role, "system");
  assert.equal(groq.parse({ choices: [{ message: { content: "ok" } }] }), "ok");
  assert.equal(groq.parse({ choices: [{ message: { content: "   " } }] }), null);

  const o = openrouter.build(prompt);
  assert.equal(o.url, "https://openrouter.ai/api/v1/chat/completions");
  assert.match(o.body.model, /:free$/);
  assert.equal(o.headers["X-Title"], "NAQLA");
  assert.equal(openrouter.parse({ choices: [{ message: { content: "ok" } }] }), "ok");

  const w = workers.build(prompt);
  assert.equal(w.url, "https://api.cloudflare.com/client/v4/accounts/acct/ai/run/@cf/meta/llama-3.1-8b-instruct");
  assert.equal(w.headers.Authorization, "Bearer cf-key");
  assert.equal(workers.parse({ result: { response: "ok" } }), "ok");
  assert.equal(workers.parse({ result: {} }), null);
});

test("a model can be overridden by environment without touching the code", () => {
  const [groq] = providerChain({ GROQ_API_KEY: "k", GROQ_MODEL: "openai/gpt-oss-120b" });
  assert.equal(groq.model, "openai/gpt-oss-120b");
  assert.equal(groq.build({ system: "s", user: "u" }).body.model, "openai/gpt-oss-120b");
});

test("the prompt carries the engine facts and forbids the model from judging them", () => {
  const ar = buildExplanationPrompt(facts);
  assert.match(ar.user, /r1bqkbnr/);
  assert.match(ar.user, /الأسود/);
  assert.match(ar.user, /Nf6/);
  assert.match(ar.user, /d6/);
  assert.match(ar.user, /2\.40/);
  assert.match(ar.system, /لا تحكم على قانونية/);
  assert.match(ar.system, /لا تعطِ نسبة دقة/);

  const en = buildExplanationPrompt({ ...facts, locale: "en", lossCp: null, mateLoss: true, bestSan: undefined });
  assert.match(en.user, /forced mate/);
  assert.doesNotMatch(en.user, /Engine's best move/);
  assert.match(en.system, /Do not judge whether a move is legal/);

  const thin = buildExplanationPrompt({ fen: facts.fen, side: "w", moveNumber: 1, playedSan: "e4", locale: "en" });
  assert.match(thin.user, /not measured/);
});

test("statuses map to reasons the chain can act on", () => {
  assert.equal(classifyStatus(429), "rate-limited");
  assert.equal(classifyStatus(401), "unauthorized");
  assert.equal(classifyStatus(403), "unauthorized");
  assert.equal(classifyStatus(402), "quota");
  assert.equal(classifyStatus(400), "bad-request");
  assert.equal(classifyStatus(404), "bad-request");
  assert.equal(classifyStatus(500), "unavailable");
  assert.equal(classifyStatus(503), "unavailable");
  assert.equal(classifyStatus(504), "timeout");
  assert.equal(clampExplanation("  نص  "), "نص");
  assert.equal(clampExplanation("x".repeat(20), 10).length, 10);
});

test("the endpoint refuses everything that is not a signed-in, well-formed request", async () => {
  resetCoachRateLimit();
  const log = [];
  const okProvider = fakeFetch(() => json(200, { candidates: [{ content: { parts: [{ text: "ok" }] } }] }), log);

  const base = { method: "POST", authorization: "Bearer tok", body: { facts }, env: { ...SUPABASE, ...ALL_KEYS }, fetchImpl: okProvider };
  assert.equal((await handleCoachRequest({ ...base, method: "GET" })).status, 405);
  assert.equal((await handleCoachRequest({ ...base, env: ALL_KEYS })).status, 500);
  assert.equal((await handleCoachRequest({ ...base, authorization: null })).status, 401);
  assert.equal((await handleCoachRequest({ ...base, authorization: "Basic x" })).status, 401);
  const denied = await handleCoachRequest({ ...base, fetchImpl: fakeFetch(Object.assign(() => json(200, {}), { auth: "deny" }), log) });
  assert.equal(denied.status, 401);
  assert.equal(denied.body.error, "not-signed-in");
  assert.equal((await handleCoachRequest({ ...base, body: { facts: { fen: "nope", side: "b", playedSan: "Nf6" } } })).status, 400);
  assert.equal((await handleCoachRequest({ ...base, body: { facts: { ...facts, side: "x" } } })).status, 400);
  assert.equal((await handleCoachRequest({ ...base, body: { facts: { ...facts, playedSan: "" } } })).status, 400);
  assert.equal((await handleCoachRequest({ ...base, body: "not json" })).status, 400);
});

test("no key at all is a clear 503 the UI can explain, not an error", async () => {
  resetCoachRateLimit();
  const response = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: { facts },
    env: { ...SUPABASE },
    fetchImpl: fakeFetch(() => json(500, {})),
  });
  assert.equal(response.status, 503);
  assert.equal(response.body.error, "no-provider");
  assert.deepEqual(response.body.providers, PROVIDER_ORDER);
});

test("the first working provider answers, and the endpoint never leaks a key", async () => {
  resetCoachRateLimit();
  const log = [];
  const response = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: JSON.stringify({ facts }),
    env: { ...SUPABASE, ...ALL_KEYS },
    fetchImpl: fakeFetch(() => json(200, { candidates: [{ content: { parts: [{ text: "الشرح" }] } }] }), log),
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.text, "الشرح");
  assert.equal(response.body.provider, "gemini");
  assert.equal(response.body.label, "Google Gemini");
  const serialized = JSON.stringify(response.body);
  for (const key of ["g-key", "q-key", "o-key", "cf-key"]) assert.ok(!serialized.includes(key));
});

test("an exhausted provider falls through to the next one", async () => {
  resetCoachRateLimit();
  const seen = [];
  const response = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: { facts },
    env: { ...SUPABASE, ...ALL_KEYS },
    fetchImpl: fakeFetch((url) => {
      seen.push(url);
      if (url.includes("googleapis")) return json(429, { error: "quota" });
      if (url.includes("groq")) return json(200, { choices: [{ message: { content: "شرح من جروك" } }] });
      return json(500, {});
    }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.provider, "groq");
  assert.equal(seen.filter((u) => u.includes("openrouter")).length, 0);
});

test("when every provider fails the reason for each one comes back", async () => {
  resetCoachRateLimit();
  const allLimited = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: { facts },
    env: { ...SUPABASE, ...ALL_KEYS },
    fetchImpl: fakeFetch(() => json(429, {})),
  });
  assert.equal(allLimited.status, 429);
  assert.equal(allLimited.body.error, "rate-limited");
  assert.equal(allLimited.body.tried.length, 4);

  resetCoachRateLimit();
  const broken = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: { facts },
    env: { ...SUPABASE, ...ALL_KEYS },
    fetchImpl: fakeFetch(() => json(500, {})),
  });
  assert.equal(broken.status, 502);
  assert.equal(broken.body.error, "all-failed");
  assert.deepEqual(broken.body.tried.map((entry) => entry.reason), ["unavailable", "unavailable", "unavailable", "unavailable"]);

  resetCoachRateLimit();
  const silent = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: { facts },
    env: { ...SUPABASE, ...ALL_KEYS },
    fetchImpl: fakeFetch(() => {
      const error = new Error("took too long");
      error.name = "TimeoutError";
      throw error;
    }),
  });
  assert.equal(silent.status, 502);
  assert.deepEqual(silent.body.tried.map((entry) => entry.reason), ["timeout", "timeout", "timeout", "timeout"]);

  resetCoachRateLimit();
  const empty = await handleCoachRequest({
    method: "POST",
    authorization: "Bearer tok",
    body: { facts },
    env: { ...SUPABASE, GEMINI_API_KEY: "k" },
    fetchImpl: fakeFetch(() => json(200, { candidates: [] })),
  });
  assert.equal(empty.status, 502);
  assert.deepEqual(empty.body.tried, [{ provider: "gemini", reason: "bad-response" }]);
});

test("one account cannot loop the free tier", async () => {
  resetCoachRateLimit();
  const run = () =>
    handleCoachRequest({
      method: "POST",
      authorization: "Bearer tok",
      body: { facts },
      env: { ...SUPABASE, ...ALL_KEYS },
      fetchImpl: fakeFetch(() => json(200, { candidates: [{ content: { parts: [{ text: "ok" }] } }] })),
    });
  for (let i = 0; i < 10; i += 1) assert.equal((await run()).status, 200);
  const eleventh = await run();
  assert.equal(eleventh.status, 429);
  assert.equal(eleventh.body.error, "rate-limited");
  resetCoachRateLimit();
});
