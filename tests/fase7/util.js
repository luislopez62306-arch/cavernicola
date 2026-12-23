// Utilidades de los módulos de la fase 7. Datos ficticios.
const L = require('../fase4/comun'), { sql, assert, fecha } = L;
const hace = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const TIPO = { nutri: 'nutricion', desc: 'descanso' };
const permitir = (u, tipo, si = 1) => sql('INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, ?, ?, ?, ?)', [u.id, tipo, '1', si, fecha()]);
const regs = (u, m) => Object.fromEntries(sql('SELECT clave, datos FROM registros WHERE usuario_id = ? AND modulo = ? ORDER BY clave', [u.id, m]).map(f => [f.clave, JSON.parse(f.datos)]));
const poner = (u, m, mapa) => Object.entries(mapa).forEach(([k, v]) => sql('INSERT INTO registros (usuario_id, modulo, clave, datos, actualizado) VALUES (?, ?, ?, ?, ?)', [u.id, m, k, JSON.stringify(v), fecha()]));
const mod = async (c, m, cambios, marca = 0, extra = {}) => { if (!c.token) c.token = await c.csrf('app.php'); const r = await c.req('api/modulos.php', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf': c.token }, body: JSON.stringify(Object.assign({ m, marca, cambios }, extra)) }); let j = null; try { j = JSON.parse(r.text); } catch (e) {} return { status: r.status, j, text: r.text }; };
const lee = async (c, q) => { const r = await c.req('api/modulos.php?' + q); return JSON.parse(r.text); };
const F = { n: 'Frijol negro cocido', a: 'u16015', e: 'h', g: 172, u: 'taza', q: 1, v: [132, 8.86, 23.71, 0.54, 8.7] };
const D = (c = 'com', x = {}) => Object.assign({ c }, F, x);
module.exports = Object.assign({}, L, { hace, permitir, regs, poner, mod, lee, F, D, TIPO });
