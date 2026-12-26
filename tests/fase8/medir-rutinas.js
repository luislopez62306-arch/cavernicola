// Medidas del generador sobre la rejilla completa de perfiles. Uso: node tests/fase8/medir-rutinas.js [raíz de otra versión] [semillas]
// Sirve para comparar antes y después de un cambio de reglas: node tests/fase8/medir-rutinas.js /ruta/a/la/fase7
const path = require('path'), R = path.resolve(process.argv[2] || path.join(__dirname, '../..')) + '/', P = require('../fase6b/perfiles');
const reg = require(R + 'tools/reglas.json'), cat = require(R + 'tools/ejercicios.json'), G = require(R + 'tools/generador.js')(cat, reg);
function medir(perfiles) {
  const st = {}, inc = (k, c, den = true) => { if (!den) return; st[k] = st[k] || [0, 0]; st[k][1]++; if (c) st[k][0]++; }, sum = {}, obj = {}, sobre = {}; let dif = 0, n = 0, alt = 0, altN = 0, min = 0;
  for (const p of perfiles) {
    const r = G.generar(p), d = {}, mins = r.dias.map(x => x.minutos); n++; r.dias.forEach(x => x.ejercicios.forEach(e => { const s = e.series + (e.extra || 0); G.ficha(e.id).g.forEach(m => { d[m] = (d[m] || 0) + s; }); altN++; if (e.alternativa === '—') alt++; }));
    r.presupuesto.forEach(b => { sum[b.m] = (sum[b.m] || 0) + b.directas; obj[b.m] = (obj[b.m] || 0) + b.objetivo; if (b.objetivo && b.directas > b.objetivo) sobre[b.m] = (sobre[b.m] || 0) + 1; });
    const mx = Math.max(...mins), mn = Math.min(...mins); if (mins.length > 1) dif += mx - mn; min += mins.reduce((a, b) => a + b, 0) / mins.length;
    const q = d.cuadriceps || 0, f = d.femoral || 0, varios = mins.length > 1;
    inc('femoral por debajo del 60 % de cuádriceps', f < q * .6, q >= 6); inc('femoral por debajo del 70 % de cuádriceps', f < q * .7, q >= 6); inc('cuádriceps por debajo del 70 % de femoral', q < f * .7, f >= 6);
    inc('sesión más larga > 1,6 × la más corta', mx > 1.6 * mn, varios); inc('más de 20 min entre la sesión más larga y la más corta', mx - mn > 20, varios);
    inc('dorsal por encima de su objetivo', r.presupuesto.some(b => b.m === 'dorsal' && b.directas > b.objetivo)); inc('dorsal más de 1,5 × pecho', (d.dorsal || 0) > (d.pecho || 0) * 1.5, (d.pecho || 0) >= 4);
    inc('sin hombro posterior', !r.dias.some(x => x.ejercicios.some(e => G.ficha(e.id).patron === 'elevacion-posterior'))); for (const m of ['femoral', 'biceps', 'triceps', 'pantorrilla', 'abs', 'hombro']) inc('sin ' + m, !d[m]);
    inc('sesión que pasa del tiempo elegido', mins.some(x => x > (p.minutos || 75))); inc('algún músculo por encima del máximo semanal', r.presupuesto.some(b => b.directas > reg.volumen.techo[r.nivel][b.m]));
  }
  return { perfiles: n, pct: Object.fromEntries(Object.entries(st).map(([k, [a, b]]) => [k, +(100 * a / b).toFixed(1)])), diferencia_media_min: +(dif / n).toFixed(1), minutos_medios: +(min / n).toFixed(1), sin_alternativa: +(100 * alt / altN).toFixed(1), volumen_sobre_objetivo: Object.fromEntries(Object.keys(obj).filter(m => obj[m]).map(m => [m, Math.round(100 * sum[m] / obj[m])])) };
}
if (require.main === module) {
  const todos = P.rejilla(reg), num = process.argv[3]; const v = P.variados(reg, cat, num ? +num : 2000, 11);
  for (const [n, l] of [['rejilla: masa, bajar y salud', todos.filter(p => ['masa', 'bajar', 'salud'].includes(p.objetivo))], ['rejilla: todos los objetivos', todos], ['perfiles variados', v]]) { const m = medir(l); console.log('== ' + n + ' (' + m.perfiles + ')'); Object.entries(m.pct).forEach(([k, x]) => console.log('  ' + k + ': ' + x + ' %')); console.log('  diferencia media entre sesiones: ' + m.diferencia_media_min + ' min · media por sesión: ' + m.minutos_medios + ' min · ejercicios sin alternativa: ' + m.sin_alternativa + ' %'); console.log('  series frente al objetivo: ' + Object.entries(m.volumen_sobre_objetivo).map(x => x.join(' ')).join(' %, ') + ' %'); }
}
module.exports = { medir };
