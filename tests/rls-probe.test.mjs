import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { probe } from "../scripts/rls-live.mjs";

function server(handler) {
  return new Promise((resolve) => {
    const s = http.createServer(handler).listen(0, () => resolve({ s, url: `http://127.0.0.1:${s.address().port}` }));
  });
}

test("probe passes against a backend that refuses everything", async () => {
  const { s, url } = await server((req, res) => { res.writeHead(401, { "Content-Type": "application/json" }); res.end('{"code":"42501"}'); });
  const out = await probe({ url, anonKey: "x" });
  s.close();
  assert.deepEqual(out.problems, []);
});

test("probe catches a leaking read, an accepted write and a staff function that returns data", async () => {
  const { s, url } = await server((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(req.url.includes("/rpc/") ? '[{"secret":1}]' : req.method === "GET" ? '[{"id":1}]' : "");
  });
  const out = await probe({ url, anonKey: "x" });
  s.close();
  assert.ok(out.problems.some((p) => p.includes("signed-out read returned a row")));
  assert.ok(out.problems.some((p) => p.includes("insert was accepted")));
  assert.ok(out.problems.some((p) => p.includes("returned data")));
});
