// Fase 7B en el servidor: autorización, validación, conflictos, aislamiento, topes, exportación y borrado.
const U = require('./util'), { test, assert, sql, logueado, hace, permitir, regs, poner, mod, lee, F, D, Cliente, conConfig, php, APP, TMP, fecha } = U;
const hoy = hace(0), K = id => `d|${hoy}|${id}`;

test('NS1 sin autorización no se lee ni se guarda; con ella sí; retirarla lo oculta sin borrarlo', async () => {
  const { u, c } = await logueado(); let r = await mod(c, 'nutri', { [K('aaaa')]: { v: D() } }); assert(r.status === 403 && r.j.sin_permiso && !Object.keys(regs(u, 'nutri')).length, r.text);
  assert((await mod(c, 'nutri', null, 0, { accion: 'permitir' })).status === 422, 'sin aceptar'); assert((await mod(c, 'nutri', null, 0, { accion: 'permitir', acepto: true })).j.ok);
  r = await mod(c, 'nutri', { [K('aaaa')]: { v: D() } }); assert(r.status === 200 && r.j.total === 1, r.text); let l = await lee(c, 'm=nutri'); assert(l.permitido && l.registros[K('aaaa')].g === 172, JSON.stringify(l));
  const csrf = await c.csrf('cuenta.php'); await c.form('cuenta.php', { csrf, accion: 'mod_no', tipo: 'nutricion' }); l = await lee(c, 'm=nutri'); assert(!l.permitido && l.total === 1 && !Object.keys(l.registros).length, JSON.stringify(l));
  assert((await mod(c, 'nutri', { [K('bbbb')]: { v: D() } })).status === 403 && Object.keys(regs(u, 'nutri')).length === 1);
});
test('NS2 valida cada campo: lo desconocido se descarta y lo imposible se rechaza', async () => {
  const { u, c } = await logueado(); permitir(u, 'nutricion'); const malas = { 'd|2026-13-01|aaaa': D(), [K('x')]: D(), [K('aaa1')]: D('merienda'), [K('aaa2')]: D('com', { g: -5 }), [K('aaa3')]: D('com', { v: [100, 60, 60, 0, 0] }), [K('aaa4')]: D('com', { v: [null, null, null, null, 1] }), [K('aaa5')]: D('com', { g: '100' }), 'o': { k: 800 }, 'z|1': { t: 1 }, [`d|${hace(-30)}|aaaa`]: D(), ['h|' + hoy]: { ml: 1e9 }, 'r|aaaa': { n: 'x', i: [] } };
  const r = await mod(c, 'nutri', Object.fromEntries(Object.entries(malas).map(([k, v]) => [k, { v }]))); assert(r.j.invalidas.length === Object.keys(malas).length && !Object.keys(regs(u, 'nutri')).length, r.text);
  await mod(c, 'nutri', { [K('buen')]: { v: D('com', { n: ' <b>x</b>\u0000 ', malo: 1, uid: 9 }) }, 'a|avena1': { v: { n: 'Avena de marca', v: [380, 13, 60, 7, null], e: 'c', u: [['porción', 40], ['', 3]] } }, 'o': { v: { cal: 0, p: 140 } } });
  const g = regs(u, 'nutri'); assert(!('malo' in g[K('buen')]) && !('uid' in g[K('buen')]) && g[K('buen')].n === '<b>x</b>' && g['a|avena1'].v[4] === null && g['a|avena1'].u.length === 1 && g.o.p === 140 && !('k' in g.o), JSON.stringify(g));
});
test('NS3 dos dispositivos: los cambios en campos distintos se combinan, borrar no pisa una edición ajena y reintentar no duplica', async () => {
  const { u, c } = await logueado(), c2 = new Cliente(); await c2.entrar(u.email, u.pw); permitir(u, 'nutricion'); const o0 = { cal: 1, agua: 0, p: 120 }; await mod(c, 'nutri', { o: { v: o0 }, [K('aaaa')]: { v: D() } });
  await mod(c, 'nutri', { o: { v: Object.assign({}, o0, { p: 150 }), b: o0 } }); const r = await mod(c2, 'nutri', { o: { v: Object.assign({}, o0, { cal: 0 }), b: o0 } }); assert(r.j.actuales.o.p === 150 && r.j.actuales.o.cal === 0, r.text); assert(regs(u, 'nutri').o.p === 150);
  const base = regs(u, 'nutri')[K('aaaa')]; await mod(c, 'nutri', { [K('aaaa')]: { v: D('com', { g: 90, q: 0.5 }), b: base } }); const d = await mod(c2, 'nutri', { [K('aaaa')]: { v: null, b: base } }); assert(d.j.actuales[K('aaaa')].g === 90 && regs(u, 'nutri')[K('aaaa')], 'perdió la edición');
  const x = { [K('bbbb')]: { v: D('cen') } }; await Promise.all([mod(c, 'nutri', x), mod(c2, 'nutri', x), mod(c, 'nutri', x)]); assert(Object.keys(regs(u, 'nutri')).length === 3);
});
test('NS4 cada cuenta ve solo lo suyo y hace falta sesión y token', async () => {
  const a = await logueado(), b = await logueado(); permitir(a.u, 'nutricion'); permitir(b.u, 'nutricion'); await mod(b.c, 'nutri', { [K('bbbb')]: { v: D() } });
  const l = await lee(a.c, `m=nutri&uid=${b.u.id}&usuario_id=${b.u.id}`); assert(!Object.keys(l.registros).length); await mod(a.c, 'nutri', { [K('bbbb')]: { v: null } }, 0, { uid: b.u.id }); assert(Object.keys(regs(b.u, 'nutri')).length === 1);
  assert((await new Cliente().req('api/modulos.php?m=nutri')).status === 401); const s = await a.c.req('api/modulos.php', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ m: 'nutri', marca: 0, cambios: {} }) }); assert(s.status >= 400 && s.status < 500, 'sin CSRF: ' + s.status); assert((await a.c.req('api/modulos.php?m=otro')).status === 404 && (await a.c.req('api/modulos.php?m[]=nutri')).status === 404);
});
test('NS5 más de una página se lee entera, los rangos por fecha son exactos y el tope avisa sin borrar', async () => {
  const { u, c } = await logueado(); permitir(u, 'nutricion'); for (let l = 0; l < 6; l++) { const x = {}; for (let i = 0; i < 100; i++) x[`d|${hace(l * 10 + (i % 10))}|e${String(i).padStart(4, '0')}`] = { v: D() }; assert((await mod(c, 'nutri', x)).status === 200); }
  await mod(c, 'nutri', { 'f|u16015': { v: { t: 1 } }, 'a|zzzz': { v: { n: 'Z', v: [1, 0, 0, 0, 0] } } }); let desde = '', n = 0, vueltas = 0; do { const p = await lee(c, 'm=nutri&desde=' + encodeURIComponent(desde)); n += Object.keys(p.registros).length; desde = p.sigue; vueltas++; } while (desde); assert(n === 602 && vueltas === 2, n + ' en ' + vueltas);
  const r = await lee(c, `m=nutri&desde=${encodeURIComponent('d|' + hace(4))}&hasta=${encodeURIComponent('d}')}`); assert(Object.keys(r.registros).length === 50 && Object.keys(r.registros).every(k => k.slice(2, 12) >= hace(4)), Object.keys(r.registros).length);
  await conConfig({ nutricion_max: 602 }, async () => { const t = await mod(c, 'nutri', { [K('nueva1')]: { v: D() }, 'f|u16015': { v: { t: 1 } } }); assert(t.j.sin_sitio.length === 1 && t.j.total === 602 && t.j.max === 602, t.text); }); assert(Object.keys(regs(u, 'nutri')).length === 602);
  const muchos = {}; for (let i = 0; i < 201; i++) muchos['f|x' + i] = { v: { t: 1 } }; assert((await mod(c, 'nutri', muchos)).status === 413);
});
test('NS6 exportar incluye los registros; borrar los elimina, avisa a los demás dispositivos y no toca el entrenamiento', async () => {
  const { u, c } = await logueado(); permitir(u, 'nutricion'); await c.api({ semana: 1, sets: { '1|0|0': { kg: '60', r: '8', ok: true } } }); await mod(c, 'nutri', { [K('aaaa')]: { v: D() }, 'o': { v: { cal: 1, p: 130 } } });
  sql("INSERT INTO coach_memoria (usuario_id, texto, creado) VALUES (?, 'Como 130 g de proteína', ?), (?, 'Entreno por la mañana', ?)", [u.id, fecha(), u.id, fecha()]);
  const e = JSON.parse((await c.form('exportar.php', { csrf: await c.csrf('cuenta.php') })).text); assert(e.alimentacion_y_descanso.length === 2 && e.alimentacion_y_descanso.some(f => f.datos.n === F.n) && Array.isArray(e.historial_ejercicios), JSON.stringify(e.alimentacion_y_descanso));
  const csrf = await c.csrf('cuenta.php'); await c.form('cuenta.php', { csrf, accion: 'mod_borrar', tipo: 'nutricion' }); assert(Object.keys(regs(u, 'nutri')).length === 2, 'borró sin la casilla'); await c.form('cuenta.php', { csrf, accion: 'mod_borrar', tipo: 'nutricion', acepto: '1' });
  assert(!Object.keys(regs(u, 'nutri')).length && sql('SELECT texto FROM coach_memoria WHERE usuario_id = ?', [u.id]).length === 1); const r = await mod(c, 'nutri', { [K('bbbb')]: { v: D() } }, 0); assert(r.status === 409 && r.j.borrado > 0, r.text); assert((await mod(c, 'nutri', { [K('bbbb')]: { v: D() } }, r.j.borrado)).status === 200);
  const p = await c.leer(); assert(p.progreso.w1['1|0|0'].kg === '60');
});
test('NS7 la copia de seguridad guarda y restaura los registros; borrar la cuenta los elimina', async () => {
  const { u, c } = await logueado(); permitir(u, 'nutricion'); await mod(c, 'nutri', { [K('aaaa')]: { v: D() } }); const antes = JSON.stringify(regs(u, 'nutri')); const f = php([APP + '/bin/backup.php', TMP + '/n7']).match(/OK (\S+\.enc)/)[1]; sql('DELETE FROM registros'); php([APP + '/bin/restore.php', f, '--reemplazar']); assert(JSON.stringify(regs(u, 'nutri')) === antes, 'no se restauró igual: ' + JSON.stringify(regs(u, 'nutri')));
  await c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion: 'borrar', confirma: 'BORRAR', pw_borrar: u.pw }); assert(!U.usuarioBD(u.id), 'la cuenta sigue'); if (process.env.MYSQL_DSN) assert(!Object.keys(regs(u, 'nutri')).length, 'quedaron registros');   // SQLite no aplica ON DELETE CASCADE aquí: se comprueba en MariaDB
});
test('NS8 compartir con el coach IA es una autorización aparte y se retira junto con el módulo', async () => {
  const { u, c } = await logueado(); const ult = t => { const f = sql('SELECT otorgado FROM consentimientos WHERE usuario_id = ? AND tipo = ? ORDER BY id DESC LIMIT 1', [u.id, t])[0]; return f ? Number(f.otorgado) : null; }; let csrf = await c.csrf('cuenta.php'); const manda = d => c.form('cuenta.php', Object.assign({ csrf }, d));
  await manda({ accion: 'mod_si', tipo: 'nutricion', acepto: '1' }); assert(ult('nutricion') === 1 && ult('coach_nutri') === null); await manda({ accion: 'mod_si', tipo: 'coach_nutri', acepto: '1' }); assert(ult('coach_nutri') === 1); await manda({ accion: 'mod_no', tipo: 'nutricion' }); assert(ult('nutricion') === 0 && ult('coach_nutri') === 0); await manda({ accion: 'mod_si', tipo: 'salud', acepto: '1' }); assert(ult('salud') === null, 'tipo ajeno');
});
