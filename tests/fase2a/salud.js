// Fase 2A · defecto de rutina_sin_salud y datos derivados de una molestia.
const L = require('../fase1b/lib');
const { test, assert, php, cli, sql, logueado, consentir, APP } = L;

const funcion = (nombre, ...args) => JSON.parse(php(['-r',
  `require '${APP}/src/generador.php'; require '${APP}/src/consentimiento.php'; echo json_encode(${nombre}(...json_decode($argv[1], true)), JSON_UNESCAPED_UNICODE);`,
  '--', JSON.stringify(args)]));
const MARCA = 'DATO-SENSIBLE';
const rutinaIA = () => ({ nombre: 'Plan', resumen: `${MARCA} resumen`, notas: [`${MARCA} nota`], dias: [1, 2].map(d => ({ nombre: 'Día ' + d, finisher: `${MARCA} finisher`,
  ejercicios: [1, 2].map(n => ({ nombre: 'Ejercicio ' + n, musculo: 'Pecho', series: 3, reps: '8–12', rir: '1', tempo: '3-1-1', descanso: '2 min', tecnica: `${MARCA} técnica ${d}.${n}`, alternativa: 'Otro' })) })) });
const CUE_HOMBRO = 'Recorrido hasta la barbilla; sin dolor en la parte de adelante del hombro.';   // servidor
const CUE_RODILLA = 'Para a 90° de flexión, sin rebote; empuja con todo el pie.';
const CUE_NORMAL = 'Escápulas retraídas; baja la barra a la clavícula con los codos a ~60°.';
const planAdoptado = (extra = {}) => Object.assign({ nombre: 'Plan 3 días', nivel: 'intermedio', dias: [{ n: 1, t: 'Full body', s: '', dur: '', p: false, obj: 'Hoy', wu: ['Cardio'], fr: '', fin: '',
  k: [CUE_HOMBRO, 'Anota peso.'], ex: [['Press en máquina con agarre neutro', 'Deltoides anterior', 3, '8', '1', '3-1-1', '2 min', CUE_HOMBRO, 'Otro', false, ''],
    ['Press inclinado con barra a 30°', 'Pecho superior', 3, '8', '1', '3-1-1', '2 min', CUE_NORMAL, 'Smith inclinado', false, '']] }] }, extra);
const plan0 = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0].datos);
const historia = u => sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id]).map(f => f.datos).join('\n');
const insertarRutina = (u, origen, params, datos) => sql('INSERT INTO rutinas (usuario_id, origen, parametros, datos, creado) VALUES (?, ?, ?, ?, ?)', [u.id, origen, JSON.stringify(params), JSON.stringify(datos), L.fecha()]);
const rutinaDe = u => sql('SELECT parametros, datos FROM rutinas WHERE usuario_id = ?', [u.id])[0];
const cuenta = async (c, accion, extra) => c.form('cuenta.php', Object.assign({ csrf: await c.csrf('cuenta.php'), accion }, extra));
const adoptar = async (c, custom) => { const d = await c.leer(); return c.api({ semana: 0, gen: d.gen, plan: { custom } }); };

