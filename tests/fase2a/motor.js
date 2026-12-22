// Pruebas del motor de entrenamiento (Node puro, sin navegador ni servidor). Datos ficticios.
const path = require('path'); const fs = require('fs');
const root = path.join(__dirname, '..', '..');
const tests = []; const test = (n, f) => tests.push([n, f]);
const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const igual = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), (m || '') + ' esperado ' + JSON.stringify(b) + ' y salió ' + JSON.stringify(a));
const M = () => require(path.join(root, 'tools', 'motor.js'))(JSON.parse(fs.readFileSync(path.join(root, 'tools', 'ejercicios.json'), 'utf8')));

let dia = 0;
const ses = (sets, extra = {}) => { dia++; return Object.assign({ ej: 'press-banca-inclinado', n: 'Press inclinado con barra a 30°', f: new Date(Date.UTC(2026, 0, dia * 3)).toISOString().slice(0, 10), b: 1, w: 3, d: 1, obj: '6–8', s: sets }, extra); };
const tres = (kg, r, rir) => [[kg, r, rir ?? null], [kg, r, rir ?? null], [kg, r, rir ?? null]];
const pedir = (m, entradas, extra = {}) => m.recomendar(Object.assign({ nombre: 'Press inclinado con barra a 30°', entradas, reps: '6–8', rir: '1–2', series: 3, nivel: 'intermedio', hoy: '2026-03-01' }, extra));

// ---------- catálogo e identificadores ----------
test('M1 todos los ejercicios del plan y del generador tienen identificador de catálogo, único y corto', () => {
  const m = M(), cat = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'ejercicios.json'), 'utf8'));
  const ids = cat.map(x => x.id); assert(new Set(ids).size === ids.length, 'identificadores repetidos'); assert(ids.every(i => /^[a-z0-9-]{2,32}$/.test(i)), 'formato');
  const tpl = fs.readFileSync(path.join(root, 'tools', 'forja.tpl.html'), 'utf8'), plan = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'plan-data.json'), 'utf8'));
  const nombres = new Set(); plan.dias.forEach(d => d.ex.forEach(x => { nombres.add(x[0]); if (x[8] && x[8] !== '—') nombres.add(x[8]); }));
  for (const mm of tpl.matchAll(/\['([^']+)','[^']+','[cai]','(?:[^'\\]|\\.)*','([^']+)'\]/g)) { nombres.add(mm[1]); nombres.add(mm[2]); }
  const php = fs.readFileSync(path.join(root, 'forja-app', 'src', 'generador.php'), 'utf8');
  for (const linea of php.split('\n')) { const f = linea.match(/^\s*\['((?:[^'\\]|\\.)*)', '[^']*', '[cai]', '(?:[^'\\]|\\.)*', '((?:[^'\\]|\\.)*)'\]/); if (f) { nombres.add(f[1]); nombres.add(f[2]); } }
  assert(nombres.size > 80, 'no se leyeron los nombres: ' + nombres.size);
  const faltan = [...nombres].filter(n => n.length > 1 && !m.ejercicio(n).conocido); assert(!faltan.length, 'sin catálogo: ' + faltan.join(' · '));
});
test('M2 los nombres antiguos o equivalentes comparten identificador y los desconocidos tienen uno estable', () => {
  const m = M();
  igual(m.ejercicio('Pushdown con cuerda').id, m.ejercicio('Pushdown de tríceps con cuerda').id);
  igual(m.ejercicio('Prensa de piernas, pies bajos').id, m.ejercicio('Prensa de piernas a 45°').id);
  const a = m.ejercicio('Press raro de mi gimnasio'); assert(!a.conocido && /^x-[a-z0-9-]{2,30}$/.test(a.id));
  igual(m.ejercicio('  press RARO de mi Gimnasio ').id, a.id, 'no es estable');
  assert(m.ejercicio('Press raro de mi gimnasio 2').id !== a.id);
});
test('M3 series directas e indirectas por músculo', () => {
  const m = M(); const s = m.musculos('Press plano con mancuernas', 'Pecho medio');
  igual(s.directos, ['pecho']); assert(s.indirectos.includes('triceps') && !s.indirectos.includes('pecho'));
  const q = m.musculos('Sentadilla libre profunda', 'Cuádriceps · glúteo'); igual(q.directos, ['cuadriceps', 'gluteo']); assert(!q.indirectos.includes('gluteo'), 'contado dos veces');
  const v = m.volumen([{ nombre: 'Press plano con mancuernas', musculo: 'Pecho medio', n: 3, hechas: 2 }, { nombre: 'Pushdown con cuerda', musculo: 'Tríceps', n: 4, hechas: 4 }]);
  const t = v.find(x => x.k === 'triceps'); igual([t.directas, t.hechas, t.indirectas, t.indirectasHechas], [4, 4, 3, 2]);
});

