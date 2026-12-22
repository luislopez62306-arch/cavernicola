// Service worker de la versión estática. Uso: node tests/fase1/pwa.js
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..', '..', 'vercel-site');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.css': 'text/css' };
let modo = 'ok'; const extra = {};
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0]; if (modo === 'caido') { r.writeHead(500, { 'Content-Type': 'text/html' }); return r.end('<title>Error 500</title>caído'); }
  if (extra[u]) { r.writeHead(200, { 'Content-Type': mime[path.extname(u)] }); return r.end(extra[u]); }
  const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end('no'); }
  r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(fs.readFileSync(f));
});
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  await new Promise(r => srv.listen(8172, r)); const B = 'http://127.0.0.1:8172/';
  const b = await chromium.launch(); const ctx = await b.newContext(); await ctx.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const p = await ctx.newPage();
  await p.goto(B); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(800);
  // caché ajena del mismo origen: activar el service worker no debe borrarla
  await p.evaluate(async () => { await caches.open('otra-app-v1'); for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); });
  await p.reload(); await p.waitForTimeout(300); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(800);
  ok(await p.evaluate(() => caches.has('otra-app-v1')), 'al activarse no borra cachés de otras aplicaciones');
  // un 404 no debe quedar guardado para siempre
  const pedir = () => p.evaluate(() => fetch('nuevo.css').then(r => r.status));
  await pedir(); await p.waitForTimeout(400); extra['/nuevo.css'] = 'body{}';
  ok(await pedir() === 200, 'un archivo que falló (404) se vuelve a pedir');
  // un error del servidor no debe sustituir la app guardada
  modo = 'caido'; await p.goto(B).catch(() => {}); await p.waitForTimeout(500); modo = 'ok';
  await ctx.setOffline(true); await p.goto(B).catch(() => {}); await p.waitForTimeout(800);
  ok(await p.$$eval('.panel.ex', e => e.length).catch(() => 0) >= 5, 'sin conexión abre la app (no la página de error)');
  await p.locator('.set input').first().fill('55').catch(() => {}); await p.waitForTimeout(400); await p.reload().catch(() => {}); await p.waitForTimeout(800);
  ok(await p.locator('.set input').first().inputValue().catch(() => '') === '55', 'sin conexión guarda y conserva lo anotado');
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
