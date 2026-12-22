// Bloque 3B: control de consumo de la IA. La API de Anthropic es un servidor local de mentira.
const L = require('./comun'); const F = require('./ia_falsa');
const { test, assert, espera, sql, logueado, conConfig, fecha, cli, APP, Cliente, execFileSync } = L;

let n = 0;
const clave = () => 'prueba-' + Date.now().toString(36) + '-' + (++n);
const pro = async () => { F.limpiar(); sql('DELETE FROM ia_consumo'); sql("DELETE FROM sistema WHERE clave = 'ia_apagada'"); const x = await logueado({ plan: 'pro' }); x.csrf = await x.c.csrf('generador.php'); return x; };
const pedir = (x, extra = {}) => x.c.form('generador.php', Object.assign({ csrf: x.csrf, modo: 'ia', dias: '3', les: 'ninguna', clave_ia: clave() }, extra));
const filas = u => sql('SELECT * FROM ia_consumo WHERE usuario_id = ? ORDER BY id', [u.id]);
const rutinas = u => sql('SELECT origen FROM rutinas WHERE usuario_id = ? ORDER BY id', [u.id]).map(r => r.origen);
const otraSesion = async u => { const c = new Cliente(); await c.entrar(u.email, u.pw); return { u, c, csrf: await c.csrf('generador.php') }; };

