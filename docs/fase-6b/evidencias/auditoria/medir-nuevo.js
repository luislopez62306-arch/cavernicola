// Mide el generador nuevo con los mismos criterios. Uso: node medir-nuevo.js [raíz del repositorio]
const T = require('path').resolve(process.argv[2] || __dirname + '/../../../..') + '/tools/', cat = require(T + 'ejercicios.json'), G = require(T + 'generador.js')(cat, require(T + 'reglas.json'), require(T + 'programas.json')), M = require(T + 'motor.js')(cat);
const EQ = { gimnasio: null, mancuernas: ['mancuernas'], 'mancuernas y banco': ['mancuernas', 'banco'], 'barra y mancuernas': ['barra', 'mancuernas', 'banco'], 'solo cuerpo': [], 'polea y mancuernas': ['polea', 'mancuernas', 'banco'] };
for (const [n, equipo] of Object.entries(EQ)) {
  const c = { rutinas: 0, 'ejercicios imposibles': 0, 'alternativas imposibles': 0, 'no pasa la validación (volumen, equilibrio, equipo, repetidos, nivel)': 0, 'técnicas sin pedirlas': 0, 'sesión más larga que el tiempo sin avisar': 0, 'con avisos de recorte o músculo corto': 0, 'espalda por debajo del 70 % del pecho': 0, 'glúteo > 20 directas': 0, 'días de menos': 0 }; let max = 0;
  for (const nivel of ['principiante', 'intermedio', 'avanzado']) for (const dias of [2, 3, 4, 5, 6]) for (const objetivo of ['masa', 'bajar', 'fuerza', 'salud']) for (const prioridades of [[], ['pecho'], ['gluteo'], ['dorsal', 'hombro']]) for (const minutos of [45, 75]) {
    const o = Object.assign({ nivel, dias, objetivo, prioridades, minutos }, equipo ? { equipo: ['detalle', ...equipo] } : {}), r = G.generar(o), p = G.perfil(o); c.rutinas++;
    const v = G.validar(r, o), v2 = M.volumen(r.dias.flatMap(d => d.ejercicios.map(e => ({ nombre: e.nombre, musculo: e.musculo, n: e.series }))));
    for (const d of r.dias) { max = Math.max(max, d.minutos); if (d.minutos > minutos * 1.1 && !(r.avisos || []).length) c['sesión más larga que el tiempo sin avisar']++;
      for (const e of d.ejercicios) { const x = M.porId(M.ejercicio(e.nombre).id); if (!G.disponible(x, p.equipo)) c['ejercicios imposibles']++; const a = e.alternativa && e.alternativa !== '—' ? M.porId(M.ejercicio(e.alternativa).id) : null; if (a && !G.disponible(a, p.equipo)) c['alternativas imposibles']++; if (e.tech) c['técnicas sin pedirlas']++; } }
    if (v.length) c['no pasa la validación (volumen, equilibrio, equipo, repetidos, nivel)']++; if ((r.avisos || []).length) c['con avisos de recorte o músculo corto']++;
    const q = n => { const z = v2.find(z => z.label === n); return z ? z.directas : 0; };
    if (q('Dorsal') < 0.7 * q('Pecho')) c['espalda por debajo del 70 % del pecho']++; if (q('Glúteo') > 20) c['glúteo > 20 directas']++; if (r.dias.length < dias) c['días de menos']++;
  }
  console.log(n, JSON.stringify(c), 'minutos máximos', max);
}
