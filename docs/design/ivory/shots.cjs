// node shots.cjs <base>  — the real app with ivory.css laid over it: every page at whole length, and the screens that open over it
const { chromium } = require('playwright');
const fs = require('fs');
const css = fs.readFileSync(__dirname + '/ivory.css', 'utf8') + fs.readFileSync(__dirname + '/shape.css', 'utf8');
const shape = fs.readFileSync(__dirname + '/shape.js', 'utf8');
const HIDE = '.bottom-nav, .fab { visibility: hidden !important; }';
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await c.addInitScript(css => { const add = () => { const s = document.createElement('style'); s.id = 'ivory'; s.textContent = css; document.head.appendChild(s); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add); }, css);
  const p = await c.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  const B = process.argv[2];
  await p.goto(B + '/__h/login?next=/'); await p.waitForTimeout(2500);
  await p.evaluate(() => { const x = document.querySelector('.whats-new .submit-btn'); if (x) x.click(); }); await p.waitForTimeout(300);
  const proj = await p.evaluate(() => fetch('/api/screens/projects').then(r => r.json()).then(j => { const m = JSON.stringify(j).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/); return m && m[0]; }));
  const open = async path => { await p.goto(B + path); await p.waitForTimeout(2000); await p.evaluate(() => { const s = document.getElementById('ivory'); if (s) document.head.appendChild(s); }); await p.evaluate(shape); await p.waitForTimeout(400); };
  const pages = [['home', '/'], ['month', '/month'], ['months', '/months'], ['projects', '/projects'], ['project', '/projects/' + proj], ['project-new', '/projects/new'], ['settings', '/settings'], ['import', '/import']];
  for (const [name, path] of pages) {
    await open(path);
    // whole length without the bar, then the last screen with the bar where it really sits
    const st = await p.addStyleTag({ content: HIDE });
    await p.screenshot({ path: __dirname + '/' + name + '.png', fullPage: true });
    await st.evaluate(e => e.parentNode.removeChild(e));
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(400);
    await p.screenshot({ path: __dirname + '/' + name + '-end.png' });
    console.log(name, await p.evaluate(() => document.documentElement.scrollHeight));
  }
  // screens that open over a page
  await open('/'); await p.click('#fabBtn'); await p.waitForTimeout(900); await p.screenshot({ path: __dirname + '/o-add.png' });
  await open('/'); await p.click('#searchOpen'); await p.waitForTimeout(900); await p.screenshot({ path: __dirname + '/o-search.png' });
  await open('/settings');
  const heads = await p.$$('.settings-group [aria-expanded]');
  console.log('settings heads', heads.length);
  const ok = await p.evaluate(() => { const v = Array.from(document.querySelectorAll('.settings-group [aria-expanded]')).filter(e => e.offsetParent); if (v[1]) { v[1].click(); return true; } return false; });
  if (ok) { await p.addStyleTag({ content: HIDE }); await p.waitForTimeout(700); await p.screenshot({ path: __dirname + '/o-settings-open.png', fullPage: true }); }
  await b.close();
})();
