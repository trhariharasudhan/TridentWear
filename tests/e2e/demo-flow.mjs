// Static (GitHub Pages) demo journey: shop -> product -> bag -> checkout -> order -> admin, desktop + mobile.
// Usage: node tests/e2e/demo-flow.mjs http://127.0.0.1:8030/TridentWear/
import { chromium } from 'playwright';
const base = process.argv[2];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errs = []; const steps = [];
const ok = (s) => { steps.push('✔ ' + s); };
for (const [dev, vp, mob] of [['desktop', { width: 1366, height: 860 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const p = await (await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob })).newPage();
  p.on('pageerror', (e) => errs.push(dev + ' ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/TUNNEL/.test(m.text()) && errs.push(dev + ' ' + m.text()));
  await p.goto(base + 'shop.html', { waitUntil: 'networkidle' });
  const n = await p.locator('.card').count(); ok(`${dev}: shop shows ${n} products`);
  await p.locator('.card a.card__media').first().click(); await p.waitForURL(/product/); await p.waitForTimeout(800);
  await p.locator('[data-size]:not([disabled])').first().click(); await p.locator('[data-add]').click(); await p.waitForTimeout(600); ok(`${dev}: added to bag`);
  await p.goto(base + 'cart.html', { waitUntil: 'networkidle' }); ok(`${dev}: cart lines ${await p.locator('.line').count()}`);
  await p.goto(base + 'checkout.html', { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  const f = { name: 'Test Customer', email: 'test@example.in', phone: '9876543210', address: '12 Test Street', city: 'Bengaluru', state: 'Karnataka', pincode: '560076' };
  for (const [k, v] of Object.entries(f)) { const el = p.locator(`[name="${k}"]`).first(); if (await el.count()) { if ((await el.evaluate((e) => e.tagName)) === 'SELECT') await el.selectOption({ label: v }).catch(() => el.selectOption({ index: 1 })); else await el.fill(v); } }
  await p.locator('[name="method"][value="cod"]').check({ force: true }).catch(() => {});
  await p.locator('[data-place]').click(); await p.waitForURL(/order\.html/, { timeout: 15000 }); await p.waitForTimeout(1200);
  ok(`${dev}: order placed → ${p.url().split('/').pop()}`);
  const txt = await p.locator('main').innerText(); ok(`${dev}: order page shows "${txt.split('\n').filter(Boolean).slice(0, 2).join(' | ').slice(0, 80)}"`);
  // admin demo
  await p.goto(base + 'account.html?next=admin.html', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').first().fill('admin@tridentwear.in'); await p.locator('input[type=password]').first().fill('Admin@123');
  await p.locator('form button.btn').first().click(); await p.waitForURL(/admin/, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
  ok(`${dev}: admin → ${p.url().split('/').pop()} "${(await p.locator('h1,h2').first().innerText().catch(() => '')).slice(0, 40)}"`);
}
console.log(steps.join('\n'));
await b.close();
if (errs.length) { console.error('JS errors:', errs); process.exit(1); }
