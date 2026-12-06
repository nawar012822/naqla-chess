import { chromium } from 'playwright';
const BASE = 'https://naqla-chess-test.pages.dev';
const OUT = '/downloads';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ACCOUNTS = { A: ['naqla.reva@example.com', 'NaqlaTest!2026'], B: ['naqla.revb@example.com', 'NaqlaTest!2026'] };

async function player(tag) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-US' });
  await c.addInitScript(() => { try { localStorage.setItem('naqla-theme','light'); localStorage.setItem('naqla-locale','en'); } catch {} });
  const p = await c.newPage();
  p.on('pageerror', e => console.log(tag, 'PAGEERROR', String(e).slice(0,100)));
  await p.goto(BASE + '/account', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#account-email', { timeout: 25000 });
  await p.fill('#account-email', ACCOUNTS[tag][0]);
  await p.fill('#account-password', ACCOUNTS[tag][1]);
  await p.click('button[type=submit]');
  await p.waitForTimeout(4000);
  return { c, p };
}
async function move(p, from, to) {
  await p.click(`[aria-label^="${from} "]`);
  await p.waitForTimeout(150);
  await p.click(`[aria-label^="${to} "]`);
}
async function count(p) { return (await p.textContent('.move-count')).trim(); }

const A = await player('A');
const B = await player('B');
for (const [tag, x] of Object.entries({ A, B })) {
  await x.p.goto(BASE + '/play/online', { waitUntil: 'domcontentloaded' });
  await x.p.waitForSelector('.online-find', { timeout: 25000 });
  const casual = x.p.locator('.online-mode', { hasText: 'Casual' }).first();
  await casual.click();
  await x.p.waitForTimeout(300);
  await x.p.click('.online-find');
  console.log(tag, 'searching');
}
const idA = await (async () => { await A.p.waitForURL(/\/play\/online\/[0-9a-f-]{36}/, { timeout: 70000 }); return A.p.url().split('/').pop(); })();
const idB = await (async () => { await B.p.waitForURL(/\/play\/online\/[0-9a-f-]{36}/, { timeout: 70000 }); return B.p.url().split('/').pop(); })();
console.log('MATCHED', idA, idB, idA === idB);
await A.p.waitForTimeout(2500);
await A.p.screenshot({ path: OUT + '/pair-matched-a-390.png' });
await B.p.screenshot({ path: OUT + '/pair-matched-b-390.png' });

// white moves first: find which side A is
const aIsWhite = await A.p.evaluate(() => !document.body.innerText.includes('You are playing black') && (document.querySelector('.online-status')?.textContent || '').toLowerCase().includes('your move'));
const W = aIsWhite ? A : B, Bl = aIsWhite ? B : A;
console.log('A is white:', aIsWhite);
await move(W.p, 'e2', 'e4');
await W.p.waitForTimeout(2500);
console.log('after 1.e4 counts', await count(A.p), await count(B.p));

// drop A's connection
await A.c.setOffline(true);
await A.p.waitForTimeout(1500);
const offlineShown = await A.p.locator('.online-offline').isVisible().catch(() => false);
const offlineText = offlineShown ? (await A.p.textContent('.online-offline')).replace(/\s+/g,' ').trim() : '';
console.log('OFFLINE_BANNER', offlineShown, offlineText.slice(0, 60));
await A.p.screenshot({ path: OUT + '/pair-offline-a-390.png' });

// opponent keeps playing while A is away
await move(Bl.p, 'e7', 'e5');
await Bl.p.waitForTimeout(2500);
console.log('counts while A offline', await count(A.p), await count(B.p));

// reconnect
await A.c.setOffline(false);
await A.p.waitForTimeout(5000);
const bannerGone = !(await A.p.locator('.online-offline').isVisible().catch(() => false));
console.log('BANNER_GONE', bannerGone, 'counts after reconnect', await count(A.p), await count(B.p));
await A.p.screenshot({ path: OUT + '/pair-reconnect-a-390.png' });

// play on after reconnect
await move(W.p, 'd2', 'd4');
await W.p.waitForTimeout(3000);
console.log('final counts', await count(A.p), await count(B.p));
const sans = await A.p.evaluate(() => Array.from(document.querySelectorAll('.move-list span, .move-list li')).map(e => e.textContent.trim()).filter(Boolean).slice(0, 8));
console.log('SAN', JSON.stringify(sans));
await A.p.screenshot({ path: OUT + '/pair-final-a-390.png' });
console.log('GAME_ID', idA);
await b.close();
