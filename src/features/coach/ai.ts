import { supabaseClient } from "../../lib/supabase.ts";
import type { CoachFacts } from "./providers.ts";

/**
 * The browser side of the coach explanation. It sends engine facts to /api/coach and gets back
 * either a short explanation or a reason it is unavailable. Nothing here can change a review:
 * when the explanation is missing, the engine review on the page is unchanged.
 */

export type ExplanationResult =
  | { kind: "ok"; text: string; label: string; model: string }
  | { kind: "no-provider" }
  | { kind: "limited" }
  | { kind: "signed-out" }
  | { kind: "error" };

/**
 * How long the panel waits for a model before it stops waiting.
 *
 * The panel never blocks on this: the engine's own explanation is on screen from the first frame
 * and a late answer only replaces it. The limit exists so a provider that accepts the connection
 * and then says nothing cannot hold a request open for the life of the page.
 */
const REQUEST_TIMEOUT_MS = 12_000;

type CoachResponse = { text?: string; label?: string; model?: string; error?: string };

/**
 * The model writes markdown out of habit, and this panel shows plain text: without this the
 * backticks around a move name land on the page as characters. Only the markers are dropped; the
 * model's words are not touched.
 */
function plainText(text: string): string {
  return text
    .replace(/[`*]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export async function requestExplanation(facts: CoachFacts): Promise<ExplanationResult> {
  const client = await supabaseClient();
  if (!client) return { kind: "signed-out" };
  const session = (await client.auth.getSession()).data.session;
  if (!session?.access_token) return { kind: "signed-out" };

  let response: Response;
  try {
    response = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ facts }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { kind: "error" };
  }

  let body: CoachResponse = {};
  try {
    body = (await response.json()) as CoachResponse;
  } catch {
    body = {};
  }

  if (response.ok && typeof body.text === "string" && body.text.trim().length > 0) {
    return { kind: "ok", text: plainText(body.text), label: body.label ?? "AI", model: body.model ?? "" };
  }
  if (response.status === 401) return { kind: "signed-out" };
  if (response.status === 503 && body.error === "no-provider") return { kind: "no-provider" };
  if (response.status === 429) return { kind: "limited" };
  return { kind: "error" };
}
