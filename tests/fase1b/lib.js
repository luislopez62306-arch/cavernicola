// Utilidades de las pruebas de la fase 1B (las lanza tests/run-fase1b.sh). Datos 100 % ficticios.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { execFileSync, spawn, spawnSync } = require('child_process');
const E = process.env;
const B = E.BASE, APP = E.APP, CFG = APP + '/config.php', TMP = E.TMPD, ROOT = E.ROOT;
const tests = []; const test = (nombre, fn) => tests.push([nombre, fn]);
const assert = (c, m) => { if (!c) throw new Error(m || 'condición falsa'); };
const espera = ms => new Promise(r => setTimeout(r, ms));

const php = (args, env) => execFileSync('php', args, { stdio: ['pipe', 'pipe', 'pipe'], env: { ...E, ...env } }).toString();
/** Ejecuta un script de consola sin lanzar excepción: {code, out} (salida y errores juntos). */
// Asíncrono: el Stripe falso vive en este proceso y debe poder contestar mientras el script corre.
const cli = (args, env) => new Promise(res => {
  const h = spawn('php', ['-d', `sendmail_path=cat >> ${E.MAIL}`, ...args], { env: { ...E, ...env } }); let out = '';
  h.stdout.on('data', d => out += d); h.stderr.on('data', d => out += d); h.on('close', code => res({ code, out }));
});
const sql = (q, p = [], cfg = CFG) => JSON.parse(php([ROOT + '/tests/fase1/sql.php', cfg, q, JSON.stringify(p)]));
const hashPw = pw => JSON.parse(php([ROOT + '/tests/fase1/sql.php', CFG, 'hash', pw]));
const fecha = (ms = 0) => { const d = new Date(Date.now() + ms), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

let seq = 0;
function nuevoUsuario(extra = {}) {
  const email = `ficticio${Date.now()}_${++seq}@ejemplo.test`, pw = 'Clave-ficticia-123';
  sql('INSERT INTO usuarios (email, nombre, password_hash, plan, creado) VALUES (?, ?, ?, ?, ?)', [email, 'Ficticia', hashPw(pw), 'free', '2026-01-01 00:00:00']);
  const id = Number(sql('SELECT id FROM usuarios WHERE email = ?', [email])[0].id);
  for (const [k, v] of Object.entries(extra)) sql(`UPDATE usuarios SET ${k} = ? WHERE id = ?`, [v, id]);
  return { id, email, pw };
}
const usuarioBD = id => sql('SELECT * FROM usuarios WHERE id = ?', [id])[0];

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
  async api(body) { if (!this.token) this.token = await this.csrf('app.php'); const r = await this.req('api/progreso.php', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf': this.token }, body: JSON.stringify(body) }); let j = null; try { j = JSON.parse(r.text); } catch (e) {} return { status: r.status, json: j }; }
  async leer() { const r = await this.req('api/progreso.php'); return JSON.parse(r.text); }
  async sesionActiva() { return (await this.req('api/progreso.php')).status === 200; }
}
const logueado = async (extra) => { const u = nuevoUsuario(extra); const c = new Cliente(); const r = await c.entrar(u.email, u.pw); assert(r.status === 302, 'login falló: ' + r.status); return { u, c }; };
const limpiarLimites = () => sql('DELETE FROM intentos');
const correos = () => (fs.existsSync(E.MAIL) ? fs.readFileSync(E.MAIL, 'utf8') : '');
const vaciarCorreo = () => fs.writeFileSync(E.MAIL, '');
const consentir = u => sql("INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, 'salud', '1', 1, ?)", [u.id, fecha()]);

async function correr() {
  const solo = E.SOLO || ''; let fallos = 0, total = 0;
  for (const [n, f] of tests) {
    if (solo && !new RegExp('^(' + solo + ')').test(n)) continue;
    total++;
    try { limpiarLimites(); if (await f() === 'omitida') { total--; console.log('skip ' + n + '  ·  requiere MariaDB; NO verificada en esta ejecución'); } else console.log('ok   ' + n); }
    catch (e) { fallos++; console.log('FAIL ' + n + '  ·  ' + String(e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)); }
  }
  console.log(`\n${total - fallos}/${total} pruebas pasan`);
  return fallos;
}
module.exports = { fs, path, crypto, execFileSync, spawnSync, E, B, APP, CFG, TMP, ROOT, test, correr, assert, espera, php, cli, sql, hashPw, fecha, nuevoUsuario, usuarioBD, Cliente, logueado, limpiarLimites, correos, vaciarCorreo, consentir };

// ---------- navegador ----------
async function abrir(u) {
  const { chromium } = require('playwright');
  global.navegador = global.navegador || await chromium.launch();
  const ctx = await global.navegador.newContext(); if (!(u && u.vistas)) await ctx.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const p = await ctx.newPage(); const errores = [];
  p.on('pageerror', e => errores.push('JS: ' + e.message)); p.on('console', m => { if (/Content Security Policy/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
  await entrarEn(p, u);
  return { ctx, p, errores };
}
async function entrarEn(p, u) {
  await p.goto(B + 'entrar.php'); await p.fill('#email', u.email); await p.fill('#password', u.pw);
  await p.click('button[type=submit]'); await p.waitForURL('**/app.php'); await listo(p);
}
const listo = p => p.waitForFunction(() => /Guardado en tu cuenta/.test(document.querySelector('#saveState').textContent), null, { timeout: 10000 });
const semanaBD = (u, w) => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = ?', [u.id, w])[0] || { datos: '{}' }).datos);
Object.assign(module.exports, { abrir, entrarEn, listo, semanaBD });
