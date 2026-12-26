// Fase 8.2 en el navegador: dorsal de la rutina original.
const { test, assert, logueado, plan0, sem, semilla, ir, movil, fin, espera } = require('./util');
const dorsal = p => p.evaluate(() => { const l = [...document.querySelectorAll('#weekSum .mbars li')].map(x => x.textContent).find(x => /^Dorsal/.test(x)); return +/de (\d+)/.exec(l)[1]; });
const semanaPlena = async p => { for (let i = 0; i < 2; i++) await p.click('.ws-btn[aria-label="Semana siguiente"]'); };
test('RB1 cuenta nueva: la rutina original lleva 18 series de dorsal y no hay nada que proponer', async () => {
  const { u } = await logueado(), x = await movil(u, 'progreso'); await semanaPlena(x.p); assert(await dorsal(x.p) === 18, 'lleva ' + await dorsal(x.p)); assert(await x.p.locator('#dorsalMenos').count() === 0); await fin(x);
});
test('RB2 quien ya la usaba conserva sus series hasta que toca el botón, y lo anotado sigue ahí', async () => {
  const { u } = await logueado(); semilla(u, 0, { over: { metodo: { c: 0 } } }); semilla(u, 2, { '3|0|3': { ok: true, kg: '20', r: '8', ej: 'dominadas-lastradas', f: '2026-01-05' } });
  const x = await movil(u, 'progreso'); await semanaPlena(x.p); assert(await dorsal(x.p) === 21, 'antes ' + await dorsal(x.p)); await x.p.click('#dorsalMenos'); await espera(1500);
  assert(await dorsal(x.p) === 18, 'quedó en ' + await dorsal(x.p)); assert(await x.p.locator('#dorsalMenos').count() === 0); const o = plan0(u).over; assert(o['3|0'].n === 3 && o['6|0'].n === 3 && o.metodo.c === 0, JSON.stringify(o)); assert(sem(u, 2)['3|0|3'].kg === '20', 'se perdió la serie'); await fin(x);
});
