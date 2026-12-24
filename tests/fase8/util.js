// Utilidades de la fase 8, encima de las de la 7. Las imágenes son formas de colores generadas aquí; no hay fotos de personas.
const U = require('../fase7/util'), { APP, TMP, assert, sql, permitir, logueado, hace } = U, fs = require('fs'), path = require('path'), cp = require('child_process');
const DIR = path.join(path.dirname(APP), 'fotos-rir'), CLAVES = path.join(path.dirname(APP), 'claves-rir'), KF = CLAVES + '/fotos.key', KB = CLAVES + '/backup.key';
const gd = (w, h, f = 'jpeg', color = '200,30,30') => { const a = `${TMP}/i${Math.random()}.bin`; cp.execFileSync('php', ['-r', `$i=imagecreatetruecolor(${w},${h});imagefill($i,0,0,imagecolorallocate($i,${color}));imagefilledrectangle($i,0,0,${w >> 1},${h >> 1},imagecolorallocate($i,0,0,255));image${f}($i,'${a}');`]); return fs.readFileSync(a); };
const sube = async (c, buf, x = {}) => { if (!c.token) c.token = await c.csrf('app.php'); const f = new FormData(); f.set('foto', new Blob([buf]), x.nombre || 'foto.jpg'); f.set('fecha', x.fecha || hace(0)); f.set('vista', x.vista || 'frente'); const r = await c.req('api/fotos.php', { method: 'POST', headers: { 'x-csrf': c.token }, body: f }); let j = null; try { j = JSON.parse(r.text); } catch (e) {} return { status: r.status, j, text: r.text }; };
const bytes = async (c, id) => { const r = await fetch(U.B + 'api/fotos.php?id=' + id, { headers: { cookie: Object.entries(c.jar).map(([k, v]) => k + '=' + v).join('; ') } }); return { status: r.status, b: Buffer.from(await r.arrayBuffer()) }; };
const ruta = (u, id) => `${DIR}/${u.id}/${id}.jpg`;
/** Cuenta con permiso y n fotos subidas: {u, c, ids, orig}. */
const conFotos = async (n = 1) => { const { u, c } = await logueado(); permitir(u, 'fotos'); const ids = [], orig = []; for (let i = 0; i < n; i++) { const r = await sube(c, gd(300, 300 + i * 10)); assert(r.status === 201, r.text); ids.push(r.j.id); orig.push((await bytes(c, r.j.id)).b); } return { u, c, ids, orig }; };
module.exports = Object.assign({}, U, { DIR, CLAVES, KF, KB, gd, sube, bytes, ruta, conFotos });
// ---- navegador ----
const espera = U.espera, plan0 = u => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0] || { datos: '{}' }).datos), sem = (u, w) => JSON.parse((sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = ?', [u.id, w])[0] || { datos: '{}' }).datos);
const semilla = (u, w, d) => sql('INSERT INTO progreso (usuario_id, semana, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, w, JSON.stringify(d), U.fecha()]);
const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await espera(350); };
const movil = async (u, ancla = 'plan', ancho = 390) => { const x = await U.abrir(Object.assign(u, { vistas: true })); await x.p.setViewportSize({ width: ancho, height: 844 }); await ir(x.p, ancla); return x; };
const fin = async x => { U.sinErrores(x); await x.ctx.close(); };
Object.assign(module.exports, { plan0, sem, semilla, ir, movil, fin });