// ---------- entradas inválidas o incompletas ----------
test('M4 descarta cargas, repeticiones y RIR imposibles sin romperse', () => {
  const m = M();
  for (const malo of [{ kg: '-5', r: '8' }, { kg: '9999', r: '8' }, { kg: 'abc', r: '8' }, { kg: '60', r: '0' }, { kg: '60', r: '999' }, { kg: '60', r: '' }, {}, null, { kg: '', r: '8' }]) assert(m.serie(malo, 'barra') === null, 'aceptó ' + JSON.stringify(malo));
  igual(m.serie({ kg: '62,5', r: '8', rir: '2' }, 'barra'), [62.5, 8, 2]);
  igual(m.serie({ kg: '60', r: '8', rir: '15' }, 'barra'), [60, 8, null], 'RIR imposible se ignora');
  igual(m.serie({ kg: '', r: '12' }, 'corporal'), [0, 12, null], 'peso corporal sin lastre');
  igual(m.e1rm(0, 10), 0); igual(m.e1rm(100, 1), 100); assert(Math.abs(m.e1rm(80, 8) - 101.33) < 0.01); igual(m.e1rm(50, 40), m.e1rm(50, 15), 'sin tope de reps');
});
test('M5 sin historial no inventa una carga; con datos de otro bloque la estima y lo dice', () => {
  const m = M(); const r = pedir(m, []); igual([r.accion, r.kg], ['sin_datos', null]); assert(r.motivo.length > 20);
  const e = pedir(m, [], { anterior: { kg: 80, r: 8 } }); igual(e.accion, 'estimar'); assert(e.kg > 0 && e.kg < 80 && /estim/i.test(e.motivo), JSON.stringify(e));
  const p = pedir(m, [ses([[null, null, null]]), { ej: 'x', s: 'no' }]); igual(p.accion, 'sin_datos', 'datos basura');
});

