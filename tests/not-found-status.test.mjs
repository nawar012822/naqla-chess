import test from "node:test";
import assert from "node:assert/strict";
import { matchRoute } from "../src/lib/routes.ts";
import { onRequest } from "../functions/_middleware.ts";

const html = () => new Response("<html><body>not found</body></html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
const call = (path, response = html(), method = "GET") => onRequest({ request: new Request("https://naqla-chess-test.pages.dev" + path, { method }), next: async () => response });

test("addresses the app does not know are not routes", () => {
  for (const path of ["/no-such-page", "/about-us", "/u/ahmad", "/play/online/not-a-game/extra"]) {
    assert.equal(matchRoute(path).route.id, "notFound", path + " must not match a route");
  }
});

test("deep links the app does serve are still routes", () => {
  assert.equal(matchRoute("/play/online/53e2b2c2-cf48-4c8e-9c0f-3f05e53c6969").route.id, "onlineGame");
  assert.equal(matchRoute("/play/online/invite/ABCD1234").route.id, "onlineInvite");
  assert.equal(matchRoute("/players/f7ba3f08-a8f8-47d3-aa26-7ba444c67c2a").route.id, "playerById");
  assert.equal(matchRoute("/puzzles").route.id, "puzzles");
});

test("an unmatched page answers 404 while a known page answers 200", async () => {
  const missing = await call("/no-such-page");
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /not found/, "the shell must still be served");
  const known = await call("/puzzles");
  assert.equal(known.status, 200);
});

test("a HEAD request gets the 404 status and no body", async () => {
  const head = await call("/no-such-page", html(), "HEAD");
  assert.equal(head.status, 404);
  assert.equal(await head.text(), "");
});

test("assets and API responses keep their own status", async () => {
  const asset = new Response("body{}", { status: 200, headers: { "content-type": "application/javascript" } });
  assert.equal((await call("/assets/index-abc.js", asset)).status, 200);
  const api = new Response("{}", { status: 400, headers: { "content-type": "application/json" } });
  assert.equal((await call("/api/move", api)).status, 400);
});
