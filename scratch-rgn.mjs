import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://naqla-chess-test.pages.dev";
const { A, B, G1, G2, G3 } = JSON.parse(fs.readFileSync("/tmp/ids2.json", "utf8"));
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const log = [];

async function open(email, pass, gameId, tag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") log.push(tag + " console: " + m.text()); });
  page.on("pageerror", (e) => log.push(tag + " pageerror: " + e.message));
  await page.addInitScript(() => { localStorage.setItem("naqla-locale", "en"); localStorage.setItem("naqla-theme", "light"); });
  await page.goto(BASE + "/account", { waitUntil: "networkidle" });
  await page.fill("input[type=email]", email);
  await page.fill("input[type=password]", pass);
  await page.click("form button[type=submit]");
  await page.waitForTimeout(3500);
  await page.goto(BASE + "/play/online/" + gameId, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  return { ctx, page };
}

const text = async (page) => (await page.locator(".online-game-page").innerText()).replace(/\n+/g, " | ");

// ---- game 1: white resigns
{
  const white = await open("rgn-a@naqla.test", "Rgn!seed-a-2026", G1, "g1-white");
  const black = await open("rgn-b@naqla.test", "Rgn!seed-b-2026", G1, "g1-black");
  await white.page.getByRole("button", { name: "Resign", exact: true }).click();
  await white.page.waitForTimeout(400);
  const confirmShown = await white.page.getByText("Resign this game? It counts as a loss.").isVisible().catch(() => false);
  await white.page.screenshot({ path: "/downloads/rgn-g1-confirm-white.png" });
  await white.page.getByRole("button", { name: "Yes, resign" }).click();
  await white.page.waitForTimeout(4000);
  log.push({ case: "resign", confirmShown, white: await text(white.page), black: await text(black.page) });
  await white.page.screenshot({ path: "/downloads/rgn-g1-resigned-white.png", fullPage: true });
  await black.page.waitForTimeout(2500);
  await black.page.screenshot({ path: "/downloads/rgn-g1-resigned-black.png", fullPage: true });
  await white.ctx.close(); await black.ctx.close();
}

// ---- game 2: draw offered by white, accepted by black
{
  const white = await open("rgn-a@naqla.test", "Rgn!seed-a-2026", G2, "g2-white");
  const black = await open("rgn-b@naqla.test", "Rgn!seed-b-2026", G2, "g2-black");
  await white.page.getByRole("button", { name: "Offer draw" }).click();
  await white.page.waitForTimeout(3500);
  const whiteAfterOffer = await text(white.page);
  const banner = await black.page.locator(".online-draw-offer").innerText().catch(() => "(no banner)");
  await black.page.screenshot({ path: "/downloads/rgn-g2-offer-black.png", fullPage: true });
  await black.page.getByRole("button", { name: "Accept", exact: true }).click();
  await black.page.waitForTimeout(4000);
  await white.page.waitForTimeout(2000);
  log.push({ case: "draw-accepted", whiteAfterOffer, banner, white: await text(white.page), black: await text(black.page) });
  await white.page.screenshot({ path: "/downloads/rgn-g2-accepted-white.png", fullPage: true });
  await black.page.screenshot({ path: "/downloads/rgn-g2-accepted-black.png", fullPage: true });
  await white.ctx.close(); await black.ctx.close();
}

// ---- game 3: draw offered by white, declined by black
{
  const white = await open("rgn-a@naqla.test", "Rgn!seed-a-2026", G3, "g3-white");
  const black = await open("rgn-b@naqla.test", "Rgn!seed-b-2026", G3, "g3-black");
  await white.page.getByRole("button", { name: "Offer draw" }).click();
  await white.page.waitForTimeout(3000);
  await black.page.getByRole("button", { name: "Decline", exact: true }).click();
  await black.page.waitForTimeout(3000);
  await white.page.waitForTimeout(3000);
  log.push({ case: "draw-declined", white: await text(white.page), black: await text(black.page) });
  await white.page.screenshot({ path: "/downloads/rgn-g3-declined-white.png", fullPage: true });
  await black.page.screenshot({ path: "/downloads/rgn-g3-declined-black.png", fullPage: true });
  await white.ctx.close(); await black.ctx.close();
}

console.log(JSON.stringify(log, null, 1));
await browser.close();
