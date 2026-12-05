import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://naqla-chess-test.pages.dev";
const { G4, G5 } = JSON.parse(fs.readFileSync("/tmp/ids2.json", "utf8"));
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
const text = async (p) => (await p.locator(".online-game-page").innerText()).replace(/\n+/g, " | ");

{
  const w = await open("rgn-a@naqla.test", "Rgn!seed-a-2026", G4, "g4-white");
  const b = await open("rgn-b@naqla.test", "Rgn!seed-b-2026", G4, "g4-black");
  await w.page.getByRole("button", { name: "Offer draw" }).click();
  await w.page.waitForTimeout(3000);
  const pending = await w.page.getByText("Draw offer sent. Waiting for the answer.").isVisible().catch(() => false);
  await b.page.getByRole("button", { name: "Decline", exact: true }).click();
  await w.page.waitForTimeout(4000);
  const declinedLine = await w.page.getByText("Your draw offer was declined.").isVisible().catch(() => false);
  log.push({ case: "decline-notice", pending, declinedLine, white: await text(w.page) });
  await w.page.screenshot({ path: "/downloads/rgn-g4-declined-notice-white.png", fullPage: true });
  await w.ctx.close(); await b.ctx.close();
}
{
  const w = await open("rgn-a@naqla.test", "Rgn!seed-a-2026", G5, "g5-white");
  const b = await open("rgn-b@naqla.test", "Rgn!seed-b-2026", G5, "g5-black");
  await w.page.getByRole("button", { name: "Resign", exact: true }).click();
  await w.page.waitForTimeout(300);
  await w.page.getByRole("button", { name: "Yes, resign" }).click();
  await w.page.waitForTimeout(4000);
  await b.page.waitForTimeout(2500);
  log.push({ case: "resign-recheck", white: await text(w.page), black: await text(b.page) });
  await w.page.screenshot({ path: "/downloads/rgn-g5-resign-white.png", fullPage: true });
  await b.page.screenshot({ path: "/downloads/rgn-g5-resign-black.png", fullPage: true });
  await w.ctx.close(); await b.ctx.close();
}
console.log(JSON.stringify(log, null, 1));
await browser.close();
