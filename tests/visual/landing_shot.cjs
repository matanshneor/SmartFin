// The picture on the landing page: the real month screen of the demo family.
//   python -B tests/visual/serve.py rich 8099 &
//   node tests/visual/landing_shot.cjs http://127.0.0.1:8099 /tmp/landing-month.png
//   node tests/visual/landing_shot.cjs http://127.0.0.1:8099 /tmp/landing-month-dark.png dark
// then save them as frontend/static/img/landing-month.webp and landing-month-dark.webp
// (780 px wide). The page shows the one that matches the visitor's theme.
//
// Three things are left out of the shot on purpose:
//   · the month's name — the page writes today's month over that spot
//     (`.lp-shot-month`), so the picture never shows an old date;
//   · a budget overage line — the owner did not want an overage as the example;
//   · the bottom bar and the install bar — the page shows the top of the screen only.
// The numbers this prints place the month's name; they go in style.css.
const { chromium } = require('playwright');

(async () => {
    const [base, out, theme] = process.argv.slice(2);
    const browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 });
    if (theme === 'dark') await context.addInitScript(() => { try { localStorage.setItem('sf_theme', 'dark'); } catch (e) {} });
    const page = await context.newPage();
    await page.goto(base + '/__h/login?next=/month');
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const b = document.querySelector('.whats-new .submit-btn'); if (b) b.click(); });
    await page.waitForTimeout(500);
    const title = await page.evaluate(() => {
        const h = document.querySelector('.page-hero h1'), r = h.getBoundingClientRect(), c = getComputedStyle(h);
        const range = document.createRange(); range.selectNodeContents(h); const t = range.getBoundingClientRect();
        return { top: r.top, height: r.height, right: 390 - t.right, fontSize: c.fontSize, fontWeight: c.fontWeight, lineHeight: c.lineHeight, color: c.color, family: c.fontFamily };
    });
    console.log(JSON.stringify(title));
    await page.addStyleTag({ content: '.install-bar, .bottom-nav, .fab { display: none !important; } .page-hero h1 { visibility: hidden; }' });
    await page.evaluate(() => document.querySelectorAll('.cat-budget').forEach(e => { if (/מעל התקציב/.test(e.textContent)) e.style.display = 'none'; }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: out });
    await browser.close();
})();
