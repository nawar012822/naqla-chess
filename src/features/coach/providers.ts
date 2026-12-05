/**
 * The coach's explanation providers.
 *
 * The engine decides what is true: which move was best, how much evaluation the played move
 * gave away, and whether a position is mate. A language model only writes the sentence that
 * explains those facts to a person (spec 5.8: the generated explanation is never the authority
 * on legality or on the engine's evaluation).
 *
 * Every provider here has a free tier. They are tried in a fixed order and the first one that
 * answers wins, so a missing or exhausted key only means the next one is asked. All of this runs
 * on the server; the keys never reach the browser and never go into the repository.
 */

import { SITE_URL } from "../../lib/site.ts";

export type CoachProviderId = "gemini" | "groq" | "openrouter" | "workers-ai";

export type CoachEnv = {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_AI_TOKEN?: string;
  CLOUDFLARE_AI_MODEL?: string;
};

export type CoachLocale = "ar-EG" | "en";

/** What the engine found. The model explains this and is told not to add to it. */
export type CoachFacts = {
  fen: string;
  /** The side that had to move in this position. */
  side: "w" | "b";
  moveNumber: number;
  /** The move that was played, in readable notation. */
  playedSan: string;
  /** The engine's move, when it differs from the played one. */
  bestSan?: string;
  /** Centipawns given away by the played move; null when it was a mate swing. */
  lossCp?: number | null;
  /** True when the played move turned a playable position into a lost one by force. */
  mateLoss?: boolean;
  /** The engine's own label for the move. */
  category?: string;
  phase?: "opening" | "middlegame" | "endgame";
  locale: CoachLocale;
};

const ARABIC_SIDE: Record<"w" | "b", string> = { w: "الأبيض", b: "الأسود" };
const ENGLISH_SIDE: Record<"w" | "b", string> = { w: "White", b: "Black" };
const ARABIC_PHASE: Record<string, string> = { opening: "الافتتاح", middlegame: "وسط المباراة", endgame: "النهاية" };
const ENGLISH_PHASE: Record<string, string> = { opening: "the opening", middlegame: "the middlegame", endgame: "the endgame" };
const ARABIC_CATEGORY: Record<string, string> = { blunder: "خطأ فادح", mistake: "خطأ", inaccuracy: "عدم دقة", good: "نقلة جيدة" };
const ENGLISH_CATEGORY: Record<string, string> = { blunder: "a blunder", mistake: "a mistake", inaccuracy: "an inaccuracy", good: "a good move" };

function lossText(facts: CoachFacts, arabic: boolean): string {
  if (facts.mateLoss) return arabic ? "النقلة سمحت بكش مات (خسارة قسرية)" : "the move allowed a forced mate";
  if (facts.lossCp === undefined || facts.lossCp === null) return arabic ? "غير محدد" : "not measured";
  const pawns = (facts.lossCp / 100).toFixed(2);
  return arabic ? `${pawns} بيدق` : `${pawns} pawns`;
}

/** The two messages every provider sends. Kept here so all providers explain the same way. */
export function buildExplanationPrompt(facts: CoachFacts): { system: string; user: string } {
  const arabic = facts.locale === "ar-EG";
  if (arabic) {
    const system = [
      "أنت مساعد شرح شطرنج داخل موقع نَقْلة.",
      "اشرح للاعب بالعربية المصرية البسيطة لماذا كانت نقلته أفضل أو أسوأ، في جملتين إلى أربع جمل.",
      "قيود صارمة:",
      "- لا تحكم على قانونية أي نقلة ولا تصحح قواعد الشطرنج؛ المحرك والموقع هما المرجع.",
      "- لا تخترع نقلات أو أرقام تقييم غير المذكورة في المعطيات.",
      "- لا تعطِ نسبة دقة ولا تقل إن التقييم يقيس مستوى اللاعب.",
      "- لا تقترح خدمات أو روابط.",
      "اذكر النقلة الأفضل إن ذُكرت، واشرح الفكرة خلفها.",
    ].join("\n");
    const lines = [
      `الموضع (FEN): ${facts.fen}`,
      `صاحب الدور: ${ARABIC_SIDE[facts.side]}`,
      `رقم النقلة: ${facts.moveNumber}`,
      `النقلة الملعوبة: ${facts.playedSan}`,
    ];
    if (facts.bestSan) lines.push(`النقلة الأفضل حسب المحرك: ${facts.bestSan}`);
    lines.push(`خسارة التقييم: ${lossText(facts, true)}`);
    if (facts.category) lines.push(`تصنيف المحرك للنقلة: ${ARABIC_CATEGORY[facts.category] ?? facts.category}`);
    if (facts.phase) lines.push(`المرحلة: ${ARABIC_PHASE[facts.phase] ?? facts.phase}`);
    lines.push("اشرح الموضع للاعب.");
    return { system, user: lines.join("\n") };
  }
  const system = [
    "You are the explanation helper inside NAQLA, a chess site.",
    "Explain to the player, in two to four plain sentences, why their move was good or bad.",
    "Hard limits:",
    "- Do not judge whether a move is legal and do not restate the rules of chess; the engine and the site are the authority.",
    "- Do not invent moves or evaluation numbers that are not in the facts below.",
    "- Do not give an accuracy percentage and do not claim the evaluation measures the player's skill.",
    "- Do not suggest services or links.",
    "Name the better move when one is given, and explain the idea behind it.",
  ].join("\n");
  const lines = [
    `Position (FEN): ${facts.fen}`,
    `Side to move: ${ENGLISH_SIDE[facts.side]}`,
    `Move number: ${facts.moveNumber}`,
    `Move played: ${facts.playedSan}`,
  ];
  if (facts.bestSan) lines.push(`Engine's best move: ${facts.bestSan}`);
  lines.push(`Evaluation lost: ${lossText(facts, false)}`);
  if (facts.category) lines.push(`Engine label: ${ENGLISH_CATEGORY[facts.category] ?? facts.category}`);
  if (facts.phase) lines.push(`Phase: ${ENGLISH_PHASE[facts.phase] ?? facts.phase}`);
  lines.push("Explain this position to the player.");
  return { system, user: lines.join("\n") };
}

