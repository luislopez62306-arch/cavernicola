// Pruebas de seguridad e integridad (caja negra por HTTP). Las lanza tests/run-fase1.sh.
// Datos 100% ficticios. Stripe se sustituye por un servidor falso local: no hay cobros ni red.
const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const E = process.env;
const B = E.BASE, APP = E.APP, CFG = APP + '/config.php', TMP = E.TMPD, ROOT = E.ROOT;
let fails = 0, total = 0;
const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const tests = []; const test = (name, fn) => tests.push([name, fn]);

const php = args => execFileSync('php', args, { stdio: ['pipe', 'pipe', 'pipe'] }).toString();
const sql = (q, p = [], cfg = CFG) => JSON.parse(php([ROOT + '/tests/fase1/sql.php', cfg, q, JSON.stringify(p)]));
const hashPw = pw => JSON.parse(php([ROOT + '/tests/fase1/sql.php', CFG, 'hash', pw]));
const vaciar = d => fs.rmSync(path.join(TMP, d), { recursive: true, force: true });   // solo dentro del temporal

let seq = 0;
function nuevoUsuario(extra = {}) {
  const email = `ficticio${Date.now()}_${++seq}@ejemplo.test`, pw = 'Clave-ficticia-123';
  sql('INSERT INTO usuarios (email, nombre, password_hash, plan, creado) VALUES (?, ?, ?, ?, ?)', [email, 'Ficticia', hashPw(pw), 'free', '2026-01-01 00:00:00']);
  const id = Number(sql('SELECT id FROM usuarios WHERE email = ?', [email])[0].id);
  for (const [k, v] of Object.entries(extra)) sql(`UPDATE usuarios SET ${k} = ? WHERE id = ?`, [v, id]);
  return { id, email, pw };
}

class Cliente {
  constructor(base = B) { this.base = base; this.jar = {}; }
  async req(p, o = {}) {
    const h = Object.assign({}, o.headers || {});
    const ck = Object.entries(this.jar).map(([k, v]) => k + '=' + v).join('; '); if (ck) h.cookie = ck;
    const r = await fetch(this.base + p, { method: o.method || 'GET', headers: h, body: o.body, redirect: 'manual', signal: AbortSignal.timeout(20000) });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar[kv.slice(0, i)] = kv.slice(i + 1); }
    const text = await r.text();
    return { status: r.status, text, headers: r.headers, location: r.headers.get('location') || '' };
  }
  async csrf(p) { const r = await this.req(p); const m = r.text.match(/name="csrf" value="([0-9a-f]+)"/) || r.text.match(/FORJA_CSRF = "([0-9a-f]+)"/); assert(m, 'sin token CSRF en ' + p); return m[1]; }
  form(p, data) { return this.req(p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() }); }
  async entrar(email, pw) { const csrf = await this.csrf('entrar.php'); return this.form('entrar.php', { csrf, email, password: pw }); }
  async sesionActiva() { const r = await this.req('api/progreso.php'); return r.status === 200; }
  async api(body) { if (!this.token) this.token = await this.csrf('app.php'); const r = await this.req('api/progreso.php', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf': this.token }, body: JSON.stringify(body) }); let j = null; try { j = JSON.parse(r.text); } catch (e) {} return { status: r.status, json: j }; }
  async leer() { const r = await this.req('api/progreso.php'); return JSON.parse(r.text); }
}
const logueado = async (extra) => { const u = nuevoUsuario(extra); const c = new Cliente(); const r = await c.entrar(u.email, u.pw); assert(r.status === 302, 'login falló: ' + r.status); return { u, c }; };
// fase 1B: las medidas corporales exigen autorización previa
const consentir = u => sql("INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, 'salud', '1', 1, ?)", [u.id, '2026-01-01 00:00:00']);
const limpiarLimites = () => { try { sql('DELETE FROM intentos'); } catch (e) {} };

// ---------- Stripe falso ----------
const stripeLog = []; let stripeFalla = false;
const mock = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  stripeLog.push({ method: q.method, url: q.url, headers: q.headers, body: new URLSearchParams(b) });
  if (stripeFalla) { r.writeHead(500, { 'content-type': 'application/json' }); return r.end('{"error":{"message":"caído"}}'); }
  const sesionAbierta = q.method === 'GET' && q.url.includes('checkout/sessions/');   // fase 1B: la app consulta la sesión guardada
  r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ id: 'obj_falso', url: 'https://checkout.stripe.test/sesion', status: sesionAbierta ? 'open' : 'canceled' }));
}); });
let nEv = 0;
async function webhook(type, object, o = {}) {
  const ev = { id: o.id || `evt_${Date.now()}_${++nEv}`, type, created: o.created || Math.floor(Date.now() / 1000), data: { object } };
  const body = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', 'whsec_prueba').update(t + '.' + body).digest('hex');
  const r = await fetch(B + 'stripe-webhook.php', { method: 'POST', body, headers: { 'Stripe-Signature': o.sig || `t=${t},v1=${sig}` } });
  return { status: r.status, id: ev.id };
}
const usuarioBD = id => sql('SELECT * FROM usuarios WHERE id = ?', [id])[0];
const esPro = id => { const u = usuarioBD(id); return u.plan === 'pro' && (!u.pro_hasta || new Date(u.pro_hasta.replace(' ', 'T')) > new Date()); };
const checkout = (uid, x = {}) => Object.assign({ mode: 'subscription', payment_status: 'paid', client_reference_id: String(uid), customer: 'cus_' + uid, subscription: 'sub_' + uid }, x);
const suscripcion = (uid, x = {}) => Object.assign({ id: 'sub_' + uid, customer: 'cus_' + uid, status: 'active', current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400, metadata: { uid: String(uid) } }, x);

