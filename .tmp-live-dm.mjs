import { chromium } from "playwright-core";

const BASE = "https://naqla-chess-test.pages.dev";
const OUT = "/downloads";
const PW = "NaqlaTest!2026";
const A = { mail: "naqla.dm.a@example.com", id: "0ce7cfdb-f2cb-43ae-8cdf-8f19280b6d22" };
const B = { mail: "naqla.dm.b@example.com", id: "876e6a00-301d-43e6-ad59-ab3fface5f07" };

const problems = [];
let fails = 0;
function check(label, ok, detail = "") {
  if (!ok) fails += 1;
  console.log((ok ? "PASS " : "FAIL ") + label + (detail ? " | " + detail : ""));
}
function watch(page, tag) {
  page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${e.message}`));
  page.on("dialog", (d) => void d.accept());
}
async function signIn(page, mail, tag) {
  await page.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#account-email", { timeout: 30000 });
  await page.fill("#account-email", mail);
  await page.fill("#account-password", PW);
  await page.click("form.account-form button[type=submit]");
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.includes("-auth-token")), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  check(`${tag}: signed in`, await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes("-auth-token"))));
}
async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log("shot " + name);
}
async function overflow(page, tag) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  check(`${tag}: no horizontal overflow`, r.sw <= r.iw + 1, `${r.sw} vs ${r.iw}`);
}

const browser = await chromium.launch();
const mk = async (w, h, tag) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ar-EG" });
  const page = await ctx.newPage();
  watch(page, tag);
  return page;
};

const live = await mk(390, 844, "LIVE-A");
await signIn(live, A.mail, "live A");
await live.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await live.waitForSelector(".dm-composer textarea", { timeout: 30000 });
const body = "رسالة من الموقع الحقيقي";
await live.fill(".dm-composer textarea", body);
await live.click(".dm-composer button[type=submit]");
await live.waitForFunction((t) => document.body.innerText.includes(t), body, { timeout: 20000 });
check("live 390: A sends on the live site", (await live.textContent(".dm-messages")).includes(body));
await overflow(live, "live 390");
await shot(live, "live-dm-390-sent");

const live320 = await mk(320, 720, "LIVE-A320");
await signIn(live320, A.mail, "live A320");
await live320.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await live320.waitForSelector(".dm-bubble", { timeout: 30000 });
await live320.waitForTimeout(800);
await overflow(live320, "live 320");
await shot(live320, "live-dm-320-thread");

const liveB = await mk(390, 844, "LIVE-B");
await signIn(liveB, B.mail, "live B");
await liveB.goto(`${BASE}/friends`, { waitUntil: "domcontentloaded" });
await liveB.waitForTimeout(1800);
const bell = await liveB.getAttribute(".bell-button", "aria-label");
check("live: B bell counts the message", /[0-9٠-٩]/.test(bell ?? ""), `label=${bell}`);
await liveB.goto(`${BASE}/messages`, { waitUntil: "domcontentloaded" });
await liveB.waitForSelector(".dm-thread", { timeout: 30000 });
await liveB.waitForTimeout(700);
check("live: B sees the thread with unread", (await liveB.$(".dm-unread")) !== null);
await shot(liveB, "live-dm-390-list");
await liveB.click(".dm-thread");
await liveB.waitForSelector(".dm-bubble", { timeout: 20000 });
check("live: B reads A's message", (await liveB.textContent(".dm-messages")).includes(body));
const reply = "وصلت على الموقع";
await liveB.fill(".dm-composer textarea", reply);
await liveB.click(".dm-composer button[type=submit]");
await liveB.waitForFunction((t) => document.body.innerText.includes(t), reply, { timeout: 20000 });
check("live: B replies", (await liveB.textContent(".dm-messages")).includes(reply));
await shot(liveB, "live-dm-390-conversation");

// non-friend negative on the live site
const liveC = await mk(390, 844, "LIVE-C");
await signIn(liveC, "naqla.dm.c@example.com", "live C");
await liveC.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await liveC.waitForTimeout(2500);
check("live: non-friend sees the refusal", (await liveC.textContent("body")).includes("مش مسموح تكلمه"));
check("live: non-friend has no composer", (await liveC.$(".dm-composer textarea")) === null);
await shot(liveC, "live-dm-390-nonfriend");

console.log(problems.length ? "PROBLEMS:\n" + problems.join("\n") : "no page errors");
console.log(`FAILS: ${fails}`);
await browser.close();
