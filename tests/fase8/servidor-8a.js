// Fase 8.1 y 8.7: cifrado de fotografías, claves, copias entre versiones, panel, registro y revocación.
const U = require('./util'), { test, assert, sql, cli, logueado, permitir, conAjustes, Cliente, APP, TMP, DIR, KF, gd, sube, bytes, ruta, conFotos, fecha } = U, fs = require('fs'), zlib = require('zlib');
const bin = (n, ...a) => cli([`${APP}/bin/${n}.php`, ...a]), alerta = c => sql('SELECT id FROM alertas WHERE codigo = ? AND resuelta IS NULL', [c]).length;
const copia = async d => { const r = await bin('backup', `${TMP}/${d}`); const m = r.out.match(/OK (\S+\.enc)/); assert(m, r.out); return m[1]; };

test('FA1 la foto se guarda cifrada: en el disco no hay ni cabecera JPEG ni un trozo de la imagen, y su dueño la ve igual', async () => {
  const { u, c, ids, orig } = await conFotos(); const b = fs.readFileSync(ruta(u, ids[0])); assert(b.subarray(0, 7).toString() === 'RIRFT1\n' && !b.includes(Buffer.from([0xff, 0xd8, 0xff])) && !b.includes(orig[0].subarray(100, 140)), 'se ve la imagen');
  assert(orig[0][0] === 0xff && orig[0][1] === 0xd8 && orig[0].length + 7 + 8 + 24 + 16 === b.length); assert((fs.statSync(KF).mode & 0o77) === 0 && !KF.startsWith(APP + '/') && !KF.startsWith(DIR), 'clave mal guardada'); assert(!fs.existsSync(ruta(u, ids[0]) + '.tmp'));
});
test('FA2 un byte cambiado, o el archivo de otra foto u otra cuenta en su sitio, no se abre y deja una alerta', async () => {
  const a = await conFotos(2), b = await conFotos(1); const f = ruta(a.u, a.ids[0]), bien = fs.readFileSync(f); sql("DELETE FROM alertas WHERE codigo = 'foto_danada'");
  for (const p of [20, 60, bien.length - 3]) { const m = Buffer.from(bien); m[p] ^= 1; fs.writeFileSync(f, m); assert((await bytes(a.c, a.ids[0])).status === 404, 'abrió con el byte ' + p); }
  assert(alerta('foto_danada')); for (const x of [ruta(a.u, a.ids[1]), ruta(b.u, b.ids[0])]) { fs.copyFileSync(x, f); assert((await bytes(a.c, a.ids[0])).status === 404, 'aceptó otra foto'); }
  fs.writeFileSync(f, bien.subarray(0, 30)); assert((await bytes(a.c, a.ids[0])).status === 404); fs.writeFileSync(f, bien); assert((await bytes(a.c, a.ids[0])).b.equals(a.orig[0]));
});
test('FA3 si la clave desaparece no se crea otra en silencio: no se puede subir, se avisa y al devolverla todo vuelve', async () => {
  const { c, ids, orig } = await conFotos(); const k = fs.readFileSync(KF); fs.rmSync(KF);
  try {
    assert((await bytes(c, ids[0])).status === 404 && (await sube(c, gd(310, 310))).status === 503 && !fs.existsSync(KF) && alerta('clave_fotos_falta')); const s = await bin('requisitos'); assert(/fotograf[ií]as.*falta la clave/i.test(s.out), s.out); assert((await bin('fotos', 'rotar')).code === 1 && !fs.existsSync(KF));
    fs.writeFileSync(KF, 'basura\n'); assert((await sube(c, gd(310, 310))).status === 503 && fs.readFileSync(KF, 'utf8') === 'basura\n');
  } finally { fs.writeFileSync(KF, k, { mode: 0o600 }); }
  assert((await bytes(c, ids[0])).b.equals(orig[0]) && (await sube(c, gd(310, 310))).status === 201);
});
test('FA4 las fotos anteriores, sin cifrar, se siguen viendo y se cifran con la orden o con la copia diaria', async () => {
  const { u, c, ids, orig } = await conFotos(2); ids.forEach((id, i) => fs.writeFileSync(ruta(u, id), orig[i])); assert((await bytes(c, ids[0])).b.equals(orig[0]), 'no la enseña');
  let r = await bin('fotos', 'estado'); assert(/Sin cifrar: 2/.test(r.out), r.out); r = await bin('fotos', 'cifrar'); assert(r.code === 0 && /Cifradas ahora: 2/.test(r.out), r.out); assert(fs.readFileSync(ruta(u, ids[0])).subarray(0, 6).toString() === 'RIRFT1' && (await bytes(c, ids[1])).b.equals(orig[1])); assert(/ahora: 0/.test((await bin('fotos', 'cifrar')).out));
  fs.writeFileSync(ruta(u, ids[0]), orig[0]); await copia('fa4'); assert(fs.readFileSync(ruta(u, ids[0])).subarray(0, 6).toString() === 'RIRFT1' && (await bytes(c, ids[0])).b.equals(orig[0]), 'la copia no la cifró');
});
test('FA5 cambiar la clave vuelve a cifrar todo sin perder ninguna; la antigua no se retira antes de una hora', async () => {
  const { u, c, ids, orig } = await conFotos(2); const id0 = fs.readFileSync(KF, 'utf8').slice(0, 8); let r = await bin('fotos', 'rotar'); assert(r.code === 0, r.out); const l = fs.readFileSync(KF, 'utf8').trim().split('\n'); assert(l.length >= 2 && !l[0].startsWith(id0) && l[1].startsWith(id0) && !l.some(x => r.out.includes(x.slice(9))), r.out);
  assert(fs.readFileSync(ruta(u, ids[0])).subarray(7, 15).toString() === l[0].slice(0, 8)); for (const i of [0, 1]) assert((await bytes(c, ids[i])).b.equals(orig[i])); assert((await bin('fotos', 'retirar')).code === 1);
  sql("UPDATE sistema SET actualizado = ? WHERE clave = 'clave_fotos'", [fecha(-2 * 36e5)]); r = await bin('fotos', 'retirar'); assert(r.code === 0 && fs.readFileSync(KF, 'utf8').trim().split('\n').length === 1, r.out); assert((await bytes(c, ids[0])).b.equals(orig[0]) && (await sube(c, gd(333, 333))).status === 201);
});
test('FA6 clave perdida para siempre: se confirma, se crea otra y las fotos vuelven de la copia sin tocar la base', async () => {
  const { u, c, ids, orig } = await conFotos(2); const f = await copia('fa6'), n = sql('SELECT COUNT(*) AS n FROM usuarios')[0].n; assert((await bin('fotos', 'perdida', '--confirmo')).code === 1, 'la dio por perdida teniéndola'); const k = fs.readFileSync(KF, 'utf8'); fs.rmSync(KF);
  assert((await bin('fotos', 'perdida')).code === 1 && !fs.existsSync(KF)); let r = await bin('fotos', 'perdida', '--confirmo'); assert(r.code === 0 && fs.readFileSync(KF, 'utf8') !== k, r.out); assert((await bytes(c, ids[0])).status === 404); r = await bin('restore', f, '--solo-fotos'); assert(r.code === 0 && /No se ha tocado la base/.test(r.out), r.out);
  for (const i of [0, 1]) assert((await bytes(c, ids[i])).b.equals(orig[i]), 'no volvió la ' + i); assert(fs.readFileSync(ruta(u, ids[0])).subarray(0, 6).toString() === 'RIRFT1' && sql('SELECT COUNT(*) AS n FROM usuarios')[0].n === n);
});
test('FA7 para volver a la fase 7 se pueden descifrar, solo confirmándolo', async () => {
  const { u, c, ids, orig } = await conFotos(); assert((await bin('fotos', 'descifrar')).code === 1 && fs.readFileSync(ruta(u, ids[0])).subarray(0, 6).toString() === 'RIRFT1'); const r = await bin('fotos', 'descifrar', '--confirmo'); assert(r.code === 0 && fs.readFileSync(ruta(u, ids[0])).equals(orig[0]), r.out); assert((await bytes(c, ids[0])).status === 200); await bin('fotos', 'cifrar');
});
test('FA8 servidor nuevo: base, claves de fotos y carpeta vacías; la copia lo devuelve todo y queda cifrado con una clave nueva', async () => {
  const { u, c, ids, orig } = await conFotos(2); const f = await copia('fa8'); assert(fs.readdirSync(`${TMP}/fa8/fotos`).every(x => fs.readFileSync(`${TMP}/fa8/fotos/${x}`).subarray(0, 6).toString() === 'RIRBK2')); fs.rmSync(DIR, { recursive: true }); fs.rmSync(KF); sql("DELETE FROM sistema WHERE clave = 'clave_fotos'"); sql('DELETE FROM usuarios');
  const r = await bin('restore', f); assert(r.code === 0 && !/AVISO/.test(r.out), r.out); const c2 = new Cliente(); await c2.entrar(u.email, u.pw); for (const i of [0, 1]) assert((await bytes(c2, ids[i])).b.equals(orig[i])); assert(fs.readFileSync(ruta(u, ids[0])).subarray(0, 6).toString() === 'RIRFT1');
});
test('FA9 dos primeras subidas a la vez crean una sola clave y las dos fotos se abren', async () => {
  const a = await logueado(), b = await logueado(); [a, b].forEach(x => permitir(x.u, 'fotos')); await copia('fa9'); fs.rmSync(KF, { force: true }); sql("DELETE FROM sistema WHERE clave = 'clave_fotos'"); sql('DELETE FROM fotos'); for (const x of [a, b]) x.c.token = await x.c.csrf('app.php'); fs.rmSync(KF, { force: true }); sql("DELETE FROM sistema WHERE clave = 'clave_fotos'");
  const r = await Promise.all([a, b, a, b].map((x, i) => sube(x.c, gd(300, 300 + i * 10)))); assert(r.every(x => x.status === 201), r.map(x => x.text).join()); assert(fs.readFileSync(KF, 'utf8').trim().split('\n').length === 1); for (const [i, x] of [a, b, a, b].entries()) assert((await bytes(x.c, r[i].j.id)).status === 200, 'no se abre la ' + i);
});
test('FA10 PNG y WebP con textos, y JPEG con comentarios, pierden cualquier metadato', async () => {
  const { u, c } = await logueado(); permitir(u, 'fotos'); const S = 'SECRETO-UBICACION-19.4326'; const trozo = (t, d) => { const b = Buffer.concat([Buffer.from(t, 'latin1'), d]), l = Buffer.alloc(4), z = Buffer.alloc(4); l.writeUInt32BE(d.length); z.writeUInt32BE(zlib.crc32 ? zlib.crc32(b) >>> 0 : 0); return Buffer.concat([l, b, z]); };
  const png = gd(300, 200, 'png'), p2 = Buffer.concat([png.subarray(0, 33), trozo('tEXt', Buffer.from('Comment\0' + S)), png.subarray(33)]); const w = gd(300, 210, 'webp'), ex = Buffer.from(S.padEnd(26) + '  '), h = Buffer.alloc(8); h.write('XMP ', 'latin1'); h.writeUInt32LE(ex.length, 4); const w2 = Buffer.concat([w, h, ex]); w2.writeUInt32LE(w2.length - 8, 4);
  const j = gd(300, 220), com = Buffer.concat([Buffer.from([0xff, 0xfe, 0, S.length + 2]), Buffer.from(S)]), xmp = Buffer.from('http://ns.adobe.com/xap/1.0/\0<x>' + S + '</x>'), j2 = Buffer.concat([j.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, xmp.length + 2]), xmp, com, j.subarray(2)]);
  for (const [n, b] of [['png', p2], ['webp', w2], ['jpeg', j2]]) { assert(b.includes(S)); const r = await sube(c, b); assert(r.status === 201, n + r.text); const o = (await bytes(c, r.j.id)).b; assert(o[0] === 0xff && !o.includes('SECRETO') && !o.includes('adobe') && !o.includes('Exif'), 'quedó algo en ' + n); }
});

