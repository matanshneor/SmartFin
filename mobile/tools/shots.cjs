/**
 * Screenshots of the app's web build against the local harness, light and dark.
 *
 *   1. python -B tests/visual/app_serve.py                       (repository root)
 *   2. cd mobile && EXPO_PUBLIC_API_URL="" npx expo export --platform web --output-dir /tmp/sf-web
 *   3. (cd /tmp/sf-web && python3 -m http.server 8620 --bind 127.0.0.1)
 *   4. node mobile/tools/shots.cjs <output directory>
 *
 * The web build asks its own origin for `/api/`; this script hands those
 * requests to the harness on 8611. A browser is not an iPhone: text alignment,
 * the keyboard, haptics and the camera must be checked in the simulator.
 */
const { chromium } = require('playwright');
const path = require('path');

const out = process.argv[2] || '.';

(async () => {
  const browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', colorScheme: scheme,
    });
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)));
    page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const answer = await fetch('http://127.0.0.1:8611' + url.pathname + url.search, {
        method: request.method(), headers: request.headers(), body: request.postData() ?? undefined,
      });
      const headers = {};
      answer.headers.forEach((value, key) => (headers[key] = value));
      await route.fulfill({ status: answer.status, headers, body: Buffer.from(await answer.arrayBuffer()) });
    });
    const shot = (name) => page.screenshot({ path: path.join(out, `${name}-${scheme}.png`) });

    await page.goto('http://127.0.0.1:8620/');
    await page.waitForTimeout(2500);
    await shot('login');
    await page.getByLabel('מייל או טלפון').fill('michal@example.com');
    await page.getByLabel('סיסמה', { exact: true }).fill('right');
    await page.getByRole('button', { name: 'התחברות' }).click();
    await page.waitForTimeout(2500);
    await shot('home');
    for (const [tab, name] of [['החודש', 'month'], ['השוואה', 'months'], ['פרויקטים', 'projects'], ['הגדרות', 'settings']]) {
      await page.getByRole('tab', { name: tab }).click();
      await page.waitForTimeout(1500);
      await shot(name);
    }
    await context.close();
  }
  await browser.close();
})().catch((e) => {
  console.log('FAILED', e.message);
  process.exit(1);
});
