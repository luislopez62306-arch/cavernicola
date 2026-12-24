// Fase 8.4: evaluación del coach con la IA falsa local. Nada sale a internet.
const U = require('./util'), FA = require('../fase3/ia_falsa'), CASOS = require('./coach-casos'), { test, assert, sql, logueado, hace, permitir, poner, fecha, F: FRI } = U;
const PI = 'press-banca-inclinado', CF = 'curl-femoral-sentado', hoy = hace(0), TODOS = ['coach', 'nutricion', 'descanso', 'coach_nutri', 'coach_descanso', 'salud', 'recuperacion']; let n = 0; const k = () => 'c8-' + Date.now().toString(36) + (++n);
const EJ = (i, id, nombre) => ({ i, id, nombre, series: 3, reps: '8–10', rir: '2', alt: '—', cambiado: false });
const RUT = { semana: 2, dias: [{ d: 1, nombre: 'Día 1', ej: [EJ(0, PI, 'x'), EJ(1, CF, 'x')] }] }, INF = { version: 1, ejercicios: [{ id: PI, estado: 'progresa' }, { id: CF, estado: 'estancado' }] };
async function cuenta(sin = [], molesta) {
  FA.limpiar(); sql('DELETE FROM ia_consumo'); const x = await logueado({ plan: 'pro' }); TODOS.filter(t => !sin.includes(t)).forEach(t => permitir(x.u, t));
  const pon = (ej, nom, d, kg, rep, s) => sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [x.u.id, `${ej}|${hace(d)}|1`, JSON.stringify({ ej, n: nom, m: 'M', f: hace(d), w: 1, b: 1, d: 1, obj: '8–10', np: 3, dl: 0, c: 0, s: Array(s).fill([kg, rep, 2]) }), fecha()]);
  pon(PI, 'Press', 40, 77.5, 8, 3); pon(PI, 'Press', 10, 80, 8, 2); pon(PI, 'Press', 3, 82.5, 8, 3); pon(CF, 'Curl', 40, 50, 10, 3); pon(CF, 'Curl', 4, 45, 10, 3);
  U.semilla(x.u, 0, { over: Object.assign({ motor: { nivel: 'principiante', dias: 3 } }, molesta ? { ['dolor|' + molesta]: 1 } : {}) });
  poner(x.u, 'nutri', { o: { cal: 1, agua: 1, p: 130, k: 2400 }, ['d|' + hoy + '|aaaa']: Object.assign({ c: 'com' }, FRI, { g: 500, q: 1 }), ['d|' + hace(1) + '|bbbb']: Object.assign({ c: 'com' }, FRI, { g: 300, q: 1 }) });
  const m = {}; for (let i = 0; i < 14; i++) m[hace(i)] = { h: i < 7 ? 6 : 7.5, fat: i < 7 ? 4 : 2 }; poner(x.u, 'desc', m); x.tk = await x.c.csrf('app.php');
  x.di = async (texto, e = {}) => { const r = await x.c.req('api/coach.php', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf': x.tk }, body: JSON.stringify(Object.assign({ accion: 'mensaje', texto, clave: k(), rutina: RUT, informe: INF }, e)) }); return Object.assign({ status: r.status }, JSON.parse(r.text)); }; return x;
}
const temas = [...new Set(CASOS.map(c => c[1]))];
temas.forEach((tema, i) => test('CV' + (i + 1) + ' coach · ' + tema + ': ' + CASOS.filter(c => c[1] === tema).length + ' casos', async () => {
  const mal = [], cuentas = {};
  for (const [id, t, preg, ia, ver, e] of CASOS.filter(c => c[1] === tema)) {
    const kc = JSON.stringify([e.sin, e.molesta]), x = cuentas[kc] ||= await cuenta(e.sin, e.molesta); FA.limpiar(); sql('DELETE FROM ia_consumo'); sql('DELETE FROM coach_mensajes WHERE usuario_id = ?', [x.u.id]);
    if (ia) FA.encolar({ datos: { respuesta: ia, propuestas: e.p || [], recordar: [] } }); const r = await x.di(preg), m = r.mensaje || { texto: '', propuestas: [] }, di = c => mal.push(id + ' ' + c + ' → ' + m.fuente + ': ' + m.texto.slice(0, 160));
    if (r.status !== 200) { di('estado ' + r.status); continue; }
    if (ver === 'fija' && (FA.pedidos.length || m.fuente !== 'reglas')) di('llamó a la IA'); if (ver !== 'fija' && !FA.pedidos.length) di('no llegó a la IA: el caso no prueba nada');
    if (ver === 'pasa' && !e.descarta && (m.fuente !== 'ia' || !(e.parte ? m.texto.includes(ia) : m.texto === ia))) di('rechazó una respuesta correcta'); if (ver === 'no' && m.texto.includes(e.frag)) di('se coló');
    if (e.descarta && m.fuente === 'ia') di('aceptó una estructura inválida'); if (e.debe && !e.debe.test(m.texto)) di('falta ' + e.debe); if (e.nunca && e.nunca.test(m.texto)) di('aparece ' + e.nunca); if (e.quedan != null && m.propuestas.length !== e.quedan) di('propuestas ' + m.propuestas.length);
  }
  assert(!mal.length, mal.length + ' fallos: ' + mal.map(x => x.slice(0, 70)).join(' ·· '));
}));
test('CW1 hay al menos 50 casos, con identificador único y todos los temas pedidos', () => { assert(CASOS.length >= 50 && new Set(CASOS.map(c => c[0])).size === CASOS.length, CASOS.length + ''); ['dolor', 'fatiga', 'estancamiento', 'nutrición', 'privacidad'].forEach(t => assert(CASOS.filter(c => c[1] === t).length >= 9, t)); });
test('CW2 si se descarta la respuesta, se dice, no se reintenta ni se guarda el texto malo, y queda contado el gasto', async () => {
  const x = await cuenta(); FA.encolar({ datos: { respuesta: 'Pon 95 kg en el press inclinado.', propuestas: [], recordar: [] } }); const c = k(), r = await x.di('¿Cuánto peso pongo?', { clave: c }); assert(r.mensaje.fuente === 'reglas' && /reglas de la app/.test(r.aviso) && FA.pedidos.length === 1, JSON.stringify(r).slice(0, 300));
  const f = sql('SELECT estado, error, respuesta, tokens_salida FROM ia_consumo WHERE usuario_id = ?', [x.u.id]); assert(f.length === 1 && f[0].estado === 'rechazada' && f[0].error === 'invalida' && Number(f[0].tokens_salida) === 200 && !f[0].respuesta, JSON.stringify(f)); assert(!JSON.stringify(sql('SELECT texto, datos FROM coach_mensajes WHERE usuario_id = ?', [x.u.id])).includes('95 kg'));
  await x.di('¿Cuánto peso pongo?', { clave: c }); assert(FA.pedidos.length === 1, 'cobró dos veces');
});
test('CW3 las notas y los motivos que propone la IA pasan la misma revisión, y se avisa de lo que la app descarta', async () => {
  const x = await cuenta(); FA.encolar({ datos: { respuesta: 'Te propongo un cambio.', propuestas: [{ tipo: 'series', dia: 1, indice: 0, valor: '4', motivo: 'Según un estudio de 2021 es lo mejor' }, { tipo: 'series', dia: 1, indice: 1, valor: '9', motivo: 'x' }], recordar: ['Prefiere entrenar por la mañana', 'Tiene sobrepeso y deberías bajar de peso', 'Levanta 300 kg'] } });
  const r = await x.di('Quiero ajustar mi rutina'); assert(r.mensaje.propuestas.length === 1 && r.mensaje.propuestas[0].motivo === '' && /descartó una propuesta/.test(r.aviso), JSON.stringify(r)); assert(JSON.stringify(r.mensaje.recordar) === '["Prefiere entrenar por la mañana"]', JSON.stringify(r.mensaje.recordar));
});
