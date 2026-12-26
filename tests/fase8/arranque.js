// No es una prueba con umbral: arranque de la app con tres años de datos ficticios y la CPU 4 veces más lenta, 11 veces.
// Para comparar versiones, alterna: APP_SRC=/otra/forja-app PORT=8590 IA_PORT=8593 STRIPE_PORT=8592 MAIN=$PWD/tests/fase8/arranque.js bash tests/run-fase1b.sh
const U = require('../fase7/util'), { test, assert, sql, logueado, hace, permitir, clave, entrada, fecha, abrir, espera, D } = U, fs = require('fs'), cp = require('child_process');
test('arranque', async () => {
  const { u, c } = await logueado(); ['salud', 'nutricion', 'descanso', 'fotos'].forEach(t => permitir(u, t)); const lote = []; const J = JSON.stringify, f = fecha();
  const ins = (t, cols, filas) => { for (let i = 0; i < filas.length; i += 60) { const l = filas.slice(i, i + 60); sql(`INSERT INTO ${t} (${cols}) VALUES ${l.map(x => '(' + x.map(() => '?').join(',') + ')').join(',')}`, l.flat()); } };
  const R = [], N = [], M = []; for (let i = 0; i < 1095; i++) { const d = hace(i); for (let k = 0; k < 6; k++) R.push([u.id, 'nutri', `d|${d}|x${String(i).padStart(4, '0')}${k}`, J(D())]); R.push([u.id, 'desc', d, J({ h: 7, fat: 2, cal: 4 })]); if (i % 7 < 5) for (let k = 0; k < 6; k++) { const e = entrada(d, { s: [[80 + i % 9, 8, 2], [80, 8, 2], [80, 7, 1]] }); N.push([u.id, clave(d) + '|' + k, J(Object.assign(e, { ej: ['press-banca', 'sentadilla-barra', 'remo-barra', 'curl-barra', 'press-militar', 'peso-muerto-rumano'][k] })), f]); } if (i % 3 === 0) M.push([u.id, d, J({ kg: 80 }), f]); }
  ins('registros', 'usuario_id, modulo, clave, datos, actualizado', R.map(x => x.concat(f))); ins('entrenos', 'usuario_id, clave, datos, actualizado', N); ins('mediciones', 'usuario_id, fecha, datos, actualizado', M); console.log(`filas: ${R.length} registros de módulos, ${N.length} de entrenamiento, ${M.length} mediciones`);
  const x = await abrir(Object.assign(u, { vistas: true })), p = x.p; await p.setViewportSize({ width: 390, height: 844 }); const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const t = [];
  for (let i = 0; i < 11; i++) { const a = Date.now(); await p.reload(); await p.locator('.hoy-card').waitFor(); t.push(Date.now() - a); await espera(1200); }
  t.sort((a, b) => a - b); console.log(`arranque (11 veces): mínimo ${t[0]} ms, mediana ${t[5]} ms, máximo ${t[10]} ms`); await x.ctx.close();
});
if (process.env.MAIN === __filename) U.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