// ---------- A. autenticación y sesiones ----------
test('A1 cambiar contraseña cierra las demás sesiones', async () => {
  const { u, c } = await logueado(); const otra = new Cliente(); await otra.entrar(u.email, u.pw); assert(await otra.sesionActiva());
  const csrf = await c.csrf('cuenta.php');
  await c.form('cuenta.php', { csrf, actual: u.pw, nueva: 'Otra-clave-456', nueva2: 'Otra-clave-456' });
  assert(await c.sesionActiva(), 'la sesión que cambió la clave debe seguir');
  assert(!(await otra.sesionActiva()), 'la otra sesión sigue abierta');
});
test('A2 restablecer contraseña cierra las sesiones abiertas y el enlace es de un solo uso', async () => {
  const { u, c } = await logueado(); const otro = new Cliente(); limpiarLimites();
  fs.writeFileSync(E.MAIL, '');
  await otro.form('olvide.php', { csrf: await otro.csrf('olvide.php'), email: u.email });
  const t = (fs.readFileSync(E.MAIL, 'utf8').match(/restablecer\.php\?t=([0-9a-f]{64})/) || [])[1]; assert(t, 'no llegó el enlace');
  const csrf = await otro.csrf('restablecer.php?t=' + t);
  await otro.form('restablecer.php', { csrf, t, password: 'Nueva-clave-789', password2: 'Nueva-clave-789' });
  assert(!(await c.sesionActiva()), 'la sesión antigua sigue abierta tras restablecer');
  const r = await otro.req('restablecer.php?t=' + t); assert(r.text.includes('no es válido'), 'el enlace se puede reutilizar');
});
test('A3 la fuerza bruta se frena aunque se borren las cookies', async () => {
  limpiarLimites(); const u = nuevoUsuario();
  for (let i = 0; i < 6; i++) await new Cliente().entrar(u.email, 'mala-' + i);
  const r = await new Cliente().entrar(u.email, u.pw);
  assert(r.status !== 302, 'tras 6 fallos el 7º intento entró'); assert(/Demasiados intentos/.test(r.text), 'sin mensaje de bloqueo'); limpiarLimites();
});
test('A4 pedir muchos enlaces de recuperación no genera más de 3 por hora', async () => {
  limpiarLimites(); const u = nuevoUsuario(); fs.writeFileSync(E.MAIL, '');
  for (let i = 0; i < 6; i++) { const c = new Cliente(); await c.form('olvide.php', { csrf: await c.csrf('olvide.php'), email: u.email }); }
  const n = (fs.readFileSync(E.MAIL, 'utf8').match(/restablecer\.php\?t=/g) || []).length;
  assert(n <= 3, 'se enviaron ' + n + ' correos');
  assert(Number(sql('SELECT COUNT(*) AS n FROM reset_tokens WHERE usuario_id = ? AND usado = 0', [u.id])[0].n) <= 1, 'quedan varios enlaces vivos'); limpiarLimites();
});
test('A5 cabeceras de seguridad en las páginas', async () => {
  const r = await new Cliente().req('entrar.php'); const h = r.headers;
  assert(h.get('x-content-type-options') === 'nosniff', 'falta nosniff');
  assert(/frame-ancestors 'none'/.test(h.get('content-security-policy') || ''), 'falta CSP frame-ancestors');
  assert(h.get('referrer-policy'), 'falta Referrer-Policy');
});
test('A6 un identificador de sesión inventado no se acepta', async () => {
  const c = new Cliente(); c.jar.forja_sid = 'inventadoporatacante0000000000'; await c.req('entrar.php');
  assert(c.jar.forja_sid !== 'inventadoporatacante0000000000', 'se conservó el id impuesto');
});
test('A7 salir.php sin token no cierra la sesión (CSRF)', async () => {
  const { c } = await logueado(); await c.req('salir.php'); assert(await c.sesionActiva(), 'un enlace externo puede cerrar la sesión');
});
test('A8 datos con forma inesperada no provocan errores', async () => {
  const c = new Cliente(); const csrf = await c.csrf('entrar.php');
  const r = await c.req('entrar.php', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `csrf=${csrf}&email[]=a&password[]=b` });
  assert(r.status === 200 && !/Warning|Fatal/.test(r.text), 'estado ' + r.status);
  const log = fs.readFileSync(TMP + '/php.log', 'utf8'); assert(!/Array to string/.test(log), 'aviso "Array to string" en el servidor');
});
test('A9 contraseñas de más de 72 bytes se rechazan (bcrypt las truncaría)', async () => {
  limpiarLimites(); const c = new Cliente(); const email = 'largo' + Date.now() + '@ejemplo.test', pw = 'a'.repeat(100);
  await c.form('registro.php', { csrf: await c.csrf('registro.php'), nombre: 'Larga', email, password: pw, password2: pw });
  assert(sql('SELECT id FROM usuarios WHERE email = ?', [email]).length === 0, 'se creó la cuenta');
});

