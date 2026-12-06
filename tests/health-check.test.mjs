import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";

// The health check is what tells a person the site is down. A monitor nobody tested is a monitor
// nobody can trust, so this proves both directions: a healthy copy passes, a broken copy fails
// with a message that names what broke.

function serve(handler) {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

function run(base) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["scripts/health-check.mjs", "--base", base], { cwd: new URL("..", import.meta.url).pathname });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (code) => resolve({ code, out }));
  });
}

const healthy = (req, res) => {
  if (req.url?.startsWith("/assets/")) {
    res.writeHead(200, { "content-type": "application/javascript" });
    res.end("console.log(1)");
    return;
  }
  res.writeHead(200, { "content-type": "text/html", "content-security-policy": "default-src 'self'" });
  res.end('<!doctype html><div id="root"></div><script src="/assets/index-x.js"></script>');
};

const broken = (req, res) => {
  if (req.url?.startsWith("/assets/")) {
    res.writeHead(404); res.end("not found"); return;
  }
  if (req.url === "/") {
    res.writeHead(200, { "content-type": "text/html" });
    res.end('<!doctype html><div id="root"></div><script src="/assets/index-x.js"></script>');
    return;
  }
  res.writeHead(500); res.end("boom");
};

test("a healthy copy passes every check", async (t) => {
  const { server, port } = await serve(healthy);
  t.after(() => server.close());
  const { code, out } = await run(`http://127.0.0.1:${port}`);
  assert.equal(code, 0, out);
  assert.match(out, /is up\./);
});

test("a broken copy fails, and says what broke", async (t) => {
  const { server, port } = await serve(broken);
  t.after(() => server.close());
  const { code, out } = await run(`http://127.0.0.1:${port}`);
  assert.equal(code, 1, "the health check must exit non-zero when the site is broken");
  assert.match(out, /FAIL a deep route answers: status 500/);
  assert.match(out, /FAIL the built assets load: \/assets\/index-x\.js -> 404/);
  assert.match(out, /FAIL the security policy is served/);
  assert.match(out, /3 check\(s\) failed/);
});

test("an unreachable host fails instead of pretending", async () => {
  const { code, out } = await run("http://127.0.0.1:9");
  assert.equal(code, 1, out);
  assert.match(out, /FAIL site loads/);
});
