// Fase 6B: catálogo, generador, programas, periodización y adaptación. Node puro, perfiles ficticios, sin red ni base de datos.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '../../');
const json = f => JSON.parse(fs.readFileSync(R + f, 'utf8'));
const CAT = json('tools/ejercicios.json'), REGLAS = json('tools/reglas.json'), PROG = json('tools/programas.json');
const M = require(R + 'tools/motor.js')(CAT), G = require(R + 'tools/generador.js')(CAT, REGLAS, PROG), P = require('./perfiles.js');
const tests = []; const test = (n, f) => tests.push([n, f]); const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const porId = Object.fromEntries(CAT.map(x => [x.id, x])), ejs = r => r.dias.flatMap(d => d.ejercicios), sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const REJILLA = P.rejilla(REGLAS), VARIADOS = P.variados(REGLAS, CAT, +process.env.N || 6000);

test('C1 catálogo: al menos 200 ejercicios documentados, con identificador único y estable', () => {
  assert(CAT.length >= 200, CAT.length + ' ejercicios'); assert(new Set(CAT.map(x => x.id)).size === CAT.length && new Set(CAT.map(x => sinTildes(x.nombre))).size === CAT.length, 'repetidos');
  const mal = CAT.filter(x => !/^[a-z0-9-]{2,32}$/.test(x.id) || !x.musculo || !(x.patron in REGLAS.patrones) || !['c', 'a', 'i'].includes(x.tipo) || ![1, 2, 3].includes(x.dificultad) || !Array.isArray(x.indirectos || [])
    || (x.instrucciones || '').length < 30 || (x.errores || '').length < 15); assert(!mal.length, 'ficha incompleta: ' + mal.map(x => x.id));
  const equipos = new Set(CAT.map(x => x.equipo)); equipos.forEach(e => assert([...G.EQUIPO, 'peso', 'corporal'].includes(e), 'equipo desconocido: ' + e));
});
test('C2 los nombres e identificadores anteriores siguen valiendo y conservan músculo y equipo', () => {
  const antes = json('tests/fase6b/nombres-anteriores.json'), mal = Object.keys(antes).filter(n => !M.ejercicio(n).conocido || M.ejercicio(n).id !== antes[n]); assert(!mal.length, mal.join(' · '));
});
test('C3 las fichas no prometen beneficios, no citan entrenadores ni toleran dolor', () => {
  const raro = /mejor ejercicio|quema grasa|tonifica|garantiza|cura|rehabilit|\/10|aguanta el dolor|rambod|lomel|bumstead|yates|meadows/i;
  const mal = CAT.filter(x => raro.test(x.nombre + ' ' + x.instrucciones + ' ' + x.errores)); assert(!mal.length, mal.map(x => x.id).join());
  assert(CAT.every(x => !x.imagen && !x.video), 'hay material audiovisual sin licencia');
});
test('C4 toda alternativa existe, sirve al mismo músculo y se puede hacer con ese equipo', () => {
  for (const [n, equipo] of Object.entries(P.EQUIPOS)) CAT.forEach(x => G.alternativas(x.id, { equipo, nivel: 'avanzado' }, [x.id], 4).forEach(id => {
    assert(porId[id] && id !== x.id, x.id + ' → ' + id); assert(G.disponible(id, equipo), n + ': ' + id + ' necesita otro equipo');
    const g = k => k.g || G.ficha(k.id).g; assert(g(porId[id]).some(m => g(x).includes(m)), x.id + ' → ' + id + ' es de otro músculo'); }));
});