test('A10 cambiar la contraseña no deja sin poder guardar a otra pestaña de la misma sesión', async () => {
  const { u, c } = await logueado(); const token = await c.csrf('app.php'); c.token = token;
  await c.form('cuenta.php', { csrf: token, actual: u.pw, nueva: 'Otra-clave-456', nueva2: 'Otra-clave-456' });
  const r = await c.api({ semana: 1, sets: { '1|0|0': { kg: '1', r: '1', ok: true } } }); assert(r.status === 200, 'estado ' + r.status);
});

// ---------- B. progreso ----------
const set = (kg, r) => ({ kg: String(kg), r: String(r), ok: true });
test('B1 dos dispositivos guardando la misma semana conservan ambas series', async () => {
  const { u, c } = await logueado(); const d2 = new Cliente(); await d2.entrar(u.email, u.pw);
  await c.api({ semana: 1, sets: { '1|0|0': set(80, 8) } });
  await d2.api({ semana: 1, sets: { '1|0|1': set(80, 7) } });
  const p = (await c.leer()).progreso.w1; assert(p['1|0|0'] && p['1|0|1'], 'quedó solo ' + Object.keys(p));
});
test('B2 un guardado vacío no borra la semana', async () => {
  const { c } = await logueado(); await c.api({ semana: 2, sets: { '1|0|0': set(50, 10) } });
  await c.api({ semana: 2, sets: {} });
  assert(((await c.leer()).progreso.w2 || {})['1|0|0'], 'se perdió la serie');
});
test('B3 reiniciar el bloque guarda copia anterior y rechaza escrituras antiguas', async () => {
  const { u, c } = await logueado(); await c.api({ semana: 1, sets: { '1|0|0': set(100, 5) } });
  const g0 = (await c.leer()).gen; assert(g0 === 0, 'sin número de generación');
  const r = await c.api({ reset: true, gen: g0, semanas: {}, plan: { custom: null, over: { bloque: 2 }, body: [] } });
  assert(r.status === 200 && r.json.gen === g0 + 1, 'reset: ' + r.status);
  const viejo = await c.api({ semana: 1, gen: g0, sets: { '1|0|0': set(100, 5) } });
  assert(viejo.status === 409, 'una escritura antigua se aceptó: ' + viejo.status);
  assert(!((await c.leer()).progreso.w1 || {})['1|0|0'], 'el dato antiguo resucitó');
  const h = sql('SELECT datos FROM progreso_historial WHERE usuario_id = ?', [u.id]); assert(h.some(x => x.datos.includes('100')), 'no hay copia del bloque anterior');
});
test('B4 mediciones y notas de dos dispositivos se combinan', async () => {
  const { u, c } = await logueado(); consentir(u); const d2 = new Cliente(); await d2.entrar(u.email, u.pw);
  await c.api({ semana: 0, plan: { body_set: [{ d: '2026-01-01', kg: 70 }], over_set: { 'nota|1|1': { t: 'a' } } } });
  await d2.api({ semana: 0, plan: { body_set: [{ d: '2026-01-08', kg: 71 }], over_set: { 'nota|1|2': { t: 'b' } } } });
  const w0 = (await c.leer()).progreso.w0; assert(w0.body.length === 2 && w0.over['nota|1|1'] && w0.over['nota|1|2'], JSON.stringify(w0));
  await c.api({ semana: 0, plan: { body_del: ['2026-01-01'], over_del: ['nota|1|2'] } });
  const x = (await c.leer()).progreso.w0; assert(x.body.length === 1 && !x.over['nota|1|2'] && x.over['nota|1|1'], 'borrado: ' + JSON.stringify(x));
});
test('B5 una rutina mal formada se rechaza', async () => {
  const { c } = await logueado();
  const r = await c.api({ semana: 0, plan: { custom: { nombre: 'x', dias: [{ n: 1, ex: ['no-es-ejercicio'] }] } } });
  assert(r.status === 422, 'estado ' + r.status);
});

