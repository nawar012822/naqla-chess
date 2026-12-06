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

function run(base, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["scripts/health-check.mjs", "--base", base], {
      cwd: new URL("..", import.meta.url).pathname,
      env: { ...process.env, ...env },
    });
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

// The database check asks the one question a signed-out visitor's first page asks, against a view
// anon is actually granted. It used to probe `puzzles`, which anon cannot read by design, so it
// reported the database as broken on a healthy project. These two tests pin both directions so the
// probe cannot quietly go back to a table nobody may read.

const fakeSupabase = (status, body) => (req, res) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body);
};

test("the database check passes when the signed-out view answers", async (t) => {
  const site = await serve(healthy);
  const db = await serve(fakeSupabase(200, "[]"));
  t.after(() => { site.server.close(); db.server.close(); });
  const { code, out } = await run(`http://127.0.0.1:${site.port}`, {
    SUPABASE_URL: `http://127.0.0.1:${db.port}`,
    SUPABASE_ANON_KEY: "test-key",
  });
  assert.equal(code, 0, out);
  assert.match(out, /ok   the database answers: leaderboard view answered with a row set/);
});

test("the database check fails when the database refuses the query", async (t) => {
  const site = await serve(healthy);
  const db = await serve(fakeSupabase(401, '{"message":"permission denied"}'));
  t.after(() => { site.server.close(); db.server.close(); });
  const { code, out } = await run(`http://127.0.0.1:${site.port}`, {
    SUPABASE_URL: `http://127.0.0.1:${db.port}`,
    SUPABASE_ANON_KEY: "test-key",
  });
  assert.equal(code, 1, out);
  assert.match(out, /FAIL the database answers: status 401/);
});
