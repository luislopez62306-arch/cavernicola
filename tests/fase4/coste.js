// Bloque 3C: sin cambio de modelo ni reintentos, presupuesto en dinero, certeza del consumo y reservas.
const L = require('./comun'); const F = require('../fase3/ia_falsa');
const { test, assert, espera, sql, logueado, conAjustes, cli, APP } = L;

let n = 0; const clave = () => 'coste-' + Date.now().toString(36) + '-' + (++n);
const MODELO = 'claude-opus-5-5';
// Tarifas inventadas para las pruebas (precio por millón de tokens). No son precios de ningún proveedor.
const TARIFAS = { [MODELO]: { entrada: 2, salida: 10 } };
const limpiar = () => { F.limpiar(); sql('DELETE FROM ia_consumo'); sql("DELETE FROM sistema WHERE clave IN ('ia_apagada', 'ia_cuotas')"); };
const pro = async () => { const x = await logueado({ plan: 'pro' }); x.csrf = await x.c.csrf('generador.php'); return x; };
const pedir = (x, extra = {}) => x.c.form('generador.php', Object.assign({ csrf: x.csrf, modo: 'ia', dias: '3', les: 'ninguna', clave_ia: clave() }, extra));
const filas = u => sql('SELECT * FROM ia_consumo WHERE usuario_id = ? ORDER BY id', [u.id]);
const todas = () => sql('SELECT * FROM ia_consumo ORDER BY id');

test('D1 no hay reintentos automáticos: un error del proveedor es una sola llamada y no cuesta', async () => {
  limpiar(); const x = await pro();
  await conAjustes({ ia_tarifas: TARIFAS, ia_reintentos: 3 }, async () => { F.encolar({ status: 529, tipo: 'overloaded_error' }, {}); await pedir(x); });
  const f = filas(x.u)[0]; assert(F.pedidos.length === 1, 'llamadas: ' + F.pedidos.length);
  assert(f.estado === 'fallida' && f.certeza === 'sin_cobro' && Number(f.coste) === 0, JSON.stringify(f));
});

test('D2 nunca se pide cambiar de modelo, ni con la opción antigua en la configuración', async () => {
  limpiar(); const x = await pro();
  await conAjustes({ ia_fallbacks: true }, () => pedir(x));
  const p = F.pedidos[0]; assert(p.body.model === MODELO && p.body.fallbacks === undefined && !String(p.headers['anthropic-beta'] || '').includes('fallback'), JSON.stringify([p.body.model, p.body.fallbacks, p.headers['anthropic-beta']]));
});

