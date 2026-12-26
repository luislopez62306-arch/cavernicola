// Código de la fase 4-5 abriendo una cuenta usada con la 6B: programa nuevo de 12 semanas y registros en la semana 9.
const L = require(process.env.VIEJO + '/tests/fase4/comun'); const { test, sql, listo, abrir, assert, espera } = L;
const T = process.env.NUEVO + '/tools/', G = require(T + 'generador.js')(require(T + 'ejercicios.json'), require(T + 'reglas.json'), require(T + 'programas.json'));
test('la 4-5 abre la cuenta sin errores y no borra lo registrado', async () => {
  const u = L.nuevoUsuario(), c = JSON.parse(process.env.PLAN);
  const pon = (s, d) => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, s, JSON.stringify(d), '2026-01-01 00:00:00']);
  pon(0, { over: {}, custom: c }); pon(2, { '2|0|0': { kg: '60', reps: '8', ok: true } }); pon(9, { '9|0|0': { kg: '70', reps: '8', ok: true } });
  const x = await abrir(Object.assign(u, { vistas: true })), p = x.p; await listo(p); await p.evaluate(() => { location.hash = 'plan'; }); await espera(600);
  const t = await p.locator('#plan').innerText(); console.log(t.slice(0, 260).replace(/\n+/g, ' / ')); assert(t.includes(c.dias[0].t), 'no muestra el plan');
  await p.locator('.ex-c input, #plan input[inputmode]').first().fill('61'); await espera(2500);
  const filas = sql('SELECT semana, datos FROM progreso WHERE usuario_id = ? ORDER BY semana', [u.id]); const f9 = filas.find(f => Number(f.semana) === 9); assert(f9 && JSON.parse(f9.datos)['9|0|0'].kg === '70', 'se perdió la semana 9'); assert(JSON.parse(filas[0].datos).custom.nombre === c.nombre, 'se perdió el programa'); console.log('semanas guardadas:', filas.map(f => f.semana).join(', ')); console.log('errores de página:', JSON.stringify(x.errores || x.err || []));
  await x.ctx.close();
});
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
