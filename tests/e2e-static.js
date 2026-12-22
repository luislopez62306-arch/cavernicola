// Pruebas del sitio estático (vercel-site) y accesibilidad con axe-core. Uso: node tests/e2e-static.js
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..', 'vercel-site'); const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise(r => srv.listen(8112, r)); const B = 'http://127.0.0.1:8112/';
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); await p.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(B); await p.waitForTimeout(1200);
  // plan
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'plan-data.json'), 'utf8'));
  ok(plan.dias.length === 6, 'plan fijo: 6 días');
  ok(plan.dias.every(d => d.ex.length >= 5 && d.ex.reduce((s, e) => s + e[2], 0) <= 30), 'plan fijo: 5+ ejercicios y ≤30 series por día');
  ok(plan.dias.every(d => d.ex.every(e => e.length >= 9 && e[2] >= 2 && e[2] <= 6)), 'plan fijo: estructura de ejercicio válida');
  // app
  ok(await p.$$eval('.panel.ex', e => e.length) >= 5, 'muestra los ejercicios del día');
  ok(await p.$$eval('a.vid', e => e.length) >= 5, 'cada ejercicio tiene enlace de video');
  // registro + persistencia local
  await p.locator('.set input').first().fill('80'); await p.locator('.set input').nth(1).fill('8'); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(800);
  ok(await p.locator('.set input').first().inputValue() === '80', 'persistencia local tras recargar');
  // temporizador
  await p.locator('.tick').first().click(); await p.waitForTimeout(300);
  ok(await p.isVisible('#restBar'), 'marcar serie inicia el descanso');
  // PWA
  const pwa = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json(); return { sw: !!r.active, icons: m.icons.length }; });
  ok(pwa.sw && pwa.icons === 3, 'service worker activo y manifest con 3 íconos');
  // móvil sin desbordes
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300);
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), '390px sin scroll horizontal');
  // accesibilidad (axe): sin violaciones graves ni críticas
  await p.setViewportSize({ width: 1100, height: 900 });
  await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const ax = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
  const bad = ax.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  bad.forEach(v => console.log('   axe', v.impact, v.id, v.nodes.length, 'nodos —', v.help));
  ok(bad.length === 0, 'axe: 0 violaciones serias/críticas WCAG AA');
  ok(errs.length === 0, 'sin errores de JS ' + JSON.stringify(errs));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
