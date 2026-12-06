import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

// Every route must actually render. On 2026-12-06 01:16 every online game route went blank in
// production and the whole suite passed, because nothing in it mounted a component: a hook had
// moved below an early return, React threw on the second render, and the page showed nothing.
// This test mounts each main route in a real browser with a mocked signed-in session and fails on
// a thrown error, a console error, or an empty page. tests/render-hooks.test.mjs catches the same
// class of bug in the source, before it ships.

const ROUTES = [
  ["home", "/"],
  ["play", "/play"],
  ["online lobby", "/play/online"],
  ["online game", "/play/online/00000000-0000-4000-8000-000000000000"],
  ["puzzles", "/puzzles"],
  ["academy", "/academy"],
  ["community", "/community"],
  ["profile", "/profile"],
  ["tournaments", "/tournaments"],
  ["leaderboard", "/leaderboard"],
  ["admin", "/admin"],
];

const MOCK_USER = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "render-smoke@example.com",
  email_confirmed_at: "2026-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: "Render Smoke" },
};

const MOCK_SESSION = {
  access_token: "header.payload.signature",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: "render-smoke-refresh",
  user: MOCK_USER,
};

/** Serve the app from a dev server on a free port with a fake Supabase project attached. */
async function startServer() {
  process.env.VITE_SUPABASE_URL = "https://mock.supabase.co";
  process.env.VITE_SUPABASE_ANON_KEY = "render-smoke-anon-key";
  const server = await createServer({ configFile: "./vite.config.ts", logLevel: "error", server: { port: 0 } });
  await server.listen();
  const url = server.resolvedUrls?.local?.[0] ?? `http://localhost:${server.config.server.port}/`;
  return { server, url };
}

/** Answer every request the app makes to the fake project so no real network is touched. */
async function mockBackend(context) {
  await context.route("https://mock.supabase.co/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/auth/v1/user") return json(MOCK_USER);
    if (url.pathname === "/auth/v1/token") return json(MOCK_SESSION);
    if (url.pathname.startsWith("/auth/v1/logout")) return route.fulfill({ status: 204, body: "" });
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json(null);
    return json([]);
  });
}

test("every main route renders without throwing, without a console error, and with content", { timeout: 240_000 }, async (t) => {
  const { server, url } = await startServer();
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await server.close();
  });

  const problems = [];
  const sessions = [
    ["signed out", null],
    ["signed in", MOCK_SESSION],
  ];

  for (const [label, session] of sessions) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // No realtime socket in a smoke test: a stub keeps the app from dialling the fake project.
    await context.addInitScript(() => {
      class StubWebSocket {
        static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
        constructor() { this.readyState = 1; }
        addEventListener() {} removeEventListener() {} send() {} close() {}
      }
      window.WebSocket = StubWebSocket;
    });
    if (session) {
      await context.addInitScript((value) => {
        window.localStorage.setItem("sb-mock-auth-token", JSON.stringify(value));
      }, session);
    }
    await mockBackend(context);
    const page = await context.newPage();

    for (const [name, path] of ROUTES) {
      const errors = [];
      // Development only: StrictMode mounts every effect twice, so the notifications store starts
      // its realtime channel twice. supabase-js caches a channel by topic, so the second start
      // adds a handler to an already-subscribed channel and throws. Production mounts the effect
      // once, so this never reaches a user; the smoke test runs the dev server because the build
      // bakes its Supabase config in, and the test needs to attach a mocked one at runtime.
      const devOnly = /cannot add `postgres_changes` callbacks .* after `subscribe\(\)`/;
      const onPageError = (error) => {
        if (devOnly.test(error.message)) return;
        // React puts the component that threw in the stack; name it so the failure says which
        // component moved a hook, not only which route went blank.
        const components = [...String(error.stack ?? "").matchAll(/at ([A-Z]\w+)/g)].map((m) => m[1]);
        const where = components.length > 0 ? ` (in ${[...new Set(components)].slice(0, 3).join(" > ")})` : "";
        errors.push(`threw: ${error.message.split("\n")[0]}${where}`);
      };
      const onConsole = (message) => {
        if (message.type() !== "error") return;
        if (devOnly.test(message.text())) return;
        errors.push(`console: ${message.text().slice(0, 200)}`);
      };
      page.on("pageerror", onPageError);
      page.on("console", onConsole);

      await page.goto(`${url}${path.slice(1)}`, { waitUntil: "domcontentloaded" });
      try {
        await page.waitForFunction(() => {
          const root = document.getElementById("root");
          return !!root && root.children.length > 0;
        }, undefined, { timeout: 15_000 });
      } catch {
        errors.push("rendered nothing: #root stayed empty");
      }
      // Let the first data effects settle so a hook-count change between renders has a chance to throw.
      await page.waitForTimeout(350);

      const text = (await page.locator("#root").innerText().catch(() => "")).trim();
      if (!text) errors.push("rendered no text");
      if (errors.length > 0) {
        problems.push(`[${label}] ${name} (${path}):\n    ${errors.join("\n    ")}`);
      }
      page.off("pageerror", onPageError);
      page.off("console", onConsole);
    }
    await context.close();
  }

  assert.deepEqual(problems, [], `routes that did not render cleanly:\n${problems.join("\n")}`);
});
