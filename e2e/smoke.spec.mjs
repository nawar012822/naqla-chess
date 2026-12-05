import { test, expect } from "@playwright/test";

const PUBLIC_ROUTES = ["/", "/play", "/coach", "/analysis", "/academy", "/puzzles", "/tournaments", "/community", "/friends", "/leaderboard", "/account", "/profile", "/settings", "/privacy", "/terms", "/licenses", "/forgot-password"];

for (const width of [320, 390]) {
  test(`every public page renders with no errors and no sideways scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" || /Content Security Policy|Refused/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 160)}`);
    });
    for (const path of PUBLIC_ROUTES) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.locator("main, #root").first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) problems.push(`${path}: ${overflow}px of sideways scroll`);
    }
    expect(problems).toEqual([]);
  });
}

test("unknown address shows the not-found page, not a blank screen", async ({ page }) => {
  await page.goto("/no-such-page-xyz", { waitUntil: "networkidle" });
  await expect(page.locator("main")).not.toBeEmpty();
});

test("page starts right-to-left in Arabic and the language switch flips it", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.locator("button.language-button").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("the Stockfish engine starts under the page's security policy", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const reply = await page.evaluate(
    () => new Promise((resolve) => {
      const worker = new Worker("/engine/stockfish.js");
      const timer = setTimeout(() => resolve("timeout"), 20000);
      worker.onmessage = (e) => { if (String(e.data).includes("uciok")) { clearTimeout(timer); resolve("uciok"); } };
      worker.postMessage("uci");
    }),
  );
  expect(reply).toBe("uciok");
});

test("a legal move can be played on the board", async ({ page }) => {
  await page.goto("/play", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^e2 white pawn|^e2 white p/ }).first().click();
  await page.getByRole("button", { name: /^e4$/ }).first().click();
  await expect(page.getByRole("button", { name: /^e4 white p/ }).first()).toBeVisible();
});

test("signed out, the account page offers sign-in and never shows private data", async ({ page }) => {
  await page.goto("/account", { waitUntil: "networkidle" });
  await expect(page.locator('input[type="password"]').first()).toBeVisible();
  await page.goto("/messages", { waitUntil: "networkidle" });
  await expect(page.locator("textarea")).toHaveCount(0);
});

test("pages are served with the security headers", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["strict-transport-security"]).toBeTruthy();
  expect(h["x-content-type-options"]).toBe("nosniff");
});