// ---------- C. pagos ----------
test('C1 un checkout sin pagar no activa Pro', async () => {
  const u = nuevoUsuario(); await webhook('checkout.session.completed', checkout(u.id, { payment_status: 'unpaid' })); assert(!esPro(u.id), 'activó Pro sin cobro');
});
test('C2 un checkout pagado activa Pro', async () => {
  const u = nuevoUsuario(); const r = await webhook('checkout.session.completed', checkout(u.id)); assert(r.status === 200 && esPro(u.id));
});
test('C3 repetir un evento ya procesado no vuelve a activar Pro', async () => {
  const u = nuevoUsuario(); const a = await webhook('checkout.session.completed', checkout(u.id));
  await webhook('customer.subscription.deleted', suscripcion(u.id, { status: 'canceled' }));
  await webhook('checkout.session.completed', checkout(u.id), { id: a.id }); assert(!esPro(u.id), 'el reenvío reactivó Pro');
});
test('C4 un evento atrasado no revive una suscripción cancelada', async () => {
  const u = nuevoUsuario(); const t = Math.floor(Date.now() / 1000);
  await webhook('checkout.session.completed', checkout(u.id), { created: t - 100 });
  await webhook('customer.subscription.deleted', suscripcion(u.id, { status: 'canceled' }), { created: t });
  await webhook('customer.subscription.updated', suscripcion(u.id), { created: t - 50 }); assert(!esPro(u.id), 'volvió a Pro');
});
test('C5 cancelar otra suscripción antigua no quita Pro', async () => {
  const u = nuevoUsuario(); await webhook('checkout.session.completed', checkout(u.id));
  await webhook('customer.subscription.deleted', suscripcion(u.id, { id: 'sub_vieja_' + u.id, status: 'canceled' })); assert(esPro(u.id), 'perdió Pro');
});
test('C6 un cobro atrasado (past_due) conserva el acceso hasta fin de periodo', async () => {
  const u = nuevoUsuario(); await webhook('checkout.session.completed', checkout(u.id));
  await webhook('customer.subscription.updated', suscripcion(u.id));
  await webhook('customer.subscription.updated', suscripcion(u.id, { status: 'past_due' })); assert(esPro(u.id), 'perdió Pro en el acto');
});
test('C7 fin de periodo en items (API nueva de Stripe)', async () => {
  const u = nuevoUsuario(); await webhook('checkout.session.completed', checkout(u.id));
  const s = suscripcion(u.id); const fin = s.current_period_end; delete s.current_period_end; s.items = { data: [{ current_period_end: fin }] };
  await webhook('customer.subscription.updated', s); assert(usuarioBD(u.id).pro_hasta, 'pro_hasta quedó sin fecha');
});
test('C8 un usuario Pro que pulsa pagar va al portal, no crea otra suscripción', async () => {
  const { c } = await logueado({ plan: 'pro', stripe_customer: 'cus_ya' }); stripeLog.length = 0;
  await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') });
  assert(stripeLog.length === 1 && stripeLog[0].url.includes('billing_portal'), 'llamó a ' + (stripeLog[0] || {}).url);
});
test('C9 el checkout usa clave de idempotencia y reutiliza el cliente', async () => {
  const { u, c } = await logueado({ stripe_customer: 'cus_previo' }); stripeLog.length = 0;
  const csrf = await c.csrf('cuenta.php'); const uno = await c.form('pagar.php', { csrf }); const dos = await c.form('pagar.php', { csrf });
  // fase 1B: la segunda pulsación reutiliza la sesión guardada en vez de repetir la creación
  const creadas = stripeLog.filter(x => x.method === 'POST' && x.url.includes('checkout/sessions'));
  assert(creadas.length === 1 && uno.location === dos.location, 'sesiones creadas: ' + creadas.length);
  const [a] = creadas; assert(a.headers['idempotency-key'], 'sin idempotencia');
  assert(a.body.get('customer') === 'cus_previo' && a.body.get('subscription_data[metadata][uid]') === String(u.id), 'faltan cliente/metadata');
});
test('C10 borrar la cuenta cancela la suscripción en Stripe', async () => {
  const { u, c } = await logueado({ plan: 'pro', stripe_customer: 'cus_b', stripe_sub: 'sub_borrar' }); stripeLog.length = 0;
  await c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion: 'borrar', confirma: 'BORRAR', pw_borrar: u.pw });
  assert(stripeLog.some(x => x.method === 'DELETE' && x.url.includes('subscriptions/sub_borrar')), 'no se canceló');
  assert(sql('SELECT id FROM usuarios WHERE id = ?', [u.id]).length === 0, 'la cuenta sigue');
});
test('C11 si Stripe falla, la cuenta no se borra (evita cobros huérfanos)', async () => {
  const { u, c } = await logueado({ plan: 'pro', stripe_customer: 'cus_c', stripe_sub: 'sub_falla' }); stripeFalla = true;
  try { await c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion: 'borrar', confirma: 'BORRAR', pw_borrar: u.pw }); }
  finally { stripeFalla = false; }
  assert(sql('SELECT id FROM usuarios WHERE id = ?', [u.id]).length === 1, 'se borró con la suscripción viva');
});
test('C12 firma inválida o GET no cambian nada', async () => {
  const u = nuevoUsuario(); const r = await webhook('checkout.session.completed', checkout(u.id), { sig: 't=1,v1=00' });
  assert(r.status === 400 && !esPro(u.id)); const g = await new Cliente().req('stripe-webhook.php'); assert(g.status === 405, 'GET → ' + g.status);
});

