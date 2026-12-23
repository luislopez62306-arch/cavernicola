// Bloque 5A: panel administrativo. Autorización en el servidor, CSRF, auditoría y sin datos privados.
const L = require('./comun'); const { test, assert, sql, nuevoUsuario, logueado, Cliente, cli, APP, B, fs, espera, abrir, listo, consentir, entrada, clave, conAjustes } = L;
const S = require('../fase1b/stripe-falso');
const admin = async () => { const x = await logueado(); const r = await cli([APP + '/bin/admin.php', 'conceder', x.u.email]); assert(r.code === 0, r.out); return x; };
const panel = (c, s = '', q = '') => c.req('admin.php' + (s ? '?s=' + s : '') + q);
const post = async (c, datos) => c.form('admin.php', Object.assign({ csrf: await c.csrf('cuenta.php') }, datos));
const texto = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const cifra = (html, id) => { const m = html.match(new RegExp('data-cifra="' + id + '"[^>]*>([^<]*)<')); return m ? m[1].trim() : null; };
const vaciar = () => { for (const t of ['pagos', 'admins', 'admin_auditoria', 'actividad', 'cuotas', 'incidencias']) sql('DELETE FROM ' + t); sql('DELETE FROM intentos'); };
const t = (nombre, fn) => test(nombre, async () => { vaciar(); S.limpiar(); await fn(); });