test('U1 con las dependencias del proyecto la IA responde de verdad y queda registrado lo consumido', async () => {
  const x = await pro(); const r = await pedir(x);
  assert(F.pedidos.length === 1, 'llamadas al proveedor: ' + F.pedidos.length + ' · ' + (r.text.match(/class="alert[^>]*>([^<]+)/) || [])[1]);
  const p = F.pedidos[0];
  assert(p.url.startsWith('/v1/messages') && p.headers.authorization === 'Bearer clave-ficticia' && p.body.max_tokens === 16000 && p.body.system.includes('dolor') && p.body.output_config.format.type === 'json_schema', JSON.stringify(p.body).slice(0, 300));
  assert(r.text.includes('Rutina ficticia de la IA') && rutinas(x.u).join() === 'ia', 'no se guardó la rutina de la IA: ' + rutinas(x.u));
  const f = filas(x.u)[0]; assert(f.estado === 'hecha' && f.tipo === 'rutina' && Number(f.tokens_entrada) === 100 && Number(f.tokens_salida) === 200, JSON.stringify(f));
});

test('U2 repetir el mismo envío no vuelve a llamar ni a cobrar, y con otros datos se rechaza', async () => {
  const x = await pro(), k = clave();
  await pedir(x, { clave_ia: k }); const r = await pedir(x, { clave_ia: k });
  assert(F.pedidos.length === 1 && filas(x.u).length === 1 && rutinas(x.u).length === 1 && r.text.includes('Rutina ficticia de la IA'), F.pedidos.length + ' / ' + rutinas(x.u));
  const d = await pedir(x, { clave_ia: k, dias: '5' }); assert(F.pedidos.length === 1 && /ya se usó/.test(d.text) && rutinas(x.u).length === 1, 'aceptó la misma clave con otros datos');
});

test('U3 un doble envío a la vez llama una sola vez', async () => {
  const x = await pro(), y = await otraSesion(x.u), k = clave(); F.encolar({ espera: 1200 });
  const uno = pedir(x, { clave_ia: k }); await espera(400); const dos = await pedir(y, { clave_ia: k }); await uno;
  assert(F.pedidos.length === 1 && /sigue en marcha/.test(dos.text), F.pedidos.length + ' llamadas');
  assert(rutinas(x.u).join() === 'ia', 'el segundo envío creó otra rutina: ' + rutinas(x.u));
});

test('U4 solo una consulta en marcha por persona', async () => {
  const x = await pro(), y = await otraSesion(x.u); F.encolar({ espera: 1200 });
  const uno = pedir(x); await espera(400); const dos = await pedir(y); await uno;
  assert(F.pedidos.length === 1 && /consulta en marcha/.test(dos.text), F.pedidos.length + ' llamadas'); assert(rutinas(x.u).sort().join() === 'ia,reglas', rutinas(x.u));
});

test('U5 límites diario, mensual y de tokens: al llegar no se llama y se usan las reglas', async () => {
  for (const [cfg, texto] of [[{ ia_limite_dia: 2 }, /límite de hoy/], [{ ia_limite_mes: 2 }, /límite de este mes/], [{ ia_tokens_mes: 650 }, /este mes/], [{ ia_max_por_dia: 2 }, /límite de hoy/]]) {
    const x = await pro();
    await conConfig(Object.assign({ ia_tokens_estimados: 100 }, cfg), async () => {
      await pedir(x); await pedir(x); const r = await pedir(x);
      assert(F.pedidos.length === 2 && texto.test(r.text), JSON.stringify(cfg) + ': ' + F.pedidos.length + ' llamadas'); assert(rutinas(x.u).join() === 'ia,ia,reglas', rutinas(x.u));
    });
  }
});

test('U6 el límite se respeta con muchas peticiones simultáneas', async () => {
  const x = await pro(); const cs = []; for (let i = 0; i < 6; i++) cs.push(await otraSesion(x.u));
  await conConfig({ ia_limite_dia: 2, ia_concurrentes: 10, ia_concurrentes_global: 10 }, async () => {
    await Promise.all(cs.map(s => pedir(s)));
    assert(F.pedidos.length === 2, 'llamadas: ' + F.pedidos.length); assert(filas(x.u).length === 2, 'filas: ' + filas(x.u).length);
  });
});

test('U7 hay un tope para toda la web, no solo por persona', async () => {
  const x = await pro(); await conConfig({ ia_global_dia: 1 }, async () => {
    await pedir(x); const otra = await logueado({ plan: 'pro' }); otra.csrf = await otra.c.csrf('generador.php');
    const r = await pedir(otra); assert(F.pedidos.length === 1 && /límite de hoy/.test(r.text), F.pedidos.length);
  });
});

test('U8 el interruptor global apaga la IA al momento, desde consola o desde la configuración', async () => {
  const x = await pro(); const s = await cli([APP + '/bin/ia.php', 'apagar']); assert(s.code === 0, s.out);
  assert(!(await x.c.req('generador.php')).text.includes('value="ia"'), 'sigue ofreciendo el coach'); const r = await pedir(x);
  assert(F.pedidos.length === 0 && r.status === 200 && rutinas(x.u).join() === 'reglas', F.pedidos.length + ' ' + rutinas(x.u));
  assert((await cli([APP + '/bin/ia.php', 'estado'])).out.includes('apagada'));
  await cli([APP + '/bin/ia.php', 'encender']); await pedir(x); assert(F.pedidos.length === 1, 'no volvió');
  await conConfig({ ia_activa: false }, async () => { await pedir(x); assert(F.pedidos.length === 1, 'ignoró ia_activa'); });
});

test('U9 un error del proveedor no gasta cupo; una respuesta cobrada pero inservible sí', async () => {
  const x = await pro();
  await conConfig({ ia_reintentos: 0 }, async () => {
    F.encolar({ status: 529, tipo: 'overloaded_error' }); const a = await pedir(x); assert(/no pudo responder/.test(a.text) && rutinas(x.u).join() === 'reglas');
    F.encolar({ stop: 'refusal' }, { stop: 'max_tokens' }, { texto: 'esto no es JSON' }); await pedir(x); await pedir(x); await pedir(x);
    const e = filas(x.u).map(f => f.estado + ':' + f.error + ':' + f.tokens_salida);
    assert(e[0].startsWith('fallida:') && e[1] === 'rechazada:refusal:200' && e[2] === 'rechazada:max_tokens:200' && e[3] === 'rechazada:invalida:200', e.join(' '));
    await conConfig({ ia_limite_dia: 4 }, async () => { await pedir(x); assert(F.pedidos.length === 5, 'el fallo sin coste consumió cupo: ' + F.pedidos.length); await pedir(x); assert(F.pedidos.length === 5, 'las cobradas no contaron'); });
  });
});

test('U10 si el proveedor no contesta a tiempo se cuenta como consumido', async () => {
  const x = await pro(); await conConfig({ ia_timeout: 1, ia_reintentos: 0, ia_tokens_estimados: 500 }, async () => {
    F.encolar({ espera: 2500 }); const r = await pedir(x); assert(r.status === 200 && rutinas(x.u).join() === 'reglas', r.status);
    const f = filas(x.u)[0]; assert(f.estado === 'rechazada' && f.error === 'timeout' && Number(f.tokens_salida) >= 500, JSON.stringify(f)); await espera(1600);
  });
});

test('U11 una reserva abandonada caduca: no bloquea para siempre y sigue contando', async () => {
  const x = await pro(), t = Math.floor(Date.now() / 1000);
  sql("INSERT INTO ia_consumo (usuario_id, clave, tipo, huella, estado, tokens_reservados, creado, expira) VALUES (?, 'colgada-1234', 'rutina', 'x', 'reservada', 900, ?, ?)", [x.u.id, t - 1000, t - 700]);
  await pedir(x); assert(F.pedidos.length === 1, 'la reserva vieja bloquea'); assert(filas(x.u)[0].estado === 'caducada', filas(x.u)[0].estado);
});

test('U12 la respuesta guardada se borra al día, al retirar el permiso de salud y al borrar la cuenta', async () => {
  const x = await pro(), t = Math.floor(Date.now() / 1000);
  sql("INSERT INTO ia_consumo (usuario_id, clave, tipo, huella, estado, respuesta, creado, expira) VALUES (?, 'vieja-123456', 'rutina', 'x', 'hecha', '{}', ?, ?)", [x.u.id, t - 100000, t - 99000]);
  await pedir(x); assert(filas(x.u)[0].respuesta === null && filas(x.u)[1].respuesta !== null, 'no purgó la antigua');
  const csrf = await x.c.csrf('cuenta.php'); await x.c.form('cuenta.php', { csrf, accion: 'salud_borrar', acepto: '1' });
  assert(filas(x.u).every(f => f.respuesta === null), 'quedan respuestas tras borrar los datos de salud');
  const ex = JSON.parse((await x.c.form('exportar.php', { csrf: await x.c.csrf('cuenta.php') })).text); assert(ex.consumo_ia && ex.consumo_ia.length === 2 && ex.consumo_ia[1].tokens_salida !== undefined, Object.keys(ex).join());
  await x.c.form('cuenta.php', { csrf: await x.c.csrf('cuenta.php'), accion: 'borrar', pw_borrar: x.u.pw, confirma: 'BORRAR' }); if (process.env.MYSQL_DSN) assert(filas(x.u).length === 0, 'quedan filas de una cuenta borrada');   // SQLite de pruebas no aplica el borrado en cascada
});

test('U13 un modelo con rechazos de seguridad pide el respaldo automático; los demás no', async () => {
  const x = await pro(); await pedir(x);
  assert(F.pedidos[0].body.model === 'claude-opus-5-5' && F.pedidos[0].body.fallbacks === 'default' && String(F.pedidos[0].headers['anthropic-beta']).includes('server-side-fallback-2026-07-01'), JSON.stringify([F.pedidos[0].body.fallbacks, F.pedidos[0].headers['anthropic-beta']]));
  await conConfig({ anthropic_model: 'claude-haiku-4-5' }, async () => { await pedir(x); const b = F.pedidos[1].body; assert(b.fallbacks === undefined && b.output_config.effort === undefined, JSON.stringify(b.output_config)); });
  await conConfig({ ia_fallbacks: false }, async () => { await pedir(x); assert(F.pedidos[2].body.fallbacks === undefined); });
});

test('U14 las respuestas guardadas de cualquiera caducan a las 24 horas, aunque su dueño no vuelva', async () => {
  const a = await pro(); const b = await logueado({ plan: 'pro' });
  const vieja = u => sql("INSERT INTO ia_consumo (usuario_id, clave, tipo, huella, estado, respuesta, creado, expira) VALUES (?, ?, 'coach', ?, 'ok', 'RESPUESTA-VIEJA', ?, 0)", [u.id, clave(), 'x'.repeat(64), Math.floor(Date.now() / 1000) - 90000]);
  vieja(b.u); await pedir(a); assert(filas(b.u)[0].respuesta === null, 'la consulta de otra persona no la purgó');
  sql('DELETE FROM ia_consumo'); vieja(b.u);
  execFileSync('php', [APP + '/bin/backup.php', require('fs').mkdtempSync(require('os').tmpdir() + '/rir-u14-')]); assert(filas(b.u)[0].respuesta === null, 'la copia diaria no la purgó');
});