test('C13 quien canceló antes de la migración puede volver a suscribirse', async () => {
  const { c } = await logueado({ stripe_customer: 'cus_antiguo', stripe_sub: 'sub_antigua' }); stripeLog.length = 0;   // plan free, sin estado guardado
  await c.form('pagar.php', { csrf: await c.csrf('cuenta.php') });
  // fase 1B: antes consulta las suscripciones; lo que importa es que crea la sesión de pago y no manda al portal
  assert(stripeLog.some(x => x.method === 'POST' && x.url.includes('checkout/sessions')) && !stripeLog.some(x => x.url.includes('billing_portal')), stripeLog.map(x => x.url).join(' '));
});

// ---------- D. Pro en servidor ----------
test('D1 el coach IA es Pro por defecto: un usuario gratis no lo ve ni lo usa', async () => {
  const { c } = await logueado(); const r = await c.req('generador.php'); assert(!r.text.includes('value="ia"'), 'botón IA visible a gratis');
});
test('D2 peticiones simultáneas no superan el límite gratis', async () => {
  // 8 sesiones distintas del mismo usuario (una sola sesión se serializa sola por el bloqueo de PHP)
  const u = nuevoUsuario(); const cs = [];
  for (let i = 0; i < 8; i++) { const c = new Cliente(); await c.entrar(u.email, u.pw); cs.push([c, await c.csrf('generador.php')]); }
  await Promise.all(cs.map(([c, csrf]) => c.form('generador.php', { csrf, modo: 'reglas', dias: '3' })));
  const n = Number(sql('SELECT COUNT(*) AS n FROM rutinas WHERE usuario_id = ?', [u.id])[0].n); assert(n === 3, 'se crearon ' + n);
});