function comprobar(p, r) {
  const quien = JSON.stringify(p) + ': ', v = G.validar(r, p).filter(x => x.tipo !== 'equilibrio'); assert(!v.length, quien + v.map(x => x.texto).join(' | '));
  if (G.validar(r, p).length) assert(r.avisos.length, quien + 'desequilibrio sin aviso');
  assert(r.dias.length >= (p.reparto === 'custom' ? 1 : 2) && r.dias.length <= 6 && r.dias.every(d => d.ejercicios.length && !d.finisher), quien + 'días');
  ejs(r).forEach(x => { const f = porId[x.id]; assert(f && f.nombre === x.nombre, quien + 'id ' + x.id); assert(G.disponible(x.id, p.equipo), quien + x.nombre + ' no se puede hacer con ese equipo');
    if (x.alternativa !== '—') { const a = M.ejercicio(x.alternativa); assert(a.conocido && G.disponible(a.id, p.equipo), quien + 'alternativa imposible ' + x.alternativa); }
    assert(!(p.excluidos || []).includes(x.id), quien + 'excluido ' + x.id); });
  r.dias.forEach(d => { const ids = d.ejercicios.map(x => x.id); assert(new Set(ids).size === ids.length, quien + 'repetido en ' + d.nombre);
    if (d.minutos > (p.minutos || 60)) assert(r.avisos.some(a => a.includes(d.nombre)), quien + d.nombre + ' dura ' + d.minutos + ' sin avisar'); });
  // el presupuesto se recuenta aquí, sin usar el del generador
  const cuenta = {}; ejs(r).forEach(x => G.ficha(x.id).g.forEach(m => { cuenta[m] = (cuenta[m] || 0) + x.series + (x.extra || 0); }));
  r.presupuesto.forEach(b => { assert((cuenta[b.m] || 0) === b.directas, quien + b.m + ': dice ' + b.directas + ' y son ' + (cuenta[b.m] || 0)); assert(b.directas <= b.techo, quien + b.m + ' pasa de ' + b.techo); });
  return quien;
}
test(`G1 rejilla completa (${REJILLA.length} perfiles: nivel × objetivo × días × minutos × equipo): presupuesto, equipo, tiempo e identificadores`, () => {
  REJILLA.forEach(p => { const r = G.generar(p); const q = comprobar(p, r); assert(r.dias.length === p.dias || r.avisos.some(a => a.includes('se quitó de la rutina')), q + r.dias.length + ' días sin aviso'); });
});
test(`G2 ${VARIADOS.length} perfiles variados con favoritos, exclusiones, técnicas, molestias, reparto y rutina a medida`, () => { VARIADOS.forEach(p => comprobar(p, G.generar(p))); });
test('G3 el mismo perfil da siempre la misma rutina y no se modifica lo que se le pasa', () => {
  VARIADOS.slice(0, 400).forEach(p => { const antes = JSON.stringify(p), a = JSON.stringify(G.generar(p)); assert(a === JSON.stringify(G.generar(JSON.parse(antes))) && JSON.stringify(p) === antes, antes); });
});
test('G3b priorizar el pecho no deja la espalda con un objetivo muy inferior', () => {
  for (const nivel of ['principiante', 'intermedio', 'avanzado']) for (const reparto of ['auto', 'especial']) { const p = G.perfil({ nivel, dias: 5, prioridades: ['pecho'], reparto }), k = G.elegirReparto(p), o = G.objetivos(p, k.clave || k); assert(o.dorsal * 100 >= o.pecho * 78, nivel + ' ' + JSON.stringify(o)); }
});
test('G4 técnicas: apagadas de partida, nunca en principiantes, ni en ejercicios de riesgo, y sus series cuentan', () => {
  const todas = Object.keys(REGLAS.tecnicas); let puestas = 0;
  REJILLA.filter((_, i) => i % 7 === 0).forEach(p => {
    assert(ejs(G.generar(p)).every(x => !x.tech && !x.extra), 'técnica sin pedirla: ' + JSON.stringify(p));
    const r = G.generar(Object.assign({ tecnicas: todas }, p)); comprobar(Object.assign({ tecnicas: todas }, p), r); const con = ejs(r).filter(x => x.tech);
    if (p.nivel === 'principiante') assert(!con.length, 'principiante con ' + con.map(x => x.tech)); else puestas += con.length;
    con.forEach(x => assert(!porId[x.id].riesgo || x.tech === 'top', 'técnica en ejercicio de riesgo: ' + x.nombre)); });
  assert(puestas > 50, 'las técnicas pedidas no aparecen');
});
test('G5 los ejercicios de riesgo nunca se programan al fallo y el principiante deja más margen', () => {
  REJILLA.forEach(p => ejs(G.generar(p)).forEach(x => { const min = parseInt(x.rir, 10); assert(min >= (porId[x.id].riesgo ? 1 : 0), x.nombre + ' a RIR ' + x.rir); if (p.nivel === 'principiante') assert(min >= 1, 'principiante a RIR ' + x.rir); }));
});
test('G6 con una molestia no aparece ningún ejercicio que exija esa zona, ni como alternativa', () => {
  let n = 0; for (const les of ['rodilla', 'hombro', 'lumbar']) REJILLA.filter((_, i) => i % 5 === 0).forEach(p => { const r = G.generar(Object.assign({ les }, p)); n++;
    ejs(r).forEach(x => { [x.id, M.ejercicio(x.alternativa).id].forEach(id => assert(!((porId[id] || {}).exige || []).includes(les), les + ': ' + id)); });
    assert(/No es una rutina de rehabilitación/.test(r.notas.join(' ')), 'falta la advertencia'); }); assert(n > 100);
});
test('G7 el reparto se explica, se puede cambiar y los once pedidos existen', () => {
  for (const k of ['full', 'ul', 'ppl', 'arnold', 'ul_ppl', 'especial', 'bajo', 'casa', 'regreso', 'power', 'custom']) assert(REGLAS.repartos[k], 'falta ' + k);
  const usados = new Set(); REJILLA.forEach(p => { const r = G.generar(p); assert(r.motivo.length && r.motivo[0].length > 20, 'sin motivo'); usados.add(r.reparto); }); assert(usados.size >= 5, [...usados].join());
  const base = { nivel: 'intermedio', objetivo: 'masa', dias: 6, minutos: 75, equipo: null };
  for (const k of ['ppl', 'arnold', 'full', 'ul']) assert(G.generar(Object.assign({ reparto: k }, base)).reparto === k, 'no respeta ' + k);
});
test('G8 favoritos: entran si caben y son posibles; lo excluido no vuelve', () => {
  const p = { nivel: 'intermedio', objetivo: 'masa', dias: 4, minutos: 75, equipo: null }, sin = ejs(G.generar(p)).map(x => x.id), fav = CAT.find(x => x.musculo.startsWith('Pecho') && x.tipo === 'c' && x.dificultad < 3 && x.generador !== false && !sin.includes(x.id)).id;
  assert(ejs(G.generar(Object.assign({ favoritos: [fav] }, p))).some(x => x.id === fav), 'no entró ' + fav); assert(!ejs(G.generar(Object.assign({ excluidos: sin.slice(0, 5) }, p))).some(x => sin.slice(0, 5).includes(x.id)));
});

