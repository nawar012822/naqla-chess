import { chromium } from "playwright-core";
import { execSync } from "node:child_process";

const BASE = "http://localhost:4173";
const OUT = "/downloads";
const PW = "NaqlaTest!2026";
const A = { mail: "naqla.dm.a@example.com", id: "0ce7cfdb-f2cb-43ae-8cdf-8f19280b6d22" };
const B = { mail: "naqla.dm.b@example.com", id: "876e6a00-301d-43e6-ad59-ab3fface5f07" };
const C = { mail: "naqla.dm.c@example.com", id: "57ba9043-9926-4100-acdf-bf65e13fdae0" };

const problems = [];
let fails = 0;
function check(label, ok, detail = "") {
  if (!ok) fails += 1;
  console.log((ok ? "PASS " : "FAIL ") + label + (detail ? " | " + detail : ""));
}
function watch(page, tag) {
  page.on("console", (m) => { if (m.type() === "error") problems.push(`${tag} console: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${e.message}`));
  page.on("dialog", (d) => void d.accept());
}
async function signIn(page, mail, tag) {
  await page.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#account-email", { timeout: 20000 });
  await page.fill("#account-email", mail);
  await page.fill("#account-password", PW);
  await page.click("form.account-form button[type=submit]");
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.includes("-auth-token")), null, { timeout: 25000 });
  await page.waitForTimeout(1200);
  check(`${tag}: signed in`, await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes("-auth-token"))));
}
async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log("shot " + name);
}
async function noOverflow(page, tag) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  check(`${tag}: no horizontal overflow`, r.sw <= r.iw + 1, `scrollWidth ${r.sw} vs ${r.iw}`);
}

const browser = await chromium.launch();
const mk = async (w, h, tag) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ar-EG" });
  const page = await ctx.newPage();
  watch(page, tag);
  return { ctx, page };
};

const a = await mk(390, 844, "A390");
const b = await mk(390, 844, "B390");
const c = await mk(390, 844, "C390");

// A opens a thread with B (friends) and sends
await signIn(a.page, A.mail, "A");
await a.page.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await a.page.waitForSelector(".dm-conversation textarea", { timeout: 20000 });
await a.page.waitForTimeout(800);
await noOverflow(a.page, "A390 thread");
await shot(a.page, "dm-1-390-thread");
const first = "إزيك يا بي، الرسايل شغالة؟";
await a.page.fill(".dm-composer textarea", first);
await a.page.click(".dm-composer button[type=submit]");
await a.page.waitForFunction((t) => document.body.innerText.includes(t), first, { timeout: 15000 });
check("A: message appears in own thread", (await a.page.textContent(".dm-messages")).includes(first));
await a.page.waitForTimeout(600);
await shot(a.page, "dm-2-390-sent");

// B sees unread + bell badge, opens, reads, replies
await signIn(b.page, B.mail, "B");
await b.page.goto(`${BASE}/friends`, { waitUntil: "domcontentloaded" });
await b.page.waitForTimeout(1500);
const bell = await b.page.getAttribute(".bell-button", "aria-label");
check("B: bell badge counts the new message", /[0-9٠-٩]/.test(bell ?? ""), `label=${bell}`);
await b.page.goto(`${BASE}/messages`, { waitUntil: "domcontentloaded" });
await b.page.waitForSelector(".dm-thread", { timeout: 20000 });
await b.page.waitForTimeout(600);
const unread = await b.page.textContent(".dm-unread").catch(() => null);
check("B: thread list shows unread count", unread !== null, `badge=${unread}`);
await shot(b.page, "dm-3-390-list");
await b.page.click(".dm-thread");
await b.page.waitForSelector(".dm-bubble", { timeout: 15000 });
await b.page.waitForTimeout(700);
check("B: reads A's message", (await b.page.textContent(".dm-messages")).includes(first));
await shot(b.page, "dm-4-390-conversation");
const reply = "وصلت، تمام";
await b.page.fill(".dm-composer textarea", reply);
await b.page.click(".dm-composer button[type=submit]");
await b.page.waitForFunction((t) => document.body.innerText.includes(t), reply, { timeout: 15000 });
check("B: reply sent", (await b.page.textContent(".dm-messages")).includes(reply));
await b.page.reload({ waitUntil: "domcontentloaded" });
await b.page.waitForSelector(".dm-thread", { timeout: 20000 });
await b.page.waitForTimeout(800);
check("B: unread cleared after reading", (await b.page.$(".dm-unread")) === null);

// A at 320 sees the reply
const a320 = await mk(320, 720, "A320");
await signIn(a320.page, A.mail, "A320");
await a320.page.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await a320.page.waitForSelector(".dm-bubble", { timeout: 20000 });
await a320.page.waitForTimeout(700);
check("A320: sees B's reply", (await a320.page.textContent(".dm-messages")).includes(reply));
await noOverflow(a320.page, "A320 thread");
await shot(a320.page, "dm-5-320-thread");

// C is not a friend: no conversation, no composer
await signIn(c.page, C.mail, "C");
await c.page.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await c.page.waitForTimeout(2200);
const cText = await c.page.textContent("body");
check("C: non-friend sees the not-allowed notice", cText.includes("مش مسموح تكلمه"));
check("C: no composer for a non-friend", (await c.page.$(".dm-composer textarea")) === null);
await noOverflow(c.page, "C390 non-friend");
await shot(c.page, "dm-6-390-nonfriend");

// B blocks A: A can no longer open the thread
execSync(`bash /home/sandbox/sq.sh "insert into public.user_blocks(blocker_id, blocked_id) values ('${B.id}','${A.id}') on conflict do nothing;"`, { stdio: "pipe" });
await a.page.goto(`${BASE}/messages?with=${B.id}`, { waitUntil: "domcontentloaded" });
await a.page.waitForTimeout(2500);
const aBlocked = await a.page.textContent("body");
check("A: blocked user sees the not-allowed notice", aBlocked.includes("مش مسموح تكلمه"));
check("A: no composer while blocked", (await a.page.$(".dm-composer textarea")) === null);
await shot(a.page, "dm-7-390-blocked");

console.log(problems.length ? "CONSOLE PROBLEMS:\n" + problems.join("\n") : "no console errors");
console.log(`FAILS: ${fails}`);
await browser.close();
