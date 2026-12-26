// No es una prueba: pantallas de la fase 8 (cuenta nueva, coach, HEIC, registro por invitación) con datos ficticios, y medida del desbordamiento.
// Uso: DESTINO=/ruta IA_PORT=8583 MAIN=$PWD/tests/fase8/capturas.js bash tests/run-fase1b.sh      ANCHOS=390 para una parte
const U = require('./util'), { test, assert, logueado, permitir, espera, movil, ir, fin, conAjustes, B } = U, fs = require('fs'); require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
const D = process.env.DESTINO || '/tmp/capturas8', ANCHOS = (process.env.ANCHOS || '320,375,390,430,1280').split(',').map(Number), malas = []; let n = 0;
test('capturas', async () => {
  fs.mkdirSync(D, { recursive: true }); const { u } = await logueado({ plan: 'pro' }); permitir(u, 'fotos'); const x = await movil(u, 'hoy'), p = x.p; await p.emulateMedia({ reducedMotion: 'reduce' });
  const foto = async (q, nombre, full) => { const d = await q.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); n++; if (d[0] > d[1]) malas.push(nombre + ' ' + d); await q.screenshot({ path: `${D}/${nombre}.png`, fullPage: !!full }); };
  for (const a of ANCHOS) for (const t of ['dark', 'light']) {
    await p.setViewportSize({ width: a, height: a > 900 ? 860 : 844 }); await p.evaluate(t => { localStorage.setItem('rir-theme', t); document.documentElement.dataset.theme = t; }, t); const s = `-${a}-${t}`;
    await ir(p, 'hoy'); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'cuenta-nueva' + s); await ir(p, 'coach'); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'coach' + s);
    await ir(p, 'evolucion'); await p.setInputFiles('#fotoArchivo', { name: 'IMG_1.HEIC', mimeType: 'image/heic', buffer: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(99, 7)]) }); await p.getByRole('button', { name: 'Guardar foto' }).click(); await espera(250); await p.locator('#fotoArchivo').evaluate(e => e.scrollIntoView({ block: 'center' })); await foto(p, 'heic' + s);
  }
  await conAjustes({ registro: 'invitacion', codigos_invitacion: ['x-ficticio'], solo_adultos: true, soporte_correo: 'soporte@ejemplo.test' }, async () => { const c = await p.context().browser().newContext({ viewport: { width: 390, height: 844 } }), q = await c.newPage(); for (const a of ANCHOS) { await q.setViewportSize({ width: a, height: 844 }); await q.goto(B + 'registro.php'); await foto(q, 'registro-invitacion-' + a, true); } await c.close(); });
  console.log(`${n} pantallas medidas en ${ANCHOS.join(', ')} px; ${malas.length} con desbordamiento ${malas.join(' | ')}`); assert(!malas.length); await fin(x);
});
U.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
