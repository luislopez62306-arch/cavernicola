// Fase 3 · reglas puras (Node y PHP de consola, sin navegador). Datos ficticios.
const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..', '..');
const tests = []; const test = (n, f) => tests.push([n, f]);
const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const leer = f => fs.readFileSync(path.join(root, f), 'utf8');
const casos = JSON.parse(leer('tests/fase3/casos-dolor.json'));
const php = (codigo, args = []) => JSON.parse(execFileSync('php', ['-r', codigo, '--', JSON.stringify(args)], { maxBuffer: 1 << 26 }).toString());
const APP = root + '/forja-app';
const phpF = (fuente, expr, args) => php(`require '${APP}/src/${fuente}'; $a = json_decode($argv[1], true); echo json_encode(${expr}, JSON_UNESCAPED_UNICODE);`, args);
const J = () => require(path.join(root, 'tools', 'seguridad.js'))(JSON.parse(leer('tools/seguridad.json')));

test('P1 el filtro de tolerancia al dolor coincide en JavaScript y en PHP, y no toca las frases seguras', () => {
  const S = J(); const todos = [...casos.inseguros, ...casos.seguros, S.REGLA];
  const enPhp = phpF('texto_seguro.php', 'array_map("texto_seguro", $a[0])', [todos]);
  todos.forEach((t, i) => {
    const js = S.texto(t); assert(js === enPhp[i], `difieren en «${t}»: JS=${js} PHP=${enPhp[i]}`);
    if (casos.inseguros.includes(t)) assert(js === S.REGLA, 'no se filtró: ' + t); else assert(js === t, 'se alteró una frase segura: ' + t + ' → ' + js);
  });
  const mezcla = 'Cambié los ejercicios. Si el dolor pasa de 3/10, usa la alternativa; si persiste, consulta. Buen entreno.';
  assert(S.texto(mezcla) === 'Cambié los ejercicios. ' + S.REGLA + ' Buen entreno.', S.texto(mezcla));
  assert(!/3\/10/.test(S.texto(mezcla)) && JSON.parse(leer('forja-app/data/seguridad.json')).regla_dolor === S.REGLA, 'la copia de PHP no sale de la misma fuente');
});
const PARAMS = []; for (const dias of [3, 4, 5, 6]) for (const nivel of ['principiante', 'intermedio', 'avanzado']) for (const prio of ['pecho', 'espalda', 'hombro', 'cuadriceps', 'femoral', 'brazos']) for (const les of ['ninguna', 'rodilla', 'hombro', 'lumbar']) PARAMS.push({ dias, nivel, prio, les });
test('P2 el generador del servidor no tolera dolor y, con molestia, no vuelve a meter el ejercicio retirado (288 combinaciones)', () => {
  const S = J();
  const { rutinas, swap } = phpF('generador.php', '["rutinas" => array_map("generar_rutina_reglas", $a[0]), "swap" => SWAP]', [PARAMS]);
  const fallos = [];
  rutinas.forEach((r, i) => {
    const p = PARAMS[i], quien = `${p.dias}d ${p.nivel} ${p.prio} ${p.les}`; const textos = JSON.stringify(r);
    if (/3\/10|sobre 10/.test(textos)) fallos.push(quien + ': tolerancia numérica');
    r.notas.forEach(n => { if (S.texto(n) !== n) fallos.push(quien + ': ' + n); });
    if (p.les === 'ninguna') return;
    if (!r.notas.join(' ').includes(S.REGLA)) fallos.push(quien + ': falta la regla de dolor');
    const fuera = Object.keys(swap[p.les]);
    r.dias.forEach(d => { d.ejercicios.forEach(e => fuera.forEach(x => { if (e.nombre === x || e.alternativa === x) fallos.push(quien + ': reaparece ' + x); })); fuera.forEach(x => { if (d.finisher.startsWith(x)) fallos.push(quien + ': finisher con ' + x); }); });
    const zona = { rodilla: ['cuadriceps'], hombro: ['hombro', 'pecho'], lumbar: ['femoral'] }[p.les];
    if (zona.includes(p.prio) && r.dias.some(d => d.finisher)) fallos.push(quien + ': finisher de 7 series sobre la zona con molestia');
  });
  assert(!fallos.length, fallos.length + ' fallos, p. ej. ' + [...new Set(fallos)].slice(0, 3).join(' · '));
});
test('P3 el coach de rutinas no pide tolerar dolor y filtra lo que devuelva el modelo', () => {
  const src = leer('forja-app/src/ia.php');
  assert(!/3\/10|pasa de 3/.test(src), 'sigue la regla 3/10 en el prompt');
  assert(src.includes('REGLA_DOLOR') && src.includes('rutina_segura('), 'no usa la regla única ni filtra la salida');
});
test('P4 ningún texto que se publica conserva el umbral de dolor', () => {
  const malos = ['tools/forja.tpl.html', 'tools/motor.js', 'tools/motor-ui.js', 'forja-app/data/plan.json', 'forja-app/public/assets/app.js', 'vercel-site/index.html', 'forja-app/src/generador.php',
    '.claude/skills/entrenador-hipertrofia/SKILL.md', '.claude/skills/entrenador-hipertrofia/plantilla-plan.json'].filter(f => /3\/10|3 sobre 10|pasa de 3\b/.test(leer(f)));
  assert(!malos.length, 'quedan en: ' + malos.join(', '));
});

let fallos = 0, total = 0; const solo = process.env.SOLO || '';
(async () => {
  for (const [n, f] of tests) { if (solo && !new RegExp('^(' + solo + ')').test(n)) continue; total++; try { await f(); console.log('ok   ' + n); } catch (e) { fallos++; console.log('FAIL ' + n + '  ·  ' + String(e.message).split('\n')[0].slice(0, 400)); } }
  console.log(`\n${total - fallos}/${total} pruebas pasan`); process.exit(fallos ? 1 : 0);
})();
