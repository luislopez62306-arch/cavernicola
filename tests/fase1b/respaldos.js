// R. Cifrado de copias, claves y compatibilidad con copias anteriores.
const L = require('./lib'); const { fs, path, test, assert, php, cli, sql, nuevoUsuario, APP, TMP } = L;
const zlib = require('zlib');
const CLAVE = path.join(TMP, 'claves-rir', 'backup.key');
const copiar = (dir, args = []) => { const out = php([APP + '/bin/backup.php', dir, ...args]); const f = (out.match(/OK (\S+\.json\.gz(\.enc)?)/) || [])[1]; assert(f, out); return { f, out }; };
const foto = () => JSON.stringify(['usuarios', 'progreso', 'rutinas'].map(t => sql(`SELECT * FROM ${t} ORDER BY 1`)));

test('R1 la copia sale cifrada: no se lee ni un correo en el archivo', async () => {
  const u = nuevoUsuario(); const { f } = copiar(TMP + '/r1');
  assert(f.endsWith('.json.gz.enc'), 'no está marcada como cifrada: ' + f);
  const b = fs.readFileSync(f); assert(b.subarray(0, 7).toString() === 'RIRBK2\n', 'sin cabecera'); assert(!b.includes(u.email), 'correo en claro');
  let abre = true; try { zlib.gunzipSync(b); } catch (e) { abre = false; } assert(!abre, 'se puede descomprimir sin clave');
});
test('R2 copia cifrada y restauración devuelven los mismos datos', async () => {
  // restaurar pone fecha provisional a un Pro de Stripe sin ella (R12): se descartan restos de otras pruebas
  sql("UPDATE usuarios SET plan = 'free' WHERE plan = 'pro' AND pro_hasta IS NULL AND stripe_sub IS NOT NULL");
  nuevoUsuario(); const antes = foto(); const { f } = copiar(TMP + '/r2');
  sql("UPDATE usuarios SET nombre = 'dañado'"); php([APP + '/bin/restore.php', f, '--reemplazar']);
  assert(foto() === antes, 'los datos no coinciden');
});
test('R3 un solo byte cambiado (cabecera o contenido) hace que se rechace sin tocar la base', async () => {
  nuevoUsuario(); const { f } = copiar(TMP + '/r3'); const antes = foto(); const orig = fs.readFileSync(f);
  for (const pos of [8, 20, orig.length - 5]) {
    const m = Buffer.from(orig); m[pos] ^= 1; fs.writeFileSync(TMP + '/r3/mala.enc', m);
    const r = (await cli([APP + '/bin/restore.php', TMP + '/r3/mala.enc', '--reemplazar'])); assert(r.code !== 0, 'aceptó el cambio en la posición ' + pos);
  }
  assert(foto() === antes, 'la base cambió');
});
test('R4 con otra clave no se abre y el mensaje lo explica', async () => {
  const { f } = copiar(TMP + '/r4'); const buena = fs.readFileSync(CLAVE, 'utf8');
  const otra = TMP + '/otra.key'; fs.writeFileSync(otra, buena.split(':')[0] + ':' + require('crypto').randomBytes(32).toString('base64') + '\n');
  const r = (await cli([APP + '/bin/restore.php', f, '--solo-comprobar', '--clave', otra])); assert(r.code !== 0 && /clave/i.test(r.out), r.out);
});
test('R5 la clave queda fuera de la web, aparte de las copias y con permisos 600', async () => {
  const dir = TMP + '/r5'; copiar(dir);
  assert(fs.existsSync(CLAVE), 'no existe ' + CLAVE); assert((fs.statSync(CLAVE).mode & 0o077) === 0, 'permisos abiertos');
  assert(!CLAVE.startsWith(APP + '/') && !CLAVE.startsWith(dir + '/'), 'clave junto a la app o las copias');
});
test('R6 si la clave desaparece no se genera otra en silencio', async () => {
  copiar(TMP + '/r6'); const guardada = fs.readFileSync(CLAVE); fs.rmSync(CLAVE);
  try {
    const r = (await cli([APP + '/bin/backup.php', TMP + '/r6b'])); assert(r.code !== 0 && /clave/i.test(r.out), 'siguió: ' + r.out); assert(!fs.existsSync(CLAVE), 'creó una clave nueva');
  } finally { fs.writeFileSync(CLAVE, guardada, { mode: 0o600 }); }
});
test('R7 al rotar la clave, las copias viejas siguen abriendo y las nuevas usan la nueva', async () => {
  const vieja = copiar(TMP + '/r7').f; const idViejo = fs.readFileSync(vieja).subarray(7, 15).toString();
  php([APP + '/bin/clave.php', 'rotar']); const nueva = copiar(TMP + '/r7b').f;
  assert(fs.readFileSync(nueva).subarray(7, 15).toString() !== idViejo, 'no usa la clave nueva');
  for (const f of [vieja, nueva]) assert((await cli([APP + '/bin/restore.php', f, '--solo-comprobar'])).code === 0, 'no abre ' + f);
});
test('R8 una copia hecha con el código de la fase 1 (sin cifrar) se restaura', async () => {
  const d = TMP + '/app-f1'; fs.mkdirSync(d + '/bin', { recursive: true }); fs.mkdirSync(d + '/src', { recursive: true });
  // Copia fija del script de copias de la fase 1 (commit 65c18c6): CI descarga el repositorio sin historial.
  for (const f of ['bin/backup.php', 'src/copias.php']) fs.copyFileSync(path.join(__dirname, 'app-fase1', f), path.join(d, f));
  fs.copyFileSync(APP + '/config.php', d + '/config.php');
  const u = nuevoUsuario(); const f = php([d + '/bin/backup.php', TMP + '/r8']).match(/OK (\S+\.json\.gz)/)[1];
  sql("UPDATE usuarios SET nombre = 'dañado'"); php([APP + '/bin/restore.php', f, '--reemplazar']);
  assert(sql('SELECT nombre FROM usuarios WHERE id = ?', [u.id])[0].nombre === 'Ficticia');
});
test('R9 --sin-cifrar sigue disponible y avisa', async () => {
  const { f, out } = copiar(TMP + '/r9', ['--sin-cifrar']); assert(f.endsWith('.json.gz') && /sin cifrar/i.test(out), out);
});
test('R10 --cifrar-antiguas convierte las copias en claro, verificadas', async () => {
  const dir = TMP + '/r10'; nuevoUsuario(); const claro = copiar(dir, ['--sin-cifrar']).f;
  fs.renameSync(claro, dir + '/forja-2020-01-01.json.gz');
  php([APP + '/bin/backup.php', dir, '--cifrar-antiguas']);
  assert(!fs.existsSync(dir + '/forja-2020-01-01.json.gz'), 'queda la copia en claro');
  assert((await cli([APP + '/bin/restore.php', dir + '/forja-2020-01-01.json.gz.enc', '--solo-comprobar'])).code === 0);
});
test('R11 confirmar la copia externa de la clave quita el aviso', async () => {
  copiar(TMP + '/r11'); const abiertas = () => sql("SELECT COUNT(*) AS n FROM alertas WHERE codigo = 'clave_sin_confirmar' AND resuelta IS NULL")[0].n;
  sql("DELETE FROM sistema WHERE clave = 'clave_confirmada'"); copiar(TMP + '/r11'); assert(Number(abiertas()) === 1, 'sin aviso');
  php([APP + '/bin/clave.php', 'confirmar']); copiar(TMP + '/r11'); assert(Number(abiertas()) === 0, 'el aviso sigue');
});
test('R12 al restaurar, un Pro de Stripe sin fecha recibe una provisional y no queda indefinido', async () => {
  const u = nuevoUsuario({ plan: 'pro', stripe_sub: 'sub_r12' }); const { f } = copiar(TMP + '/r12'); php([APP + '/bin/restore.php', f, '--reemplazar']);
  assert(sql('SELECT pro_hasta FROM usuarios WHERE id = ?', [u.id])[0].pro_hasta, 'sin fecha');
});
