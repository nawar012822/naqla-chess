import { chromium } from 'playwright';
const BASE = 'https://naqla-chess-test.pages.dev';
const OUT = '/downloads';
const GAME = '53e2b2c2-cf48-4c8e-9c0f-3f05e53c6969';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ACC = { A: 'naqla.reva@example.com', B: 'naqla.revb@example.com' };
async function player(tag) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-US' });
  await c.addInitScript(() => { try { localStorage.setItem('naqla-theme','light'); localStorage.setItem('naqla-locale','en'); } catch {} });
  const p = await c.newPage();
  p.on('pageerror', e => console.log(tag, 'PAGEERROR', String(e).slice(0,90)));
  await p.goto(BASE + '/account', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#account-email', { timeout: 25000 });
  await p.fill('#account-email', ACC[tag]);
  await p.fill('#account-password', 'NaqlaTest!2026');
  await p.click('button[type=submit]');
  await p.waitForTimeout(4000);
  await p.goto(BASE + '/play/online/' + GAME, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.move-count', { timeout: 25000 });
  await p.waitForTimeout(2500);
  return { c, p };
}
async function mv(p, from, to) {
  await p.click(`[aria-label^="${from}"]`);
  await p.waitForTimeout(200);
  await p.click(`[aria-label^="${to}"]`);
}
const cnt = async (p) => (await p.textContent('.move-count')).trim();

const A = await player('A'), B = await player('B');
const headA = await A.p.evaluate(() => document.body.innerText.replace(/\s+/g,' ').slice(0, 200));
console.log('A_HEAD', headA);
await A.p.screenshot({ path: OUT + '/pair-board-a-390.png' });
await B.p.screenshot({ path: OUT + '/pair-board-b-390.png' });
console.log('start counts', await cnt(A.p), await cnt(B.p));

await mv(A.p, 'e2', 'e4');
await A.p.waitForTimeout(3000);
console.log('after 1.e4', await cnt(A.p), await cnt(B.p));

await A.c.setOffline(true);
await A.p.waitForTimeout(1500);
const shown = await A.p.locator('.online-offline').isVisible().catch(() => false);
console.log('OFFLINE', shown, shown ? (await A.p.textContent('.online-offline')).replace(/\s+/g,' ').trim().slice(0,70) : '');
await A.p.screenshot({ path: OUT + '/pair-offline-a-390.png' });

await mv(B.p, 'e7', 'e5');
await B.p.waitForTimeout(3000);
console.log('A offline, counts', await cnt(A.p), await cnt(B.p));

await A.c.setOffline(false);
await A.p.waitForTimeout(6000);
const gone = !(await A.p.locator('.online-offline').isVisible().catch(() => false));
console.log('RECONNECTED banner gone', gone, 'counts', await cnt(A.p), await cnt(B.p));
await A.p.screenshot({ path: OUT + '/pair-reconnect-a-390.png' });

await mv(A.p, 'd2', 'd4');
await A.p.waitForTimeout(3500);
console.log('after reconnect move', await cnt(A.p), await cnt(B.p));
const sans = await A.p.evaluate(() => document.body.innerText.match(/\b[1-9]\.\s/g) ? document.querySelector('.move-list')?.innerText.replace(/\s+/g,' ').slice(0,80) : document.querySelector('.move-list')?.innerText.replace(/\s+/g,' ').slice(0,80));
console.log('MOVELIST', JSON.stringify(sans));
await A.p.screenshot({ path: OUT + '/pair-final-a-390.png' });
await b.close();