export type ProviderRequest = { url: string; headers: Record<string, string>; body: unknown };

export type CoachProvider = {
  id: CoachProviderId;
  /** Shown to the user when this provider wrote the explanation. */
  label: string;
  model: string;
  build: (prompt: { system: string; user: string }) => ProviderRequest;
  /** The explanation text, or null when the answer does not carry one. */
  parse: (json: unknown) => string | null;
};

function pick(value: unknown, path: string[]): unknown {
  let node = value;
  for (const key of path) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

function joinedParts(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const texts = value
    .map((part) => (typeof part === "object" && part !== null ? (part as Record<string, unknown>).text : undefined))
    .filter((text): text is string => typeof text === "string" && text.trim().length > 0);
  return texts.length > 0 ? texts.join("") : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

const GEMINI_DEFAULT = "gemini-2.5-flash";
const GROQ_DEFAULT = "llama-3.3-70b-versatile";
const OPENROUTER_DEFAULT = "meta-llama/llama-3.3-70b-instruct:free";
const WORKERS_AI_DEFAULT = "@cf/meta/llama-3.1-8b-instruct";

function gemini(env: CoachEnv): CoachProvider | null {
  const key = (env.GEMINI_API_KEY ?? "").trim();
  if (!key) return null;
  const model = (env.GEMINI_MODEL ?? "").trim() || GEMINI_DEFAULT;
  return {
    id: "gemini",
    label: "Google Gemini",
    model,
    build: ({ system, user }) => ({
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 400 },
      },
    }),
    parse: (json) => joinedParts(pick(json, ["candidates", "0", "content", "parts"])),
  };
}

function groq(env: CoachEnv): CoachProvider | null {
  const key = (env.GROQ_API_KEY ?? "").trim();
  if (!key) return null;
  const model = (env.GROQ_MODEL ?? "").trim() || GROQ_DEFAULT;
  return {
    id: "groq",
    label: "Groq",
    model,
    build: ({ system, user }) => ({
      url: "https://api.groq.com/openai/v1/chat/completions",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: {
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.4,
        max_tokens: 400,
      },
    }),
    parse: (json) => textOrNull(pick(json, ["choices", "0", "message", "content"])),
  };
}

function openrouter(env: CoachEnv): CoachProvider | null {
  const key = (env.OPENROUTER_API_KEY ?? "").trim();
  if (!key) return null;
  const model = (env.OPENROUTER_MODEL ?? "").trim() || OPENROUTER_DEFAULT;
  return {
    id: "openrouter",
    label: "OpenRouter",
    model,
    build: ({ system, user }) => ({
      url: "https://openrouter.ai/api/v1/chat/completions",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
        "HTTP-Referer": SITE_URL,
        "X-Title": "NAQLA",
      },
      body: {
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.4,
        max_tokens: 400,
      },
    }),
    parse: (json) => textOrNull(pick(json, ["choices", "0", "message", "content"])),
  };
}

function workersAi(env: CoachEnv): CoachProvider | null {
  const account = (env.CLOUDFLARE_ACCOUNT_ID ?? "").trim();
  const token = (env.CLOUDFLARE_AI_TOKEN ?? "").trim();
  if (!account || !token) return null;
  const model = (env.CLOUDFLARE_AI_MODEL ?? "").trim() || WORKERS_AI_DEFAULT;
  return {
    id: "workers-ai",
    label: "Cloudflare Workers AI",
    model,
    build: ({ system, user }) => ({
      url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: {
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        max_tokens: 400,
      },
    }),
    parse: (json) => textOrNull(pick(json, ["result", "response"])),
  };
}

/** Every provider that has its key set, in the order they are tried. */
export function providerChain(env: CoachEnv): CoachProvider[] {
  return [gemini(env), groq(env), openrouter(env), workersAi(env)].filter((provider): provider is CoachProvider => provider !== null);
}

/** The order the site is designed around, whether or not a key is present yet. */
export const PROVIDER_ORDER: CoachProviderId[] = ["gemini", "groq", "openrouter", "workers-ai"];

export type CoachFailure = "rate-limited" | "unauthorized" | "quota" | "bad-request" | "unavailable" | "bad-response" | "timeout";

/** Turns a provider's HTTP status into a reason the chain can act on and the UI can show. */
export function classifyStatus(status: number): CoachFailure {
  if (status === 429) return "rate-limited";
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 402) return "quota";
  if (status === 408 || status === 504) return "timeout";
  if (status >= 400 && status < 500) return "bad-request";
  return "unavailable";
}

/** Trim provider prose to something a card can hold, without touching its meaning. */
export function clampExplanation(text: string, limit = 1200): string {
  const clean = text.trim().replace(/\r\n/g, "\n");
  return clean.length <= limit ? clean : clean.slice(0, limit - 1).trimEnd() + "…";
}