t('N1 solo un administrador puede ver el panel; los demás reciben 404 y el permiso se puede retirar', async () => {
  assert((await panel(new Cliente())).status === 404, 'anónimo');
  const { c: normal } = await logueado(); assert((await panel(normal)).status === 404, 'usuario normal');
  const { u, c } = await admin(); const r = await panel(c); assert(r.status === 200 && /Administración/.test(r.text), r.status);
  assert((await cli([APP + '/bin/admin.php', 'listar'])).out.includes(u.email), 'listar');
  assert((await cli([APP + '/bin/admin.php', 'revocar', u.email])).code === 0 && (await panel(c)).status === 404, 'sigue entrando');
  assert((await cli([APP + '/bin/admin.php', 'conceder', 'no-existe@ejemplo.test'])).code !== 0, 'concedió a nadie');
});
t('N2 nadie puede darse permisos desde la web', async () => {
  const { u, c } = await logueado();
  for (const d of [{ accion: 'conceder', email: u.email }, { accion: 'admin', usuario: u.id, es_admin: 1 }]) assert((await post(c, d)).status === 404, 'aceptó ' + d.accion);
  const nuevo = new Cliente(); await nuevo.form('registro.php', { csrf: await nuevo.csrf('registro.php'), nombre: 'X', email: 'nuevo' + Date.now() + '@ejemplo.test', password: 'Clave-ficticia-123', password2: 'Clave-ficticia-123', es_admin: '1', admin: '1', acepto: '1' });
  await c.api({ semana: 0, gen: (await c.leer()).gen, plan: { over_set: { es_admin: 1 } }, es_admin: 1 });
  assert(sql('SELECT * FROM admins').length === 0, 'se creó un administrador');
  const a = await admin(); const r = await post(a.c, { accion: 'conceder', usuario: u.id }); assert(sql('SELECT * FROM admins').length === 1, 'un admin concedió por web: ' + r.status);
});
t('N3 resumen: registrados, activos, gratis, Pro y conversión salen de la base', async () => {
  const total = () => Number(sql('SELECT COUNT(*) AS n FROM usuarios')[0].n);
  const a = await admin(); const antes = (await panel(a.c)).text;
  const pro = Number(cifra(antes, 'pro')), registrados = Number(cifra(antes, 'registrados')); assert(registrados === total(), registrados + ' ≠ ' + total());
  nuevoUsuario({ plan: 'pro' }); const b = nuevoUsuario(); const c = new Cliente(); await c.entrar(b.email, b.pw); await c.req('app.php');
  const r = (await panel(a.c)).text;
  assert(Number(cifra(r, 'registrados')) === registrados + 2 && Number(cifra(r, 'pro')) === pro + 1, cifra(r, 'registrados') + ' ' + cifra(r, 'pro'));
  assert(Number(cifra(r, 'activos7')) === 2, 'activos: ' + cifra(r, 'activos7')); assert(/%/.test(cifra(r, 'conversion')), 'conversión');
});
t('N4 la actividad se anota una vez por día y sin más datos', async () => {
  const { u, c } = await logueado(); await c.req('app.php'); await c.leer(); await c.req('cuenta.php');
  const f = sql('SELECT * FROM actividad WHERE usuario_id = ?', [u.id]); assert(f.length === 1 && Object.keys(f[0]).sort().join() === 'dia,usuario_id', JSON.stringify(f));
});
t('N5 ingresos confirmados: solo de avisos firmados de Stripe, sin duplicar y restando devoluciones', async () => {
  const a = await admin(); const u = nuevoUsuario({ stripe_customer: 'cus_ing' });
  const inv = { id: 'in_1', customer: 'cus_ing', amount_paid: 1200, currency: 'usd' };
  await S.webhook('invoice.paid', inv, { id: 'evt_i1' }); await S.webhook('invoice.paid', inv, { id: 'evt_i1' }); await S.webhook('invoice.paid', inv, { id: 'evt_i2' });
  await S.webhook('invoice.paid', { id: 'in_2', customer: 'cus_nadie', amount_paid: 800, currency: 'usd' });
  const cargo = { id: 'ch_1', customer: 'cus_ing', refunded: false, amount_refunded: 200, currency: 'usd' };
  await S.webhook('charge.refunded', cargo); await S.webhook('charge.refunded', cargo);
  const r = texto((await panel(a.c, 'pagos')).text);
  assert(/Cobrado 20,00 USD/.test(r) && /Devuelto 2,00 USD/.test(r) && /Neto 18,00 USD/.test(r), r.slice(0, 900));
  const sinFirma = await fetch(B + 'stripe-webhook.php', { method: 'POST', body: JSON.stringify({ id: 'x', type: 'invoice.paid', data: { object: inv } }) });
  assert(sinFirma.status === 400 && sql('SELECT * FROM pagos').length === 3, 'aceptó sin firma');
  sql('DELETE FROM usuarios WHERE id = ?', [u.id]); assert(/Neto 18,00 USD/.test(texto((await panel(a.c, 'pagos')).text)), 'se perdió el ingreso al borrar la cuenta');
});
t('N6 consumo de IA por certeza, con su coste', async () => {
  const a = await admin(); const u = nuevoUsuario(); const ahora = Math.floor(Date.now() / 1000);
  sql('DELETE FROM ia_consumo');
  [['confirmado', 'hecha', 2000000], ['desconocido', 'caducada', 3000000], ['estimado', 'reservada', 500000]].forEach(([cert, est, coste], i) =>
    sql("INSERT INTO ia_consumo (usuario_id, clave, tipo, huella, estado, certeza, coste, coste_reservado, creado, expira) VALUES (?, ?, 'chat', ?, ?, ?, ?, ?, ?, ?)", [u.id, 'k' + i, 'h'.repeat(64), est, cert, cert === 'confirmado' ? coste : null, coste, ahora, ahora + 600]));
  const r = texto((await panel(a.c, 'ia')).text);
  for (const re of [/Confirmado 1 consulta[^0-9]*2,00/, /Desconocido 1 consulta[^0-9]*3,00/, /Estimado 1 consulta[^0-9]*0,50/]) assert(re.test(r), re + ' en ' + r.slice(0, 900));
});
t('N7 cuotas por cuenta: con CSRF, quedan auditadas y el coach las respeta', async () => {
  const a = await admin(); const u = await logueado(); sql('DELETE FROM ia_consumo');
  assert((await a.c.form('admin.php', { accion: 'cuota', usuario: u.u.id, dia: '0' })).status === 400, 'sin CSRF');
  assert((await post(a.c, { accion: 'cuota', usuario: u.u.id, dia: '0', mes: '' })).status === 302, 'guardar');
  const f = sql('SELECT * FROM cuotas WHERE usuario_id = ?', [u.u.id])[0]; assert(f && Number(f.ia_dia) === 0 && f.ia_mes === null, JSON.stringify(f));
  assert(sql("SELECT * FROM admin_auditoria WHERE accion = 'cuota'").length === 1, 'sin auditoría');
  const r = await cli(['-r', 'define("SIN_SESION",1); require $argv[1]."/src/bootstrap.php"; require $argv[1]."/src/ia_consumo.php"; echo json_encode(ia_reservar(' + u.u.id + ', "clave-de-prueba-1", "chat", str_repeat("a",64), 100, [100,100]));', '--', APP]);
  assert(/limite_dia/.test(r.out), r.out);
  await post(a.c, { accion: 'cuota', usuario: u.u.id, dia: '', mes: '' }); assert(sql('SELECT * FROM cuotas').length === 0, 'no se quitó');
  assert((await post(a.c, { accion: 'cuota', usuario: u.u.id, dia: '-4', mes: 'muchas' })).status === 302 && sql('SELECT * FROM cuotas').length === 0, 'aceptó basura');
});
t('N8 interruptor general de IA desde el panel', async () => {
  const a = await admin(); const estado = async () => (await cli([APP + '/bin/ia.php', 'estado'])).out;
  await post(a.c, { accion: 'ia', apagar: '1' }); assert(/apagad/i.test(await estado()), await estado());
  assert(/La IA está apagada/i.test(texto((await panel(a.c, 'ia')).text)), 'no lo muestra');
  await post(a.c, { accion: 'ia', apagar: '0' }); assert(!/apagad/i.test(await estado()), await estado());
  assert(sql("SELECT * FROM admin_auditoria WHERE accion LIKE 'ia_%'").length === 2, 'auditoría');
});
t('N9 el panel nunca muestra conversaciones, medidas, notas ni datos de salud', async () => {
  const a = await admin(); const { u, c } = await logueado(); consentir(u);
  sql("INSERT INTO coach_mensajes (usuario_id, clave, rol, texto, creado) VALUES (?, 'k', 'usuario', 'SECRETO-CONVERSACION', '2026-01-01 00:00:00')", [u.id]);
  sql("INSERT INTO coach_memoria (usuario_id, texto, creado) VALUES (?, 'SECRETO-MEMORIA', '2026-01-01 00:00:00')", [u.id]);
  sql("INSERT INTO mediciones (usuario_id, fecha, datos, actualizado) VALUES (?, '2026-01-02', ?, '2026-01-02 00:00:00')", [u.id, JSON.stringify({ d: '2026-01-02', kg: 83.7 })]);
  sql("INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, '2026-01-01 00:00:00')", [u.id, clave('2026-01-03'), JSON.stringify(entrada('2026-01-03', { n: 'SECRETO-EJERCICIO' }))]);
  await c.api({ semana: 0, gen: (await c.leer()).gen, plan: { over_set: { 'nota|1|1': { t: 'SECRETO-NOTA' } } } });
  for (const s of ['resumen', 'usuarios', 'pagos', 'ia', 'sistema', 'incidencias', 'auditoria']) {
    const r = await panel(a.c, s); assert(r.status === 200, s + ' ' + r.status);
    assert(!/SECRETO|83[.,]7|password_hash|\$2y\$|sk_test_ficticia|whsec_prueba|clave-ficticia|token-ficticio/.test(r.text), s + ' filtra datos');
  }
});
t('N10 lista de usuarios paginada, con búsqueda por correo y sin inyectar HTML', async () => {
  const a = await admin(); const marca = 'pag' + Date.now();
  for (let i = 0; i < 30; i++) sql('INSERT INTO usuarios (email, nombre, password_hash, plan, creado) VALUES (?, ?, ?, ?, ?)', [`${marca}_${String(i).padStart(2, '0')}@ejemplo.test`, i === 29 ? '<img src=x onerror=alert(1)>' : 'F', 'x', 'free', '2030-01-01 00:00:00']);
  const p1 = (await panel(a.c, 'usuarios', '&q=' + marca)).text, p2 = (await panel(a.c, 'usuarios', '&q=' + marca + '&p=2')).text;
  const n = h => (h.match(new RegExp(marca + '_\\d\\d@', 'g')) || []).length;
  assert(n(p1) === 25 && n(p2) === 5, n(p1) + '/' + n(p2)); assert(!/<img src=x/.test(p1 + p2), 'HTML sin escapar');
  assert(n((await panel(a.c, 'usuarios', '&q=%25')).text) === 0, 'el comodín no se escapa');
  assert((await panel(a.c, 'usuarios', '&p=999999&q=' + marca)).status === 200, 'página fuera de rango');
});
t('N11 el panel pasa axe en móvil y escritorio, en los dos temas, sin desbordar', async () => {
  const a = await admin(); const x = await abrir(a.u); const mal = [];
  await x.p.goto(B + 'admin.php'); await x.p.addInitScript(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  for (const w of [320, 1280]) for (const s of ['resumen', 'usuarios', 'pagos', 'ia', 'sistema', 'incidencias', 'auditoria']) for (const tema of ['dark', 'light']) {
    await x.p.setViewportSize({ width: w, height: 800 }); await x.p.goto(B + 'admin.php?s=' + s); await x.p.evaluate(t => { document.documentElement.dataset.theme = t; }, tema); await espera(350);
    mal.push(...await x.p.evaluate(async () => (await axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.flatMap(v => v.nodes.slice(0, 2).map(n => v.id + ' ' + n.target.join(' ')))).then(v => v.map(m => `${s}/${w}/${tema} ${m}`)));
    const ancho = await x.p.evaluate(() => document.documentElement.scrollWidth); if (ancho > w) mal.push(`${s}/${w} desborda ${ancho}`);
    // una tabla de pocas columnas se ve entera: no hay que desplazarla
    const cortas = await x.p.evaluate(() => [...document.querySelectorAll('.tabla')].filter(e => e.querySelectorAll('thead th').length <= 3 && e.scrollWidth > e.clientWidth).map(e => e.getAttribute('aria-label')));
    if (cortas.length) mal.push(`${s}/${w} tabla cortada: ${cortas}`);
  }
  assert(!mal.length, mal.length + ': ' + mal.slice(0, 8).join(' | ')); assert(!x.errores.length, x.errores.join()); await x.ctx.close();
});
module.exports = { admin, panel, post, texto };