// ---------- E. copias y restauración ----------
test('E1 la carpeta por defecto de copias queda fuera de la web', async () => {
  vaciar('sitio'); const web = TMP + '/sitio/public_html';
  fs.mkdirSync(web, { recursive: true }); fs.cpSync(APP, web + '/forja-app', { recursive: true });
  const out = execFileSync('php', [web + '/forja-app/bin/backup.php']).toString();
  const file = (out.match(/OK (\S+\.json\.gz(?:\.enc)?)/) || [])[1]; assert(file, out);
  assert(!fs.realpathSync(file).startsWith(fs.realpathSync(web) + '/'), 'copia dentro de public_html');
});
test('E2 copia y restauración devuelven exactamente los mismos datos', async () => {
  const dir = TMP + '/copias';
  const { c } = await logueado(); await c.api({ semana: 3, sets: { '2|1|0': set(42.5, 12) } });
  const q = () => JSON.stringify([sql('SELECT * FROM usuarios ORDER BY id'), sql('SELECT * FROM progreso ORDER BY usuario_id, semana'), sql('SELECT * FROM rutinas ORDER BY id')]);
  // fase 1B: al restaurar, un Pro de Stripe sin fecha recibe una provisional (R12); aquí se le pone antes de comparar
  sql("UPDATE usuarios SET pro_hasta = '2027-01-01 00:00:00' WHERE plan = 'pro' AND pro_hasta IS NULL AND stripe_sub IS NOT NULL");
  const antes = q();
  const file = php([APP + '/bin/backup.php', dir]).match(/OK (\S+\.json\.gz(?:\.enc)?)/)[1];
  sql('DELETE FROM progreso'); sql('DELETE FROM rutinas'); sql("UPDATE usuarios SET nombre = 'dañado'");
  php([APP + '/bin/restore.php', file, '--reemplazar']);
  assert(q() === antes, 'los datos no coinciden');
});
test('E3 restaurar no pisa datos sin --reemplazar y rechaza archivos corruptos', async () => {
  assert(fs.existsSync(APP + '/bin/restore.php'), 'no existe herramienta de restauración');
  const dir = TMP + '/copias2'; const file = php([APP + '/bin/backup.php', dir]).match(/OK (\S+\.json\.gz(?:\.enc)?)/)[1];
  let ok = false; try { php([APP + '/bin/restore.php', file]); } catch (e) { ok = true; } assert(ok, 'sobrescribió sin permiso');
  fs.writeFileSync(TMP + '/mala.json.gz', 'no es gzip'); ok = false;
  try { php([APP + '/bin/restore.php', TMP + '/mala.json.gz', '--reemplazar']); } catch (e) { ok = /no válida/.test(String(e.stderr)); }
  assert(ok, 'aceptó un archivo corrupto');
});

test('E4 la copia funciona con public/ instalado aparte (contenido en public_html)', async () => {
  vaciar('partida'); const d = TMP + '/partida'; fs.cpSync(APP, d, { recursive: true }); vaciar('partida/public');
  const out = php([d + '/bin/backup.php', TMP + '/copias-partida']); assert(/^OK /.test(out), out);
});

test('E5 una copia con el formato anterior (sin huella) se puede restaurar', async () => {
  const zlib = require('zlib'); const f = TMP + '/antigua.json.gz';
  fs.writeFileSync(f, zlib.gzipSync(JSON.stringify({ fecha: '2026-01-01', usuarios: [{ id: 1, email: 'vieja@ejemplo.test', nombre: 'Vieja', password_hash: 'x', plan: 'free', pro_hasta: null, stripe_customer: null, stripe_sub: null, creado: '2026-01-01 00:00:00' }], progreso: [{ usuario_id: 1, semana: 1, datos: '{}', actualizado: '2026-01-01 00:00:00' }], rutinas: [], reset_tokens: [] })));
  const previa = TMP + '/antes-e5'; const guardada = php([APP + '/bin/backup.php', previa]).match(/OK (\S+\.json\.gz(?:\.enc)?)/)[1];
  try { php([APP + '/bin/restore.php', f, '--reemplazar']); const x = sql('SELECT email, gen FROM usuarios'); assert(x.length === 1 && x[0].email === 'vieja@ejemplo.test' && Number(x[0].gen) === 0, JSON.stringify(x)); }
  finally { php([APP + '/bin/restore.php', guardada, '--reemplazar']); }
});