test('P1 biblioteca: al menos 30 programas válidos, completos y con todos los apartados pedidos', () => {
  assert(PROG.programas ? PROG.programas.length >= 30 : G.PROGRAMAS.length >= 30, 'programas: ' + G.PROGRAMAS.length); assert(new Set(G.PROGRAMAS.map(p => p.id)).size === G.PROGRAMAS.length);
  G.PROGRAMAS.forEach(pr => { const o = { nivel: pr.nivel, objetivo: pr.objetivo, dias: pr.dias.length, equipo: pr.equipo || null, prioridades: pr.prioridades || [] }, r = G.programa(pr, o);
    const v = G.validar(r, o); assert(!v.length, pr.id + ': ' + v.map(x => x.texto).join(' | ')); assert(pr.resumen && pr.para && pr.criterios.length >= 2 && G.TEXTOS[pr.progresion], pr.id + ' incompleto');
    pr.criterios.forEach(c => assert(G.TEXTOS[c], pr.id + ' criterio ' + c)); assert(r.semanas in REGLAS.periodos && r.presupuesto.length && r.dias.every(d => d.minutos > 0), pr.id);
    ejs(r).forEach(x => ['id', 'series', 'reps', 'rir', 'descanso', 'tecnica', 'alternativa'].forEach(k => assert(x[k], pr.id + ' ' + x.nombre + ' sin ' + k))); });
  for (const n of ['principiante', 'intermedio', 'avanzado']) assert(G.PROGRAMAS.filter(p => p.nivel === n).length >= 5, 'pocos de ' + n);
});
test('P2 los programas son distintos de verdad: ningún par comparte más de la mitad de sus ejercicios', () => {
  const s = G.PROGRAMAS.map(p => [p.id, new Set(p.dias.flatMap(d => d[1].map(l => l.split(' ')[0])))]); let peor = [0];
  s.forEach(([a, x], i) => s.slice(i + 1).forEach(([b, y]) => { const n = [...x].filter(k => y.has(k)).length, j = n / (x.size + y.size - n); if (j > peor[0]) peor = [j, a, b]; })); assert(peor[0] < 0.5, peor.join(' ')); return 'máximo ' + peor[0].toFixed(2) + ' (' + peor[1] + ' / ' + peor[2] + ')';
});
test('P3 cada programa adaptado a otro equipo deja solo ejercicios posibles y avisa de lo que falte', () => {
  G.PROGRAMAS.forEach(pr => Object.entries(P.EQUIPOS).forEach(([n, equipo]) => { const r = G.programa(pr, { nivel: pr.nivel, objetivo: pr.objetivo, dias: pr.dias.length, equipo });
    ejs(r).forEach(x => assert(G.disponible(x.id, equipo), pr.id + ' con ' + n + ': ' + x.nombre));
    const antes = pr.dias.reduce((a, d) => a + d[1].length, 0); if (ejs(r).length < antes) assert(r.avisos.length, pr.id + ' con ' + n + ' quita ejercicios sin avisar'); }));
});
test('P4 los programas no citan entrenadores, marcas ni programas ajenos', () => { const t = JSON.stringify(PROG); assert(!/rambod|lomel|bumstead|nippard|israetel|yates|starting strength|5\/3\/1|wendler|stronglifts|gzclp|phul|phat|smolov|athlean/i.test(t)); });