test('G1 rutina_sin_salud borra de verdad las indicaciones de cada ejercicio y el finisher (IA)', () => {
  const limpia = funcion('rutina_sin_salud', rutinaIA(), 'ia');
  assert(!JSON.stringify(limpia).includes(MARCA), 'queda texto sensible: ' + JSON.stringify(limpia).match(new RegExp(MARCA + '[^"]*'))?.[0]);
  assert(limpia.dias.length === 2 && limpia.dias[0].ejercicios[1].nombre === 'Ejercicio 2', 'se perdieron ejercicios');
});
test('G2 en rutinas por reglas se borran las indicaciones de la molestia y se conservan las normales', () => {
  const r = rutinaIA(); r.dias[0].ejercicios[0].tecnica = CUE_HOMBRO; r.dias[0].ejercicios[1].tecnica = CUE_RODILLA; r.dias[1].ejercicios[0].tecnica = CUE_NORMAL;
  const limpia = funcion('rutina_sin_salud', r, 'reglas');
  assert(limpia.dias[0].ejercicios[0].tecnica === '' && limpia.dias[0].ejercicios[1].tecnica === '', 'quedan indicaciones de molestia');
  assert(limpia.dias[1].ejercicios[0].tecnica === CUE_NORMAL, 'se borró una indicación normal');
});
test('G3 borrar datos de salud limpia la rutina de la IA guardada', async () => {
  const { u, c } = await logueado(); consentir(u); insertarRutina(u, 'ia', { dias: 3, les: 'rodilla' }, rutinaIA());
  await cuenta(c, 'salud_borrar', { acepto: '1' });
  const f = rutinaDe(u); assert(!f.datos.includes(MARCA) && !/rodilla/.test(f.parametros), 'sigue: ' + f.datos.slice(0, 200));
});
test('G4 borrar datos de salud limpia el plan adoptado y sus copias anteriores, sin tocar las series', async () => {
  const { u, c } = await logueado(); consentir(u);
  assert((await adoptar(c, planAdoptado())).status === 200);
  let d = await c.leer(); await c.api({ semana: 1, gen: d.gen, sets: { '1|0|0': { kg: '40', r: '8', ok: true } } });
  d = await c.leer(); await c.api({ reset: true, gen: d.gen, rid: 'reinicio12345', semanas: { w1: { '1|0|0': { kg: '40', r: '8', ok: true } } }, plan: { custom: planAdoptado() } });
  assert(historia(u).includes('adelante del hombro'), 'la prueba necesita una copia anterior con la indicación');
  await cuenta(c, 'salud_borrar', { acepto: '1' });
  const p = plan0(u); assert(!JSON.stringify(p).includes('del hombro'), 'plan adoptado: ' + JSON.stringify(p).slice(0, 300));
  assert(!historia(u).includes('del hombro'), 'copias anteriores sin limpiar');
  assert(p.custom.dias[0].ex.length === 2 && p.custom.dias[0].ex[1][7] === CUE_NORMAL, 'se dañó el plan');
  assert(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 1', [u.id])[0].datos.includes('"kg":"40"'), 'se perdieron series');
});
test('G5 con la autorización retirada el plan adoptado se sirve sin la indicación, pero no se borra', async () => {
  const { u, c } = await logueado(); consentir(u); await adoptar(c, planAdoptado());
  await cuenta(c, 'salud_no');
  assert(!JSON.stringify(await c.leer()).includes('del hombro'), 'se sigue mostrando');
  assert(JSON.stringify(plan0(u)).includes('del hombro'), 'se borró lo guardado');
});
test('G6 sin autorización el servidor no guarda un plan con indicaciones de molestia', async () => {
  const { u, c } = await logueado(); await adoptar(c, planAdoptado({ salud: true }));
  const p = plan0(u); assert(p.custom && !JSON.stringify(p).includes('del hombro'), JSON.stringify(p).slice(0, 300));
});
test('G7 la migración termina de borrar lo que la versión 1B dejó a medias', async () => {
  const { u } = await logueado(); insertarRutina(u, 'ia', { dias: 3 }, Object.assign(rutinaIA(), { notas: undefined, resumen: '' }));   // 1B quitaba "les" y las notas
  const r = await cli([APP + '/bin/migrar.php']); assert(r.code === 0, r.out);
  assert(!rutinaDe(u).datos.includes(MARCA), 'sigue el texto');
});
test('G8 un plan normal no se altera aunque una indicación mencione la zona lumbar', async () => {
  const { u, c } = await logueado(); const cue = 'Costillas hacia la pelvis; llega hasta donde no se hunda la zona lumbar.';
  const p = planAdoptado(); p.dias[0].ex = [['Rueda abdominal', 'Abdomen', 3, '10', '1', '2-1-2', '60 s', cue, 'Plancha', false, '']]; p.dias[0].k = [cue];
  await adoptar(c, p); assert(JSON.stringify(plan0(u)).includes(cue) && JSON.stringify(await c.leer()).includes(cue), 'se alteró un plan sin datos de salud');
});

async function cuestionario(p, molestia) {
  for (let i = 0; i < 12 && !(await p.locator('#qGo').count()); i++) {
    const rodilla = p.locator('#quiz .opt', { hasText: /^Rodilla/ });
    if (molestia && await rodilla.count()) await rodilla.click(); else await p.locator('#quiz .opt').first().click();
    await p.locator('#quiz .qnav .btn.gold').click();
  }
  await p.locator('#qGo').click();
}
test('G9 sin autorización la app no usa la molestia; con ella adopta el plan marcado como dato de salud', async () => {
  const sin = L.nuevoUsuario(); const a = await L.abrir(sin);
  await cuestionario(a.p, true); await L.espera(1500);
  const q = await a.p.locator('#quiz').textContent();
  assert(/autoriz/i.test(q), 'no explica que falta la autorización');
  assert(!sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [sin.id])[0]?.datos.includes('"dias"'), 'generó y guardó un plan con la molestia');
  await a.p.selectOption('#gLes', 'rodilla'); await a.p.locator('#genForm').evaluate(f => f.requestSubmit());
  assert(/autoriz/i.test(await a.p.locator('#genStatus').textContent()) && !(await a.p.locator('#genOut .gday').count()), 'el generador usó la molestia');
  await a.ctx.close();
  const con = L.nuevoUsuario(); consentir(con); const b = await L.abrir(con);
  await cuestionario(b.p, true); await L.listo(b.p); await L.espera(1500);
  const c = plan0(con).custom; assert(c && c.salud === true, 'el plan adoptado no lleva la marca: ' + JSON.stringify(c).slice(0, 120));
  assert(!a.errores.length && !b.errores.length, a.errores.concat(b.errores).join()); await b.ctx.close();
});
test('G10 un dispositivo con una medición sin enviar no la recupera después de borrar los datos de salud', async () => {
  const u = L.nuevoUsuario(); consentir(u); const a = await L.abrir(u); const p = a.p;
  await p.route('**/api/progreso.php', r => r.request().method() === 'POST' ? r.abort() : r.continue());
  await p.locator('#tt-peso').click(); await p.fill('#bw', '77'); await p.getByRole('button', { name: 'Guardar medición' }).click(); await L.espera(1200);
  await p.fill('#s-1-1-0-0-kg', '40'); await L.espera(900);
  const c = new L.Cliente(); await c.entrar(u.email, u.pw); await cuenta(c, 'salud_borrar', { acepto: '1' });
  await p.unroute('**/api/progreso.php'); await p.reload(); await L.espera(3000);
  const local = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('rir-pend') || k.startsWith('rir-descartado')).map(k => localStorage.getItem(k)).join(''));
  assert(!/"kg":77|"d":"20\d\d-/.test(local), 'la medición sigue en el dispositivo: ' + local.slice(0, 200));
  assert(!(await p.locator('#recuperar').textContent().catch(() => '')).includes('Medición'), 'la ofrece recuperar');
  assert(!sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id]).some(f => (JSON.parse(f.datos).body || []).length) && !sql('SELECT 1 FROM mediciones WHERE usuario_id = ?', [u.id]).length, 'resucitó en el servidor'); await a.ctx.close();
});
