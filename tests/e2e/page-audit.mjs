// Red-flag audit: every page, desktop + mobile. Usage: node tests/e2e/page-audit.mjs <base-url> [tag]
import { chromium } from 'playwright';
const [base, tag] = process.argv.slice(2);
const pages = ['index.html', 'shop.html', 'product.html?id=1', 'cart.html', 'checkout.html', 'order.html?id=TRD-X', 'account.html', 'wishlist.html', 'tryon.html', 'about.html', 'contact.html', 'faq.html', 'policies.html', '404.html', 'offline.html', 'admin.html'];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const out = [];
for (const [dev, vp, mob] of [['desk', { width: 1440, height: 900 }, false], ['mob', { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
  for (const pg of pages) {
    const p = await ctx.newPage(); const f = { page: pg, dev, errors: [], bad: [] };
    p.on('pageerror', (e) => f.errors.push('pageerror: ' + e.message.slice(0, 160)));
    p.on('console', (m) => m.type() === 'error' && f.errors.push('console: ' + m.text().slice(0, 160)));
    p.on('response', (r) => r.status() >= 400 && f.bad.push(r.status() + ' ' + r.url().replace(base, '')));
    // ERR_ABORTED = request cancelled by a navigation (e.g. empty-bag checkout redirecting), not a failure
    p.on('requestfailed', (r) => !/jsdelivr|razorpay|googleapis/.test(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText || '') && f.bad.push('FAILED ' + r.url().replace(base, '') + ' ' + (r.failure()?.errorText || '')));
    try { await p.goto(base + pg, { waitUntil: 'networkidle', timeout: 20000 }); } catch (e) { f.errors.push('goto: ' + e.message.slice(0, 80)); }
    await p.waitForTimeout(1200);
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
    await p.waitForTimeout(600);
    Object.assign(f, await p.evaluate((mob) => {
      const txt = document.body.innerText;
      const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
      const overflow = [...document.querySelectorAll('body *')].filter((e) => vis(e) && e.getBoundingClientRect().right > innerWidth + 2 && getComputedStyle(e).position !== 'fixed' && !e.closest('[data-track],.studio,.rail,.hscroll,[data-scroll-x]')).slice(0, 4).map((e) => e.tagName + '.' + (e.className?.baseVal ?? e.className).toString().slice(0, 40));
      const brokenImg = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')).slice(0, 5);
      const noAlt = [...document.images].filter((i) => !i.hasAttribute('alt')).length;
      const unnamed = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea')].filter((e) => vis(e) && !(e.getAttribute('aria-label') || e.innerText.trim() || e.title || e.labels?.length || e.getAttribute('placeholder') || e.querySelector('img[alt]:not([alt=""])'))).slice(0, 5).map((e) => e.outerHTML.slice(0, 90));
      const small = mob ? [...document.querySelectorAll('button, a[href], input, select')].filter((e) => { if (!vis(e) || e.closest('p,li:not([class])') && e.tagName === 'A') return false; const r = e.getBoundingClientRect(); return (r.width < 36 || r.height < 36) && r.width > 0; }).slice(0, 6).map((e) => e.tagName + ' "' + (e.getAttribute('aria-label') || e.innerText).trim().slice(0, 24) + '" ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)) : [];
      const dead = [...document.querySelectorAll('a[href]')].filter((a) => /^(#|javascript:)$/.test(a.getAttribute('href').trim()) || a.getAttribute('href') === '#').map((a) => a.innerText.trim().slice(0, 30)).slice(0, 6);
      const flags = (txt.match(/lorem|ipsum|TODO|placeholder|dummy|example\.com|coming soon|undefined|NaN|\[object|null\b/gi) || []).slice(0, 6);
      return { title: document.title, desc: document.querySelector('meta[name=description]')?.content?.length || 0, h1: document.querySelectorAll('h1').length, overflow, brokenImg, noAlt, unnamed, small, dead, flags, docW: document.documentElement.scrollWidth, vw: innerWidth, links: [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)))] };
    }, mob));
    if (process.env.AUDIT_SHOTS) await p.screenshot({ path: `${process.env.AUDIT_SHOTS}/${tag}-${dev}-${pg.split(/[.?]/)[0]}.png` });
    out.push(f); await p.close();
  }
}
// check internal links once
const links = [...new Set(out.flatMap((f) => f.links))].map((l) => l.split('#')[0]);
const dead = [];
for (const l of [...new Set(links)]) { try { const r = await fetch(l); if (r.status >= 400) dead.push(r.status + ' ' + l.replace(base, '')); } catch { dead.push('ERR ' + l); } }
for (const f of out) delete f.links;
// fail on real red flags (third-party CDNs a sandbox may block are ignored)
const ext = /TUNNEL|jsdelivr|razorpay|googleapis|ERR_NAME|ERR_INTERNET/;
const fails = [];
if (dead.length) fails.push('dead links: ' + dead.join(', '));
for (const f of out) {
  const where = `${f.dev} ${f.page}`;
  const errors = f.errors.filter((e) => !ext.test(e) && !(f.page.startsWith('order.html?id=TRD-X') && /404/.test(e)));
  const bad = f.bad.filter((x) => !ext.test(x) && !/orders\/TRD-X/.test(x));
  if (errors.length) fails.push(`${where}: ${errors.join(' | ')}`);
  if (bad.length) fails.push(`${where}: HTTP ${bad.join(', ')}`);
  if (f.brokenImg.length) fails.push(`${where}: broken images ${f.brokenImg.join(', ')}`);
  if (f.docW > f.vw + 1) fails.push(`${where}: horizontal scroll ${f.docW}px > ${f.vw}px`);
  if (f.noAlt) fails.push(`${where}: ${f.noAlt} images without alt`);
  if (f.flags.length) fails.push(`${where}: suspicious text ${f.flags.join(', ')}`);
}
await b.close();
if (fails.length) { console.error('Page audit FAILED:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log(`Page audit passed: ${out.length} page views, 0 red flags`);
