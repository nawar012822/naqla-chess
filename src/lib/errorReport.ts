/**
 * Free browser error reporting. Unhandled errors go to the report_client_error() database
 * function (docs/migrations/2026-12-05-client-errors.sql). No third-party service, no email, no
 * user id and no query string is sent. If the function is not installed yet, the first failed
 * call switches reporting off for the rest of the visit, so nothing loops or shows an error.
 */

import { supabaseClient } from "./supabase.ts";

export type ErrorReport = { message: string; stack: string; route: string; userAgent: string };

const MAX_PER_VISIT = 5;

/** Browser noise that is not a bug in the app. */
const IGNORED = [/ResizeObserver loop/i, /^Script error\.?$/i, /extension:\/\//i, /chrome-extension/i, /moz-extension/i];

export function shapeReport(input: { message?: unknown; stack?: unknown }, route: string, userAgent: string): ErrorReport | null {
  const message = String(input.message ?? "").trim().slice(0, 500);
  if (!message) return null;
  const stack = String(input.stack ?? "").slice(0, 4000);
  if (IGNORED.some((pattern) => pattern.test(message) || pattern.test(stack))) return null;
  return { message, stack, route: (route.split("?")[0].split("#")[0] || "/").slice(0, 200), userAgent: userAgent.slice(0, 300) };
}

export function createReporter(send: (report: ErrorReport) => Promise<boolean>) {
  const seen = new Set<string>();
  let sent = 0;
  let off = false;
  return async function report(report: ErrorReport | null): Promise<void> {
    if (!report || off || sent >= MAX_PER_VISIT) return;
    const key = `${report.route}|${report.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    sent += 1;
    try {
      if (!(await send(report))) off = true;
    } catch {
      off = true;
    }
  };
}

/** Called once from main.tsx in production builds. */
export function installErrorReporting(): void {
  const report = createReporter(async (r) => {
    const client = await supabaseClient();
    if (!client) return false;
    const { error } = await client.rpc("report_client_error", {
      p_message: r.message,
      p_stack: r.stack,
      p_route: r.route,
      p_build: "web",
      p_user_agent: r.userAgent,
    });
    return !error;
  });
  window.addEventListener("error", (event) => {
    void report(shapeReport({ message: event.message, stack: event.error?.stack }, window.location.pathname, navigator.userAgent));
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason as { message?: unknown; stack?: unknown } | string | undefined;
    const input = typeof reason === "object" && reason ? reason : { message: reason };
    void report(shapeReport(input, window.location.pathname, navigator.userAgent));
  });
}
