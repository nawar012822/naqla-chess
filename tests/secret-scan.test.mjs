import test from "node:test";
import assert from "node:assert/strict";
import { scanText, mask, PATTERNS } from "../scripts/secret-scan.mjs";

// Known positives: one fake key per pattern. These are fabricated, not real
// credentials; they exist so a broken regex fails here instead of showing up as
// a clean scan.
const FAKES = {
  "supabase-secret-key": "sb_secret_" + "a1B2c3D4e5F6g7H8i9J0k1L2",
  "supabase-access-token": "sbp_" + "0123456789abcdef0123456789abcdef01234567",
  "github-token": "ghp_" + "a".repeat(36),
  "github-pat": "github_pat_" + "A".repeat(22) + "_" + "b".repeat(20),
  "aws-access-key": "AKIA" + "ABCDEFGHIJKLMNOP",
  "google-api-key": "AIza" + "a".repeat(35),
  "groq-key": "gsk_" + "Z".repeat(44),
  "openrouter-key": "sk-or-v1-" + "f".repeat(40),
  "openai-key": "sk-" + "q".repeat(40),
  "vercel-token": "vcp_" + "V".repeat(24),
  "cloudflare-token": "cfut_" + "C".repeat(36),
  "slack-token": "xoxb-1234567890-abcdefghij",
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
  "private-key-block": "-----BEGIN RSA PRIVATE KEY-----",
};

test("every pattern has a known positive that it catches", () => {
  for (const { name } of PATTERNS) {
    const fake = FAKES[name];
    assert.ok(fake, `no fixture for pattern ${name}`);
    const hits = scanText(`some line\nconst x = "${fake}";\n`, "fixture.txt");
    assert.ok(hits.some((h) => h.pattern === name), `pattern ${name} did not match its fixture`);
  }
});

test("the fixture file as a whole is caught for each pattern", () => {
  const text = Object.values(FAKES).join("\n");
  const found = new Set(scanText(text, "fixture.txt").map((h) => h.pattern));
  for (const { name } of PATTERNS) assert.ok(found.has(name), `missed ${name} in the combined fixture`);
});

test("a clean file produces no findings", () => {
  const text = [
    "const SUPABASE_URL = 'https://example.supabase.co';",
    "const anonKey = 'sb_publishable_Qz8zva0geDbdn5OneHzVCQ__j2LmLtj';",
    "// an anon key is public by design",
    "function mask(text) { return text.slice(0, 6); }",
  ].join("\n");
  assert.deepEqual(scanText(text, "clean.ts"), []);
});

test("reported samples are masked, never the full secret", () => {
  const fake = FAKES["aws-access-key"];
  const hits = scanText(`key=${fake}`, "fixture.txt");
  assert.equal(hits.length, 1);
  assert.ok(!hits[0].sample.includes(fake), "the sample must not contain the whole key");
  assert.equal(mask(fake).slice(0, 6), "AKIAAB");
});