// Seis procesos a la vez, doce rondas desde cero: nadie debe creer que la clave falta porque otro la esté creando.
const carrera = async (tipo, archivo, marca) => {
  const guardada = fs.existsSync(archivo) ? fs.readFileSync(archivo) : null, previa = sql('SELECT valor FROM sistema WHERE clave = ?', [marca]), malas = [];
  for (let i = 0; i < 12; i++) {
    fs.rmSync(archivo, { force: true }); sql('DELETE FROM sistema WHERE clave = ?', [marca]); const hora = Date.now() / 1000 + 0.35;
    const r = (await Promise.all([1, 2, 3, 4, 5, 6].map(() => cli([__dirname + '/carrera-clave.php', APP, tipo, String(hora)])))).map(x => x.out.trim());
    if (new Set(r).size !== 1 || !r[0].startsWith('ok ') || fs.readFileSync(archivo, 'utf8').trim().split('\n').length !== 1) malas.push(r.join(' / '));
  }
  sql('DELETE FROM sistema WHERE clave = ?', [marca]); if (guardada) { fs.writeFileSync(archivo, guardada, { mode: 0o600 }); if (previa[0]) sql('INSERT INTO sistema (clave, valor, actualizado) VALUES (?, ?, ?)', [marca, previa[0].valor, fecha()]); }
  assert(!malas.length, `${malas.length} de 12 rondas: ${malas[0]}`);
};
test('FA11 la primera clave de las fotos, pedida por seis procesos a la vez, es una sola y ninguno falla', () => carrera('fotos', KF, 'clave_fotos'));
test('FA12 la primera clave de las copias, pedida por seis procesos a la vez, es una sola y ninguno falla', () => carrera('copias', U.KB, 'clave_copias'));