// ---------- F. registros y errores ----------
test('F1 los fallos de acceso quedan registrados sin el correo en claro', async () => {
  limpiarLimites(); const u = nuevoUsuario(); await new Cliente().entrar(u.email, 'mala');
  const dir = APP + '/var/log'; assert(fs.existsSync(dir), 'no hay carpeta de registros');
  const log = fs.readdirSync(dir).filter(f => f.endsWith('.log')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
  assert(log.includes('login_fallido'), 'sin registro'); assert(!log.includes(u.email), 'correo en claro en el registro'); limpiarLimites();
});
test('F2 un fallo de base de datos da un error genérico y queda registrado', async () => {
  vaciar('roto'); const roto = TMP + '/roto'; fs.cpSync(APP, roto, { recursive: true }); vaciar('roto/var');
  fs.writeFileSync(roto + '/config.php', "<?php return ['db_dsn'=>'sqlite:/no/existe/x.db','db_user'=>'','db_pass'=>''];");
  const port = Number(E.PORT) + 1; const srv = spawn('php', ['-d', 'display_errors=1', '-S', '127.0.0.1:' + port], { cwd: roto + '/public', stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 700));
  try {
    const c = new Cliente(`http://127.0.0.1:${port}/`); const csrf = await c.csrf('entrar.php');
    const r = await c.form('entrar.php', { csrf, email: 'a@ejemplo.test', password: 'x' });
    assert(r.status === 500, 'estado ' + r.status); assert(!/PDO|Stack trace|\/roto\/|sqlite/i.test(r.text), 'filtra detalles internos');
    assert(fs.existsSync(roto + '/var/log') && fs.readdirSync(roto + '/var/log').some(f => f.endsWith('.log')), 'no quedó registrado');
  } finally { srv.kill(); }
});

// ---------- G. migración ----------
test('G1 migrar una base de la versión anterior conserva los datos y es repetible', async () => {
  vaciar('mig'); const d = TMP + '/mig'; fs.cpSync(APP, d, { recursive: true });
  const viejo = ROOT + '/tests/fase1/schema-anterior.sql';   // esquema previo a la fase 1
  execFileSync('python3', [ROOT + '/tests/make_sqlite.py', d + '/v.db', viejo]);
  fs.writeFileSync(d + '/config.php', `<?php return ['db_dsn'=>'sqlite:${d}/v.db','db_user'=>'','db_pass'=>''];`);
  const q = s => sql(s, [], d + '/config.php');
  q("INSERT INTO usuarios (email,nombre,password_hash,plan,creado) VALUES ('v@ejemplo.test','V','h','free','2026-01-01 00:00:00')");
  q("INSERT INTO progreso (usuario_id,semana,datos,actualizado) VALUES (1,1,'{\"1|0|0\":{\"kg\":\"60\"}}','2026-01-02 00:00:00')");
  php([d + '/bin/migrar.php']); php([d + '/bin/migrar.php']);
  assert(q('SELECT datos FROM progreso')[0].datos.includes('60'), 'datos perdidos'); assert(q('SELECT gen, stripe_ts FROM usuarios')[0].gen == 0, 'sin columnas nuevas');
  q('SELECT * FROM intentos'); q('SELECT * FROM stripe_eventos'); q('SELECT * FROM progreso_historial');
});

(async () => {
  await new Promise(r => mock.listen(Number(E.STRIPE_PORT), r));
  for (const [name, fn] of tests) {
    if (E.SOLO && !name.startsWith(E.SOLO)) continue;
    total++;
    try { await fn(); console.log('ok   ' + name); }
    catch (e) { fails++; console.log('FAIL ' + name + '  ·  ' + String(e.message).split('\n')[0].slice(0, 120)); }
  }
  console.log(`\n${total - fails}/${total} pruebas pasan`);
  mock.close(); process.exit(fails ? 1 : 0);
})();
