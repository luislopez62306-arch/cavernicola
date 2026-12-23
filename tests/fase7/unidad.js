// Fase 7: motor 2.1, nutrición, recuperación y progreso. Node puro, datos ficticios.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '../../'), json = f => JSON.parse(fs.readFileSync(R + f, 'utf8'));
const CAT = json('tools/ejercicios.json'), REGLAS = json('tools/reglas.json'), M = require(R + 'tools/motor.js')(CAT), G = require(R + 'tools/generador.js')(CAT, REGLAS, json('tools/programas.json'));
const tests = []; const test = (n, f) => tests.push([n, f]); const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const BANCA = CAT.find(x => x.tipo === 'c' && x.equipo === 'barra' && /pecho/i.test(x.musculo)).nombre, dia = n => new Date(Date.UTC(2026, 0, 1) + n * 864e5).toISOString().slice(0, 10);
const ses = (n, s, extra) => Object.assign({ ej: M.ejercicio(BANCA).id, n: BANCA, f: dia(n), b: 1, w: 1, d: 1, obj: '6–8', np: s.length, s }, extra);

test('T1 aductores y antebrazos: tienen ejercicios propios, cuentan en el volumen y no se imponen', () => {
  for (const m of ['aductor', 'antebrazo']) { assert(CAT.filter(x => M.gruposDe(x.musculo)[0] === m).length >= 4, 'pocos de ' + m); assert(REGLAS.musculos[m] && M.MUS_LABEL[m], 'sin nombre'); }
  assert(M.gruposDe('Glúteo medio (abductores)').indexOf('aductor') < 0, 'confunde abductores con aductores');
  const v = M.volumen([{ nombre: 'Sentadilla con barra', musculo: 'Cuádriceps', n: 4 }]); assert(v.some(x => x.k === 'aductor' && x.indirectas === 4 && !x.directas), JSON.stringify(v));
  const base = G.generar({ nivel: 'intermedio', dias: 4, minutos: 75 }); assert(!base.dias.some(d => d.ejercicios.some(x => ['aductor', 'antebrazo'].includes(G.ficha(x.id).g[0]))), 'los impone sin pedirlos');
  const con = G.generar({ nivel: 'intermedio', dias: 4, minutos: 75, prioridades: ['aductor', 'antebrazo'] }); for (const m of ['aductor', 'antebrazo']) assert(con.presupuesto.find(b => b.m === m).directas > 0, 'prioridad sin series: ' + m);
});
test('T2 la rutina original no atribuye métodos a nadie y sus finalizadores son cortos', () => {
  const p = json('tools/plan-data.json'), pub = json('forja-app/data/plan.json'); for (const t of [JSON.stringify(p), JSON.stringify(pub), fs.readFileSync(R + 'tools/forja.tpl.html', 'utf8')]) assert(!/charro|lomel|rambod|bumstead|yates|meadows/i.test(t), 'queda una atribución');
  p.dias.filter(d => d.fin).forEach(d => assert(!/FST|7 ×/.test(d.fin), d.t + ': ' + d.fin)); assert(p.dias.filter(d => d.fst).length === 2, 'FST-7 ya no se puede elegir');
  pub.dias.forEach((d, i) => assert(d.titulo === p.dias[i].t && d.objetivo === p.dias[i].obj, 'la página pública dice otra cosa'));
});
test('T3 porcentajes: solo si se piden, sin probar el máximo, con varias sesiones y nunca más de un 5 % por encima', () => {
  const e = [ses(0, [[80, 8, 2], [80, 8, 2]]), ses(7, [[82.5, 7, 2], [82.5, 7, 2]]), ses(14, [[82.5, 8, 1], [82.5, 8, 1]])], o = { nombre: BANCA, entradas: e, reps: '6–8', rir: '1–2', series: 2, nivel: 'intermedio' };
  assert(M.recomendar(o).porcentaje === undefined, 'sin pedirlo'); const r = M.recomendar(Object.assign({ porcentaje: true }, o)); assert(r.porcentaje >= 60 && r.porcentaje <= 90 && r.kg <= 82.5 * 1.05 + 0.01, JSON.stringify(r)); assert(/estimada/.test(r.motivo) && r.detalle.some(t => /No hace falta probar/.test(t)));
  for (const [q, x] of [['principiante', { nivel: 'principiante' }], ['pocas sesiones', { entradas: e.slice(0, 2) }], ['dolor', { dolor: true }], ['descarga', { descarga: true }], ['repeticiones altas', { reps: '15–20' }], ['aislamiento', { nombre: CAT.find(c => c.tipo === 'i').nombre }]]) assert(M.porcentaje(Object.assign({}, o, x)) === null, 'se usa con ' + q);
  const loco = M.recomendar(Object.assign({}, o, { porcentaje: true, entradas: [ses(0, [[60, 10, 0]]), ses(3, [[120, 10, 0]]), ses(6, [[60, 8, 2], [60, 8, 2]])] })); assert(!(loco.kg > 63), 'salto por un dato raro: ' + loco.kg);
  assert(M.recomendar(Object.assign({}, o, { porcentaje: true, cansado: true })).porcentaje === undefined, 'cansancio ignorado');
  const viejo = [ses(-200, [[100, 5, 1]]), ses(-190, [[100, 5, 1]]), ses(14, [[82.5, 8, 1]])]; assert(M.porcentaje(Object.assign({}, o, { entradas: viejo })) === null, 'usa datos de hace meses');
});
test('T4 el tiempo cuenta repeticiones, descansos entre series y aproximaciones de los demás básicos', () => {
  const x = (r, s = 3) => [{ id: CAT.find(c => c.tipo === 'i' && !c.unilateral).id, series: s, reps: r, seg: 90, extra: 0 }], seg = l => G.minutosDe(l); assert(seg(x('15–20', 6)) > seg(x('6–8', 6)), 'no cuenta las repeticiones');
  const b = CAT.filter(c => c.tipo === 'c' && !c.unilateral).slice(0, 4).map(c => ({ id: c.id, series: 3, reps: '6–8', seg: 90, extra: 0 })), a = CAT.filter(c => c.tipo === 'a' && !c.unilateral).slice(0, 4).map(c => ({ id: c.id, series: 3, reps: '6–8', seg: 90, extra: 0 })); assert(G.minutosDe(b) === G.minutosDe(a) + 3, G.minutosDe(b) + ' y ' + G.minutosDe(a));
});
test('T5 sesión corta: acorta descansos antes de quitar series y respeta el principal', () => {
  const r = G.generar({ nivel: 'intermedio', dias: 4, minutos: 75 }); r.dias.forEach(d => { const l = d.ejercicios.map(x => ({ id: x.id, m: G.ficha(x.id).g[0], series: x.series, reps: x.reps, seg: x.seg })), t = G.minutosDe(l), poco = G.sesionCorta(l, t - 2, []);
    assert(poco.minutos <= t - 2 && (!poco.cambios.length || poco.descansos.length), d.nombre + ' quita series sin tocar descansos'); [poco, G.sesionCorta(l, 30, [])].forEach(q => { assert(q.r[0] === undefined, 'acorta el principal'); q.descansos.forEach(c => assert(c.ahora < c.antes && c.ahora >= 60)); }); });
});
test('T6 reorganizar evita repetir los músculos de la sesión anterior cuando puede', () => {
  const d = [{ n: 1, musculos: ['pecho', 'triceps'] }, { n: 2, musculos: ['dorsal', 'biceps'] }]; assert(G.reorganizar(d, 1, [], ['pecho']).orden[0] === 2); assert(G.reorganizar(d, 1, [], []).orden[0] === 1);
});
for (const f of ['nutricion', 'recuperacion', 'progreso']) if (fs.existsSync(path.join(__dirname, 'u-' + f + '.js'))) require('./u-' + f)({ test, assert, json, R, M, G, CAT, dia });
let mal = 0; for (const [n, f] of tests) { try { f(); console.log('ok  ', n); } catch (e) { mal++; console.log('FAIL', n, '\n     ', String(e.message).slice(0, 600)); } }
console.log(`\n${tests.length - mal}/${tests.length} pruebas de unidad de la fase 7 pasan`); process.exit(mal ? 1 : 0);