// ---------- doble progresión ----------
test('M6 tope del rango en todas las series: subir un paso, con explicación', () => {
  const r = pedir(M(), [ses(tres(60, 8, 2))]); igual([r.accion, r.kg], ['subir', 62.5]); assert(/8/.test(r.motivo) && /60/.test(r.motivo), r.motivo); igual(r.confianza, 'baja');
});
test('M7 dentro del rango: mantener el peso y sumar una repetición', () => {
  const r = pedir(M(), [ses([[60, 7, 1], [60, 7, 1], [60, 6, 1]])]); igual([r.accion, r.kg, r.objetivoReps], ['mantener', 60, 7]);
});
test('M8 muy por debajo del rango, o dos sesiones seguidas por debajo: bajar, sin pasarse del 10 %', () => {
  const m = M(); const r = pedir(m, [ses(tres(100, 3, 0))]); assert(r.accion === 'bajar' && r.kg < 100 && r.kg >= 90, JSON.stringify(r));
  igual(pedir(m, [ses(tres(100, 5, 1))]).accion, 'mantener', 'una sola sesión algo baja no basta');
  igual(pedir(m, [ses(tres(100, 5, 0)), ses(tres(100, 5, 0))]).accion, 'bajar');
});
test('M9 series sin completar o al fallo cuando pedía margen: no subir', () => {
  const m = M();
  igual(pedir(m, [ses([[60, 8, 2]])]).accion, 'mantener', 'faltan series');
  igual(pedir(m, [ses(tres(60, 8, 0))], { rir: '2–3' }).accion, 'mantener', 'llegó sin margen');
});
test('M10 principiante frente a avanzado', () => {
  const m = M();
  const facil = [ses(tres(60, 7, 5))];
  igual(pedir(m, facil, { nivel: 'avanzado' }).accion, 'subir', 'sobraba mucho');
  igual(pedir(m, facil, { nivel: 'principiante' }).accion, 'mantener', 'principiante exige dos veces');
  igual(pedir(m, [ses(tres(60, 7, 5)), ses(tres(60, 7, 5))], { nivel: 'principiante' }).accion, 'subir');
  // un paso grande respecto a la carga (mancuernas ligeras) pide más repeticiones antes de subir
  const lat = { nombre: 'Elevaciones laterales con mancuernas', reps: '12–15', entradas: [ses(tres(8, 15, 1))], nivel: 'avanzado' };
  const r = pedir(m, lat.entradas, lat); igual(r.accion, 'mantener'); assert(r.objetivoReps > 15, JSON.stringify(r));
  igual(pedir(m, [ses(tres(8, 17, 1))], Object.assign({}, lat, { entradas: [ses(tres(8, 17, 1))] })).accion, 'subir');
});
test('M11 con molestia en el ejercicio no propone carga y manda parar y consultar', () => {
  const r = pedir(M(), [ses(tres(60, 8, 2))], { dolor: true }); igual([r.accion, r.kg], ['parar', null]);
  assert(/no lo hagas|no hagas|para/i.test(r.motivo) && /profesional/i.test(r.motivo), r.motivo); assert(!/aguanta|a pesar del dolor/i.test(r.motivo));
});
test('M12 cansado hoy: no sube; semana de descarga: igual o menos', () => {
  const m = M(), e = [ses(tres(60, 8, 2))];
  const c = pedir(m, e, { cansado: true }); igual([c.accion, c.kg], ['mantener', 60]);
  const d = pedir(m, e, { descarga: true }); assert(d.accion === 'descarga' && d.kg <= 60 && d.kg >= 52.5, JSON.stringify(d));
});
test('M13 las sesiones de descarga no cuentan para progresar', () => {
  const r = pedir(M(), [ses(tres(60, 8, 2)), ses(tres(50, 8, 4), { dl: 1 })]); igual([r.accion, r.kg], ['subir', 62.5]);
});
test('M14 ejercicios asistidos, con peso corporal y combinados', () => {
  const m = M(); const s = n => tres(20, 10, 2);
  const a = pedir(m, [ses(s())], { nombre: 'Dominadas neutras asistidas', reps: '8–10' }); assert(a.accion === 'subir' && a.kg < 20 && /ayuda/i.test(a.motivo), JSON.stringify(a));
  const c = pedir(m, [ses(tres(0, 15, 1))], { nombre: 'Elevación de piernas colgado', reps: '10–15' }); assert(c.accion !== 'bajar' && (c.kg === null || c.kg === 0), JSON.stringify(c));
  igual(pedir(m, [ses(tres(20, 15, 1))], { nombre: 'Superserie: curl en polea + extensión de tríceps en polea', reps: '12–15' }).accion, 'sin_carga');
});
test('M15 determinista y sin modificar lo que recibe', () => {
  const m = M(), e = [ses(tres(60, 8, 2))], antes = JSON.stringify(e);
  igual(pedir(m, e), pedir(m, e)); assert(JSON.stringify(e) === antes, 'modificó las entradas');
});

