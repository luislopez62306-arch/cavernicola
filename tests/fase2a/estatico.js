// S. Versión sin cuentas (web estática): el motor funciona igual y todo queda en el navegador. Uso: node tests/fase2a/estatico.js
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..', '..', 'vercel-site');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise(r => srv.listen(Number(process.env.PORT_ESTATICO || 8173), r));
  const b = await chromium.launch(); const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 800 } }); await ctx.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const URL0 = 'http://127.0.0.1:' + srv.address().port + '/';
  const leer = () => p.evaluate(() => JSON.parse(localStorage.getItem('forja-v1') || '{}'));
  await p.goto(URL0); await p.waitForTimeout(800);
  const c = () => p.locator('#exList .ex').first();
  await c().locator('input[aria-label$="kilos"]').first().fill('60'); await c().locator('input[aria-label$="repeticiones"]').first().fill('10'); await c().locator('.tick').first().click(); await p.waitForTimeout(300);
  let v = await leer(); ok(Object.values(v.hist || {}).some(e => e.s[0][0] === 60), 'S1 la serie marcada queda en el historial del navegador');
  await p.getByRole('button', { name: /^S6|Semana 6/ }).first().click(); await p.getByRole('button', { name: 'Empezar el bloque 2' }).click(); await p.getByRole('button', { name: 'Pulsa otra vez para confirmar' }).click(); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(800);
  v = await leer(); ok(Object.values(v.hist || {}).length === 1 && !(v.prog && v.prog.w1 && Object.keys(v.prog.w1).length), 'S2 el historial sobrevive a un bloque nuevo y a recargar');
  ok(/60/.test(await c().locator('.sug').textContent()), 'S3 la sugerencia usa el historial');
  await p.locator('details.rec summary').click(); await p.getByRole('button', { name: 'Dormí mal', exact: true }).click(); await p.waitForTimeout(300);
  v = await leer(); ok(Object.keys(v.over || {}).some(k => k.startsWith('rec|')), 'S4 sin cuentas, las respuestas quedan solo en este navegador');
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'S5 390px sin desplazamiento lateral');
  ok(!errs.length, 'S6 sin errores de JavaScript ' + errs.join(' · '));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