test('FB1 una copia se convierte para la 6B sin las tablas nuevas, dice qué deja fuera y no toca el original', async () => {
  const { u } = await conFotos(); U.poner(u, 'nutri', { 'd|2026-01-02|aaaa': U.D() }); const f = await copia('fb1'), antes = fs.readFileSync(f), sal = `${TMP}/fb1/para.json.gz.enc`; const r = await bin('convertir-copia', f, '--para', '6b', '--salida', sal); assert(r.code === 0 && /registros \(\d+/.test(r.out) && /fotos \(\d+/.test(r.out), r.out); assert(fs.readFileSync(f).equals(antes));
  const s = U.php(['-r', `require '${APP}/src/bootstrap.php'; require '${APP}/src/copias.php'; $d = json_decode(gzdecode(copia_descifrar(file_get_contents('${sal}'), copia_claves(copia_archivo_claves()))), true); echo implode(',', array_keys($d)); $v = array_diff(COPIA_TABLAS, ['registros','fotos']); echo hash_equals($d['huella'], copia_huella(array_intersect_key($d, array_flip($v)))) ? ' HUELLA6B' : ' MAL';`]); assert(!/registros|fotos/.test(s) && /usuarios/.test(s) && /HUELLA6B/.test(s), s); assert((await bin('convertir-copia', f, '--para', '6b', '--salida', sal)).code === 1, 'pisó el archivo'); assert((await bin('convertir-copia', f, '--para', '9')).code === 1);
});
test('FB2 una copia de una versión posterior se rechaza diciendo por qué, sin tocar la base', async () => {
  const { u } = await logueado(); const f = `${TMP}/futura.json.gz`; const d = { fecha: 'x', version: '2.0.0', esquema: 9, huella: 'x', usuarios: [], cosas_nuevas: [] }; fs.writeFileSync(f, zlib.gzipSync(JSON.stringify(d))); const r = await bin('restore', f, '--reemplazar'); assert(r.code === 1 && /versión posterior.*2\.0\.0.*cosas_nuevas/.test(r.out), r.out); assert(U.usuarioBD(u.id));
});
test('SA1 el panel vuelve a pedir la contraseña cuando la sesión lleva rato sin usarlo', async () => {
  const { u, c } = await logueado(); sql('INSERT INTO admins (usuario_id, creado) VALUES (?, ?)', [u.id, fecha()]); assert((await c.req('admin.php')).text.includes('Cuentas registradas')); const ses = fs.readdirSync(APP + '/var/sessions').map(x => `${APP}/var/sessions/${x}`).find(x => x.endsWith(c.jar.forja_sid)); const viejo = () => fs.writeFileSync(ses, fs.readFileSync(ses, 'utf8').replace(/(auth|admin_visto)\|i:\d+/g, '$1|i:1000000000')); viejo();
  let r = await c.req('admin.php?s=usuarios'); assert(/Confirma tu contraseña/.test(r.text) && !/Buscar|ficticio/.test(r.text), 'abrió'); const csrf = await c.csrf('admin.php'); r = await c.form('admin.php', { csrf, accion: 'ia', apagar: '1' }); assert(/Confirma tu contraseña/.test(r.text) && !sql("SELECT 1 AS x FROM admin_auditoria WHERE accion = 'ia_apagar' AND admin_id = ?", [u.id]).length, 'actuó sin confirmar');
  r = await c.form('admin.php', { csrf, accion: 'confirmar', password: 'no-es' }); assert(/no es correcta/.test(r.text)); assert((await c.form('admin.php', { csrf: 'x', accion: 'confirmar', password: u.pw })).status === 400); r = await c.form('admin.php', { csrf, accion: 'confirmar', password: u.pw }); assert(r.status === 302 && (await c.req('admin.php')).text.includes('Cuentas registradas'));
});
test('SA2 al retirar una autorización, la conversación del coach deja de enseñar lo que contaba de esos datos', async () => {
  const { u, c } = await logueado(); ['salud', 'recuperacion', 'nutricion', 'descanso'].forEach(t => permitir(u, t)); const pon = (rol, t, i) => sql('INSERT INTO coach_mensajes (usuario_id, clave, rol, texto, fuente, creado) VALUES (?, ?, ?, ?, ?, ?)', [u.id, 'k' + i, rol, t, rol === 'coach' ? 'ia' : '', fecha()]); [['usuario', 'Me duele la rodilla'], ['coach', 'Dormiste 6 horas y anotaste fatiga 4 de 5.'], ['coach', 'Tu media fue 2100 kcal y 120 g de proteína.'], ['coach', 'Subiste 5 kg en press.']].forEach(([a, b], i) => pon(a, b, i));
  const ver = async () => JSON.parse((await c.req('api/coach.php')).text).mensajes.map(m => m.texto); assert((await ver()).join().includes('rodilla') && (await ver()).join().includes('2100')); permitir(u, 'nutricion', 0); let t = (await ver()).join('|'); assert(!t.includes('2100') && t.includes('rodilla'), t); ['salud', 'recuperacion', 'descanso'].forEach(x => permitir(u, x, 0)); t = (await ver()).join('|'); assert(!/rodilla|fatiga|2100/.test(t) && t.includes('Subiste 5 kg'), t);
  permitir(u, 'salud'); assert((await ver()).join().includes('rodilla'), 'se perdió'); 
});
test('SA3 beta privada: sin código no entra nadie, con código y mayoría de edad sí, y se puede cerrar el registro', async () => {
  const alta = async (x = {}) => { const c = new Cliente(), email = `beta${Date.now()}${Math.random().toString(36).slice(2, 6)}@ejemplo.test`; const r = await c.form('registro.php', Object.assign({ csrf: await c.csrf('registro.php'), nombre: 'Ana', email, password: 'Clave-ficticia-123', password2: 'Clave-ficticia-123' }, x)); return [r.status, r.text, sql('SELECT id FROM usuarios WHERE email = ?', [email]).length]; };
  await conAjustes({ registro: 'invitacion', codigos_invitacion: ['beta-ficticia-1', ''] }, async () => { let r = await alta({ adulto: '1' }); assert(r[2] === 0 && /código de invitación no es válido/.test(r[1])); r = await alta({ codigo: 'beta-ficticia-1' }); assert(r[2] === 0 && /18 años/.test(r[1])); assert((await alta({ codigo: 'beta-ficticia-1', adulto: '1' }))[2] === 1); });
  await conAjustes({ registro: 'invitacion', codigos_invitacion: [] }, async () => assert((await alta({ codigo: '', adulto: '1' }))[2] === 0)); await conAjustes({ registro: 'cerrado' }, async () => assert((await alta({ adulto: '1' }))[2] === 0)); assert((await alta())[2] === 1, 'sin configurar cambió el registro');
});
test('SA4 sin sesión no se lee ni se escribe nada, y con sesión pero sin token tampoco se escribe', async () => {
  const n = new Cliente(); for (const p of ['progreso', 'modulos', 'fotos', 'coach']) { const g = await n.req(`api/${p}.php`), o = await n.req(`api/${p}.php`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); assert(g.status === 401 && o.status === 401, p + g.status + o.status); } for (const p of ['app', 'cuenta', 'exportar', 'generador', 'rutina', 'pagar']) { const r = await n.req(p + '.php'); assert(r.status === 302 || r.status === 200 && !/FORJA_CSRF/.test(r.text) && ['generador'].includes(p), p + r.status); } assert((await n.req('admin.php')).status === 404);
  const { c } = await logueado(); for (const p of ['progreso', 'modulos', 'fotos', 'coach']) assert((await c.req(`api/${p}.php`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf': 'falso' }, body: '{}' })).status === 400, p); for (const p of ['cuenta', 'exportar', 'pagar', 'generador']) assert((await c.form(p + '.php', { csrf: 'falso' })).status === 400, p); await c.form('salir.php', { csrf: 'falso' }); assert(await c.sesionActiva(), 'cerró la sesión sin token');
});
test('SA5 el estado público no cuenta nada y el detalle no enseña rutas ni claves', async () => { const n = new Cliente(); assert((await n.req('salud.php')).text === '{"estado":"ok"}'); const d = (await n.req('salud.php', { headers: { 'x-salud-token': 'token-ficticio-de-salud-1234567890' } })).text; const k = fs.existsSync(KF) ? fs.readFileSync(KF, 'utf8').slice(9, 40) : 'nada-que-buscar'; assert(/fotos_cifradas/.test(d) && !d.includes(k) && !d.includes(APP), d); });