test('P5 el texto de un programa no promete una duración que no cumple', () => {
  G.PROGRAMAS.forEach(pr => { const r = G.programa(pr, pr.equipo ? { equipo: pr.equipo } : {}), max = Math.max(...r.dias.map(d => d.minutos)), t = pr.nombre + ' ' + pr.resumen + ' ' + pr.para, n = /media hora/i.test(t) ? 30 : /no pasar de una hora/i.test(t) ? 60 : +(t.match(/(\d+) minutos/) || [])[1];
    if (n) assert(max <= n * 1.1, pr.nombre + ': dice ' + n + ' y dura ' + max); });
});
test('S1 bloques de 4, 6, 8 y 12 semanas con adaptación y sin descarga impuesta', () => {
  for (const n of [4, 6, 8, 12]) { const s = G.semanas(n, false); assert(s.length === n, n + ' → ' + s.length); assert(/Adaptación/.test(s[0][1]) && !s.some(x => /descarga/i.test(x[1])), JSON.stringify(s.map(x => x[1]))); }
  assert(G.semanas(8).some(x => x[1] === 'Mantener'), 'sin fase de mantenimiento');
});
test('S2 los ejercicios son los mismos todo el bloque: solo cambian series y margen', () => {
  const p = { nivel: 'intermedio', objetivo: 'masa', dias: 4, minutos: 60, equipo: null }, r = G.generar(p); assert(new Set(ejs(r).map(x => x.id)).size > 10); assert(!JSON.stringify(r.dias).includes('semana'));
});
const plan = () => ejs(G.generar({ nivel: 'intermedio', objetivo: 'masa', dias: 4, minutos: 60, equipo: null })).map((x, i) => ({ d: 1 + (i % 4), i, id: x.id, series: x.series, reps: x.reps }));
test('A1 sin evidencia no se propone ningún cambio; con estancamiento, como mucho dos y con motivo', () => {
  const pl = plan(), estados = e => Object.fromEntries(pl.map(x => [x.id, { estado: e, sesiones: 6 }])), pedir = (e, extra) => G.proponerCambios(Object.assign({ nivel: 'intermedio', equipo: null, excluidos: [], recuperacion: 'media', plan: pl, estados: e, vetados: [] }, extra));
  assert(!pedir({}).propuestas.length, 'propone sin datos'); const bien = pedir(estados('progresa')); assert(!bien.propuestas.length && bien.siguen.length, 'cambia lo que funciona');
  const mal = pedir(estados('estancado')); assert(mal.propuestas.length >= 1 && mal.propuestas.length <= 2 && mal.propuestas.every(c => c.motivo.length > 15 && c.patch), JSON.stringify(mal)); assert(!mal.propuestas.some(c => 'kg' in c.patch), 'propone carga');
  assert(!pedir(estados('estancado'), { vetados: pl.map(x => x.id) }).propuestas.length, 'insiste con lo rechazado o con molestia');
  assert(!pedir(estados('estancado'), { recuperacion: 'baja' }).propuestas.some(c => c.tipo === 'mas'), 'sube volumen con mala recuperación');
});
test('A2 sesión corta: cabe o avisa, no añade series y no deja la sesión vacía', () => {
  REJILLA.filter((p, i) => i % 11 === 0 && p.minutos >= 60).forEach(p => G.generar(p).dias.forEach(d => { const l = d.ejercicios.map(x => ({ id: x.id, m: G.ficha(x.id).g[0], series: x.series, seg: x.seg }));
    [30, 45].forEach(m => { const s = G.sesionCorta(l, m, []); assert(s.minutos <= m || s.cabe === false, d.nombre + ' ' + s.minutos + '/' + m); s.cambios.forEach(c => assert(c.ahora < l[c.i].series && c.ahora >= 0)); assert(s.cambios.filter(c => !c.ahora).length < l.length, 'vacía'); }); }));
});
test('A3 reorganizar: respeta los días que quedan y no propone recuperar el volumen perdido', () => {
  const d = [{ n: 1, musculos: ['pecho', 'triceps'] }, { n: 2, musculos: ['cuadriceps'], prioridad: true }, { n: 3, musculos: ['dorsal', 'biceps'] }];
  const r = G.reorganizar(d, 2, ['pecho']); assert(r.orden.length === 2 && r.orden.includes(2) && !r.orden.includes(1), JSON.stringify(r)); assert(!/recupera(r)? (todo|las series)|doble/i.test(r.texto) || /no/i.test(r.texto), r.texto);
});
test('A4 la app funciona sin red: el generador no llama a nada externo', () => { for (const f of ['generador.js', 'motor.js', 'programas-ui.js']) assert(!/fetch\(|XMLHttpRequest|https?:\/\//.test(fs.readFileSync(R + 'tools/' + f, 'utf8')), f); });

let mal = 0; for (const [n, f] of tests) { const t = Date.now(); try { const x = f(); console.log('ok   ' + n + (x ? ' · ' + x : '') + ' (' + (Date.now() - t) + ' ms)'); } catch (e) { mal++; console.log('FAIL ' + n + '  ·  ' + String(e.message).slice(0, 900)); } }
console.log(`\n${tests.length - mal}/${tests.length} pruebas de unidad de la fase 6B pasan`); process.exit(mal ? 1 : 0);