test('D3 un rechazo de seguridad se cuenta con su consumo real, se explica y no se repite', async () => {
  limpiar(); const x = await pro(); const k = clave();
  await conAjustes({ ia_tarifas: TARIFAS }, async () => {
    F.encolar({ stop: 'refusal', entrada: 50, salida: 3 }); const r = await pedir(x, { clave_ia: k }); assert(/no puede responder a esa consulta/.test(r.text), (r.text.match(/class="alert[^>]*>([^<]+)/) || [])[1]);
    await pedir(x, { clave_ia: k }); assert(F.pedidos.length === 1, 'se volvió a llamar');
  });
  const f = filas(x.u)[0]; assert(f.estado === 'rechazada' && f.certeza === 'confirmado' && Number(f.coste) === 50 * 2 + 3 * 10, JSON.stringify(f));
});

test('D4 el coste confirmado sale del consumo real y la tarifa configurada; la reserva cubre el peor caso', async () => {
  limpiar(); const x = await pro(); F.encolar({ entrada: 1000, salida: 500 });
  await conAjustes({ ia_tarifas: TARIFAS }, () => pedir(x));
  const f = filas(x.u)[0]; assert(f.certeza === 'confirmado' && Number(f.coste) === 1000 * 2 + 500 * 10, JSON.stringify(f));
  assert(Number(f.coste_reservado) >= 16000 * 10, 'la reserva no cubre la salida máxima: ' + f.coste_reservado);
});

test('D5 con presupuesto y sin tarifa para el modelo no se llama', async () => {
  limpiar(); const x = await pro();
  await conAjustes({ ia_presupuesto_usuario_mes: 100 }, async () => { const r = await pedir(x); assert(/no está disponible|reglas/.test(r.text)); });
  assert(F.pedidos.length === 0 && filas(x.u).length === 0, 'gastó sin saber cuánto cuesta');
});

test('D6 el presupuesto por persona y el global se respetan, y sin tarifas ni presupuesto se sigue como antes', async () => {
  limpiar(); const a = await pro(), b = await pro();
  // La reserva del peor caso ronda 0,17 (16000 tokens de salida a 10 por millón)
  await conAjustes({ ia_tarifas: TARIFAS, ia_presupuesto_usuario_mes: 0.1 }, async () => { const r = await pedir(a); assert(/presupuesto/i.test(r.text), 'sin aviso'); });
  assert(F.pedidos.length === 0);
  await conAjustes({ ia_tarifas: TARIFAS, ia_presupuesto_usuario_mes: 0.2 }, async () => { F.encolar({ entrada: 1000, salida: 6000 }); await pedir(a); await pedir(a); });
  assert(F.pedidos.length === 1, 'el gasto ya hecho no contó: ' + F.pedidos.length);
  await conAjustes({ ia_tarifas: TARIFAS, ia_presupuesto_global_mes: 0.2 }, () => pedir(b)); assert(F.pedidos.length === 1, 'el presupuesto global no contó');
  await pedir(b); assert(F.pedidos.length === 2 && filas(b.u)[0].coste === null, 'sin tarifa no debe inventar un coste');
});

test('D7 sin respuesta a tiempo el consumo queda como desconocido y se puede conciliar', async () => {
  limpiar(); const x = await pro();
  await conAjustes({ ia_tarifas: TARIFAS, ia_timeout: 1, ia_tokens_estimados: 500 }, async () => { F.encolar({ espera: 2500 }); await pedir(x); await espera(1600); });
  let f = filas(x.u)[0]; assert(f.certeza === 'desconocido' && Number(f.coste) === Number(f.coste_reservado) && Number(f.coste) > 0, JSON.stringify(f));
  await conAjustes({ ia_tarifas: TARIFAS }, async () => {
    const lista = await cli([APP + '/bin/ia.php', 'desconocidos']); assert(lista.out.includes('#' + f.id), lista.out + lista.err);
    const r = await cli([APP + '/bin/ia.php', 'conciliar', String(f.id), '400', '100']); assert(r.code === 0, r.out + r.err);
    f = filas(x.u)[0]; assert(f.certeza === 'confirmado' && Number(f.coste) === 400 * 2 + 100 * 10 && Number(f.tokens_entrada) === 400, JSON.stringify(f));
    assert((await cli([APP + '/bin/ia.php', 'conciliar', String(f.id), '0', '0'])).code !== 0, 'concilió algo ya confirmado');
  });
});

test('D8 una reserva no puede caducar antes de que termine la llamada más larga', async () => {
  limpiar(); const x = await pro(); await conAjustes({ ia_timeout: 600, ia_reserva_segundos: 5 }, () => pedir(x));
  const f = filas(x.u)[0]; assert(Number(f.expira) - Number(f.creado) >= 660, 'caduca en ' + (f.expira - f.creado) + ' s');
});

test('D9 si una reserva se dio por caducada y luego llega la respuesta, se registra lo real', async () => {
  limpiar(); const a = await pro(), b = await pro();
  await conAjustes({ ia_tarifas: TARIFAS }, async () => {
    F.encolar({ espera: 1200, entrada: 70, salida: 30 }); const lenta = pedir(a); await espera(500);
    sql("UPDATE ia_consumo SET expira = 0 WHERE usuario_id = ?", [a.u.id]); await pedir(b);
    await lenta;
  });
  const f = filas(a.u)[0]; assert(f.estado === 'hecha' && f.certeza === 'confirmado' && Number(f.coste) === 70 * 2 + 30 * 10, JSON.stringify(f));
});

test('D10 reenviar lo que caducó o cuya respuesta ya se borró no vuelve a llamar', async () => {
  limpiar(); const x = await pro(); const k = clave(); await pedir(x, { clave_ia: k });
  sql('UPDATE ia_consumo SET respuesta = NULL'); await pedir(x, { clave_ia: k }); assert(F.pedidos.length === 1, 'cobró dos veces una respuesta purgada');
  sql("UPDATE ia_consumo SET estado = 'caducada'"); await pedir(x, { clave_ia: k }); assert(F.pedidos.length === 1, 'cobró dos veces una caducada');
});

test('D11 muchas peticiones a la vez no superan el presupuesto global', async () => {
  limpiar(); const gente = await Promise.all([1, 2, 3, 4, 5].map(pro));
  // Cada llamada gasta casi lo reservado: caben 2 tanto si coinciden como si llegan de una en una
  await conAjustes({ ia_tarifas: TARIFAS, ia_presupuesto_global_mes: 0.4, ia_concurrentes_global: 5 }, async () => {
    F.encolar(...gente.map(() => ({ espera: 400, entrada: 1000, salida: 16000 }))); await Promise.all(gente.map(g => pedir(g)));
  });
  const gastado = todas().reduce((s, f) => s + Number(f.coste), 0);
  assert(F.pedidos.length === 2 && todas().length === 2 && gastado <= 400000, 'llamadas: ' + F.pedidos.length + ' · gastado: ' + gastado);
});