// ---------- estancamiento, récords, historial ----------
test('M16 estancamiento solo con varias sesiones comparables', () => {
  const m = M(); const s = (kg, r, x) => ses(tres(kg, r, 1), x);
  igual(m.estancamiento([s(60, 7), s(60, 7), s(60, 7)]).estado, 'sin_datos', 'tres no bastan');
  const est = m.estancamiento([s(60, 7), s(60, 7), s(60, 6), s(60, 7)]); igual(est.estado, 'estancado'); assert(est.consejo.length > 20);
  igual(m.estancamiento([s(60, 6), s(60, 7), s(60, 8), s(62.5, 7)]).estado, 'progresa');
  igual(m.estancamiento([s(60, 7), s(60, 7), s(60, 7, { dl: 1 }), s(60, 7, { c: 1 })]).estado, 'sin_datos', 'descarga y cansancio no comparan');
  igual(m.estancamiento([s(60, 7), s(60, 7), s(60, 7, { obj: '10–12' }), s(60, 7, { obj: '10–12' })]).estado, 'sin_datos', 'rangos distintos no comparan');
});
test('M17 historial de récords en orden, sin repetir marcas iguales', () => {
  const m = M(); const h = m.records([ses(tres(60, 6)), ses(tres(60, 8)), ses(tres(60, 8)), ses(tres(70, 5)), ses(tres(40, 5, 3), { dl: 1 })]);
  igual(h.map(x => [x.kg, x.r]), [[60, 6], [60, 8], [70, 5]]); assert(h[0].inicial && h.every(x => x.f && x.e1rm > 0));
});
test('M18 el historial se deriva de las series, conserva el ejercicio de cada serie y sobrevive a un cambio de rutina', () => {
  const m = M();
  const hueco = (nombre, sets) => ({ w: 2, d: 1, i: 0, b: 1, nombre, musculo: 'Pecho', reps: '6–8', rir: '1', descarga: false, sets });
  const press = { kg: '60', r: '8', ok: true, f: '2026-02-02', ej: m.ejercicio('Press inclinado con barra a 30°').id };
  const h = m.entradas([hueco('Aperturas en peck deck', [press, { kg: '30', r: '12', ok: true, f: '2026-02-02', ej: m.ejercicio('Aperturas en peck deck').id }, { kg: '80', r: '8', ok: false }])]);
  const v = Object.values(h); igual(v.length, 2); assert(v.find(e => e.ej === press.ej).n === 'Press inclinado con barra a 30°', 'se atribuyó al ejercicio nuevo');
  assert(v.every(e => e.s.length === 1), 'contó una serie sin marcar');
  const archivado = m.archivar(h, 'abc'); const viejo = m.entradas([hueco('Press plano con mancuernas', [{ kg: '20', r: '8', ok: true }])]);
  assert(Object.keys(viejo)[0].includes('|A1.2|'), 'clave sin fecha'); assert(Object.keys(m.archivar(viejo, 'abc'))[0].includes('|Labc.2|'), 'al archivar debe quedar única');
  igual(Object.keys(archivado).sort(), Object.keys(h).sort(), 'las fechadas no cambian de clave');
});

// ---------- recuperación y descarga ----------
test('M19 la recuperación es una estimación y sin datos no se inventa', () => {
  const m = M(); const v = m.recuperacion({ hoy: '2026-03-01', checkins: {}, historial: {} });
  igual(v.nivel, 'sin_datos'); assert(/estimaci/i.test(v.aviso) && /no es una medici/i.test(v.aviso));
  const mala = m.recuperacion({ hoy: '2026-03-01', checkins: { '2026-02-28': { s: 'mal', g: 'mucho', c: 'alto' } }, historial: {} });
  igual(mala.nivel, 'baja'); assert(mala.senales.length >= 3);
  igual(m.recuperacion({ hoy: '2026-03-01', checkins: { '2026-02-28': { s: 'bien', g: 'no', c: 'bajo' } }, historial: {} }).nivel, 'buena');
  igual(m.recuperacion({ hoy: '2026-03-01', checkins: { '2025-12-01': { s: 'mal', g: 'mucho', c: 'alto' } }, historial: {} }).nivel, 'sin_datos', 'respuestas viejas');
  igual(m.recuperacion({ hoy: '2026-03-01', checkins: { '2026-02-28': { s: '<x>', g: 9 } }, historial: {} }).nivel, 'sin_datos', 'valores inválidos');
});
test('M20 la descarga solo se sugiere con dos señales, más exigente para principiantes', () => {
  const m = M(); const mala = { '2026-02-27': { s: 'mal', g: 'mucho', c: 'alto' }, '2026-02-28': { s: 'mal', g: 'mucho', c: 'alto' } };
  const caida = {}; ['press-a', 'press-b'].forEach(ej => [[100, 8], [90, 6]].forEach(([kg, r], i) => { caida[ej + '|2026-02-2' + i + '|1'] = ses(tres(kg, r), { ej, f: '2026-02-2' + i }); }));
  const base = { hoy: '2026-03-01', historial: {}, checkins: {}, nivel: 'intermedio' };
  igual(m.descarga(base).recomendar, false);
  igual(m.descarga(Object.assign({}, base, { checkins: mala })).recomendar, false, 'una sola señal');
  const dos = m.descarga(Object.assign({}, base, { checkins: mala, historial: caida })); igual(dos.recomendar, true); assert(dos.motivos.length >= 2 && /no (se aplica|cambia)/i.test(dos.texto), dos.texto);
  igual(m.descarga(Object.assign({}, base, { checkins: mala, historial: caida, yaEnDescarga: true })).recomendar, false);
  igual(m.descarga(Object.assign({}, base, { checkins: mala, historial: caida, rechazada: '2026-02-28' })).recomendar, false, 'se rechazó ayer');
  igual(m.descarga(Object.assign({}, base, { checkins: mala, historial: caida, nivel: 'principiante' })).recomendar, false, 'al principiante se le exige más');
});
test('M21 equipamiento: avisa y propone otro ejercicio del mismo músculo que sí se puede hacer', () => {
  const m = M(); assert(m.disponible('Press plano con mancuernas', ['mancuernas'])); assert(!m.disponible('Press inclinado con barra a 30°', ['mancuernas']));
  assert(m.disponible('Elevación de piernas colgado', []), 'el peso corporal siempre');
  const s = m.sustituto('Press inclinado con barra a 30°', 'Pecho superior', ['mancuernas']); assert(s && m.disponible(s, ['mancuernas']) && m.musculos(s, '').directos.includes('pecho'), String(s));
  igual(m.sustituto('Press plano con mancuernas', 'Pecho', ['mancuernas']), null, 'si se puede hacer no propone nada');
  assert(m.disponible('Press raro de mi gimnasio', []), 'de lo desconocido no se sabe: no se descarta');
});
test('M22 adherencia: semanas con entrenamiento y días por semana', () => {
  const m = M(); const h = {}; ['2026-02-02', '2026-02-04', '2026-02-11', '2026-02-23', '2026-02-25'].forEach((f, i) => { h['a|' + f + '|1'] = ses(tres(50, 8), { f }); });
  const a = m.adherencia(h, { hoy: '2026-02-26', dias: 4 });
  igual(a.semanas.map(x => x.dias), [2, 1, 0, 2]); igual(a.racha, 1); igual(a.porcentaje, Math.round(5 / 16 * 100));
  igual(m.adherencia({}, { hoy: '2026-02-26', dias: 4 }).porcentaje, null);
});
test('M23 informe para el coach IA: sin datos personales ni de salud si no se autorizan', () => {
  const m = M(); const h = { 'a|2026-02-02|1': ses(tres(60, 8), { f: '2026-02-02' }) };
  const j = JSON.stringify(m.informe({ hoy: '2026-02-26', historial: h, nivel: 'intermedio', dias: 4, checkins: { '2026-02-25': { s: 'mal' } }, conSalud: false, notas: 'me llamo X' }));
  assert(!/me llamo|"s":"mal"|recuperacion":\{"nivel":"(baja|media|buena)/.test(j), j.slice(0, 300)); assert(/"version":1/.test(j) && /limitaciones/.test(j));
});

