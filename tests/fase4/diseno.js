// Bloque 4A: sistema de diseño (tipografía propia, acento lima accesible, claro/oscuro, móvil).
const L = require('./comun'); const { test, assert, sinErrores, listo, abrir, logueado, B, fs } = L;
const axeSrc = () => fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PRIVADAS = ['app.php', 'generador.php', 'cuenta.php'];
const PUBLICAS = ['index.php', 'entrar.php', 'registro.php', 'privacidad.php', 'terminos.php'];

async function publico() {
  const { chromium } = require('playwright');
  global.navegador = global.navegador || await chromium.launch();
  const ctx = await global.navegador.newContext(); const p = await ctx.newPage(); const errores = [];
  p.on('pageerror', e => errores.push('JS: ' + e.message)); p.on('console', m => { if (/Content Security Policy/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
  return { ctx, p, errores };
}
const tema = (x, t) => x.p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, t);
async function cadaPagina(fn) {
  const u = L.nuevoUsuario(); const x = await abrir(u); const y = await publico();
  for (const [s, paginas] of [[x, PRIVADAS], [y, PUBLICAS]]) for (const pag of paginas) {
    await s.p.goto(B + pag); if (pag === 'app.php') await listo(s.p);
    await fn(s, pag);
  }
  sinErrores(x); sinErrores(y); await x.ctx.close(); await y.ctx.close();
}

test('X1 ninguna página pide nada a servidores externos', async () => {
  const fuera = new Set();
  const u = L.nuevoUsuario(); const x = await abrir(u); const y = await publico();
  for (const s of [x, y]) s.p.on('request', r => { const h = new URL(r.url()).hostname; if (!['127.0.0.1', 'localhost', ''].includes(h)) fuera.add(h); });
  for (const [s, paginas] of [[x, PRIVADAS], [y, PUBLICAS]]) for (const pag of paginas) { await s.p.goto(B + pag); await s.p.waitForLoadState('load'); }
  assert(!fuera.size, [...fuera].join()); await x.ctx.close(); await y.ctx.close();
});
test('X2 la tipografía propia se carga desde el mismo sitio en todas las páginas', async () => {
  await cadaPagina(async (s, pag) => {
    const r = await s.p.evaluate(async () => { await document.fonts.ready; const h = document.querySelector('h1, h2');
      return { cuerpo: getComputedStyle(document.body).fontFamily, titulo: h && getComputedStyle(h).fontFamily, cargada: [...document.fonts].some(f => /Archivo RIR/.test(f.family) && f.status === 'loaded') }; });
    assert(r.cargada && /^"?Archivo RIR/.test(r.cuerpo) && /^"?Archivo RIR/.test(r.titulo || r.cuerpo), pag + ' ' + JSON.stringify(r));
  });
});
test('X3 el botón principal es verde lima con texto oscuro en claro y en oscuro', async () => {
  const y = await publico(); await y.p.goto(B + 'index.php');
  for (const t of ['dark', 'light']) {
    await tema(y, t); await y.p.waitForTimeout(400);
    const r = await y.p.evaluate(() => { const b = document.querySelector('.btn.gold'); const c = getComputedStyle(b); return [c.backgroundColor, c.color]; });
    assert(r[0] === 'rgb(197, 242, 60)' && r[1] === 'rgb(19, 26, 3)', t + ' ' + r.join(' / '));
  }
  await y.ctx.close();
});
test('X4 contraste suficiente en todas las páginas, en oscuro y en claro', async () => {
  const mal = [];
  await cadaPagina(async (s, pag) => {
    await s.p.evaluate(axeSrc());
    for (const t of ['dark', 'light']) {
      await tema(s, t); await s.p.waitForTimeout(500);
      const v = await s.p.evaluate(async () => (await axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.flatMap(v => v.nodes.slice(0, 3).map(n => v.id + ' ' + n.target.join(' '))));
      mal.push(...v.map(m => `${pag}/${t} ${m}`));
    }
  });
  assert(!mal.length, mal.length + ': ' + mal.slice(0, 12).join(' | '));
});
test('X5 nada se sale de la pantalla a 320, 375, 390, 430 y 1280 px', async () => {
  const mal = [];
  await cadaPagina(async (s, pag) => {
    for (const w of [320, 375, 390, 430, 1280]) {
      await s.p.setViewportSize({ width: w, height: 800 }); await s.p.waitForTimeout(150);
      const fuera = await s.p.evaluate(() => {
        const W = document.documentElement.clientWidth;
        const recorta = e => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true; return false; };
        return [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (r.right > W + 1 || r.left < -1) && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.skip,[aria-hidden="true"]') && !recorta(e); })
          .slice(0, 2).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className).split(' ')[0]);
      });
      if (fuera.length) mal.push(`${pag}@${w} ${fuera.join(',')}`);
    }
  });
  assert(!mal.length, mal.slice(0, 15).join(' | '));
});
test('X6 con «reducir movimiento» no hay animaciones ni transiciones', async () => {
  const u = L.nuevoUsuario(); const x = await abrir(u); await x.p.emulateMedia({ reducedMotion: 'reduce' }); await x.p.goto(B + 'app.php'); await listo(x.p);
  const lentas = await x.p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e); return parseFloat(c.transitionDuration) > 0.011 || (c.animationName !== 'none' && parseFloat(c.animationDuration) > 0.011); }).slice(0, 5).map(e => e.tagName + '.' + e.className));
  assert(!lentas.length, lentas.join()); await x.ctx.close();
});