test('M24 quien llega al tope del rango no está estancado: le toca subir', () => {
  const m = M(), s = r => ses(tres(60, r, 2), { np: 3 });
  igual(m.estancamiento([s(8), s(8), s(8), s(8)]).estado, 'progresa', 'tope del rango 6–8');
  igual(m.estancamiento([s(8), s(8), s(8), ses([[60, 8, 2]], { np: 3 })]).estado, 'estancado', 'una sola serie de tres no es completar el rango');
  igual(m.estancamiento([s(7), s(7), s(7), s(7)]).estado, 'estancado');
});

test('M25 una serie de 0 kg en un ejercicio con peso no cuenta; en uno corporal sí', () => {
  const m = M(), s = sets => ses(sets, { np: 3 });
  const rec = m.records([s([[0, 8, null], [42.5, 8, null]])]); igual(rec[0].kg, 42.5);
  igual(pedir(m, [s(tres(0, 8))]).accion, 'sin_datos', 'sin peso no hay progresión de carga');
  igual(m.records([s(tres(0, 8))]).length, 0);
  const d = [ses(tres(0, 8), { ej: m.ejercicio('Dominadas lastradas').id, n: 'Dominadas lastradas' })]; assert(m.ejercicio('Dominadas lastradas').carga === 'corporal', 'catálogo'); igual(m.records(d).length, 1, 'corporal');
});

(async () => {
  const solo = process.env.SOLO || ''; let mal = 0, total = 0;
  for (const [n, f] of tests) { if (solo && !new RegExp('^(' + solo + ')').test(n)) continue; total++; try { await f(); console.log('ok   ' + n); } catch (e) { mal++; console.log('FAIL ' + n + '  ·  ' + String(e.message).slice(0, 300)); } }
  if (total) console.log(`\n${total - mal}/${total} pruebas del motor pasan`);
  process.exit(mal ? 1 : 0);
})();
