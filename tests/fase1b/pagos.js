// S. Pagos: sesiones simultáneas, duplicados, eventos atrasados, caducidad, reembolsos, disputas y reconciliación.
const L = require('./lib'); const { test, assert, sql, nuevoUsuario, usuarioBD, Cliente, logueado, fecha, cli, APP, CFG, fs } = L;
const S = require('./stripe-falso');
const ahora = () => Math.floor(Date.now() / 1000);
const esPro = async u => { const c = new Cliente(); await c.entrar(u.email, u.pw); return /Pro\s*·\s*tu plan/.test((await c.req('cuenta.php')).text); };
const pagar = async c => c.form('pagar.php', { csrf: await c.csrf('cuenta.php') });
const creadas = () => S.log.filter(x => x.method === 'POST' && x.ruta === 'checkout/sessions').length;
const horas = f => f ? (new Date(f.replace(' ', 'T')) - Date.now()) / 3600000 : null;
const alertas = codigo => sql('SELECT * FROM alertas WHERE codigo = ? AND resuelta IS NULL', [codigo]);
const checkout = (u, x = {}) => Object.assign({ id: 'cs_' + u.id, mode: 'subscription', status: 'complete', payment_status: 'paid', client_reference_id: String(u.id), customer: 'cus_' + u.id, subscription: 'sub_' + u.id }, x);
const subDe = (u, x = {}) => S.crearSub(x.id || 'sub_' + u.id, x.customer || 'cus_' + u.id, { metadata: { uid: String(u.id) }, ...x });
const activo = (u, x = {}) => Object.assign(u, {}) && (() => { subDe(u, x); return sql("UPDATE usuarios SET plan='pro', pro_hasta=?, stripe_customer=?, stripe_sub=?, stripe_estado='active' WHERE id=?", [fecha(20 * 86400000), 'cus_' + u.id, 'sub_' + u.id, u.id]); })();
const reconciliar = (...a) => cli([APP + '/bin/reconciliar.php', ...a]);
const t = (nombre, fn) => test(nombre, async () => { S.limpiar(); sql('DELETE FROM alertas'); await fn(); });

t('S1 pulsar pagar dos veces reutiliza la misma sesión abierta', async () => {
  const { c } = await logueado(); const a = await pagar(c), b = await pagar(c);
  assert(a.location === b.location && /checkout\.stripe\.test/.test(a.location), a.location + ' / ' + b.location); assert(creadas() === 1, 'sesiones creadas: ' + creadas());
});
t('S2 seis pagos simultáneos desde sesiones distintas dan una sola sesión de Stripe', async () => {
  const u = nuevoUsuario(); const cs = [];
  for (let i = 0; i < 6; i++) { const c = new Cliente(); await c.entrar(u.email, u.pw); cs.push([c, await c.csrf('cuenta.php')]); }
  const r = await Promise.all(cs.map(([c, csrf]) => c.form('pagar.php', { csrf })));
  assert(Object.keys(S.sesiones).length === 1, 'sesiones: ' + Object.keys(S.sesiones).length);
  assert(r.every(x => /checkout\.stripe\.test/.test(x.location)), r.map(x => x.location).join(' '));
});
t('S3 si Stripe ya tiene una suscripción viva (se perdieron los avisos), no se crea otra y se activa Pro', async () => {
  const { u, c } = await logueado({ stripe_customer: 'cus_perdido' }); subDe(u, { id: 'sub_perdida', customer: 'cus_perdido' });
  await pagar(c); assert(creadas() === 0, 'creó un segundo cobro'); assert(await esPro(u), 'no activó Pro');
});
t('S4 quien canceló puede volver a suscribirse', async () => {
  const { u, c } = await logueado(); await pagar(c); const s = Object.values(S.sesiones)[0];
  Object.assign(s, { status: 'complete', payment_status: 'paid', customer: 'cus_' + u.id, subscription: 'sub_' + u.id }); subDe(u);
  await S.webhook('checkout.session.completed', s); S.subs['sub_' + u.id].status = 'canceled';
  await S.webhook('customer.subscription.deleted', S.subs['sub_' + u.id]); S.log.length = 0;
  const r = await pagar(c); assert(creadas() === 1 && /checkout\.stripe\.test/.test(r.location), 'no pudo: ' + r.location);
});
t('S5 pago completado cuyo aviso no llegó: volver a pulsar no cobra otra vez', async () => {
  const { u, c } = await logueado(); await pagar(c); const s = Object.values(S.sesiones)[0];
  Object.assign(s, { status: 'complete', payment_status: 'paid', customer: 'cus_' + u.id, subscription: 'sub_' + u.id }); subDe(u); S.log.length = 0;
  await pagar(c); assert(creadas() === 0 && await esPro(u), 'creó otra sesión o no activó');
});
t('S6 una segunda suscripción pagada se cancela en Stripe, se conserva la primera y se avisa', async () => {
  const u = nuevoUsuario(); activo(u); subDe(u, { id: 'sub_doble', customer: 'cus_otro' });
  await S.webhook('checkout.session.completed', checkout(u, { id: 'cs_doble', customer: 'cus_otro', subscription: 'sub_doble' }));
  assert(S.subs['sub_doble'].status === 'canceled', 'la duplicada sigue cobrando'); assert(S.subs['sub_' + u.id].status === 'active', 'canceló la buena');
  assert(usuarioBD(u.id).stripe_sub === 'sub_' + u.id && await esPro(u)); assert(alertas('suscripcion_duplicada').length === 1, 'sin alerta de reembolso');
});
t('S7 si la "primera" ya estaba cancelada en Stripe, se adopta la nueva sin cancelarla', async () => {
  const u = nuevoUsuario(); activo(u); S.subs['sub_' + u.id].status = 'canceled'; subDe(u, { id: 'sub_nueva' });
  await S.webhook('checkout.session.completed', checkout(u, { id: 'cs_n', subscription: 'sub_nueva' }));
  assert(S.subs['sub_nueva'].status === 'active', 'canceló la única que cobraba'); assert(usuarioBD(u.id).stripe_sub === 'sub_nueva' && await esPro(u));
});
t('S8 si no se puede cancelar la duplicada, queda pendiente y la reconciliación la reintenta', async () => {
  const u = nuevoUsuario(); activo(u); subDe(u, { id: 'sub_doble8' }); S.falla = true;
  const r = await S.webhook('customer.subscription.created', S.subs['sub_doble8']); assert(r.status === 200, 'estado ' + r.status);
  assert(sql("SELECT estado FROM stripe_duplicadas WHERE sub = 'sub_doble8'")[0].estado === 'pendiente');
  S.falla = false; const x = await reconciliar(); assert(S.subs['sub_doble8'].status === 'canceled', 'no reintentó: ' + x.out);
});
t('S9 el checkout da una fecha de fin desde el primer momento (la real si Stripe responde)', async () => {
  const u = nuevoUsuario(); await S.webhook('checkout.session.completed', checkout(u));
  const h = horas(usuarioBD(u.id).pro_hasta); assert(h > 60 && h < 80, 'provisional: ' + h);
  const v = nuevoUsuario(); subDe(v); await S.webhook('checkout.session.completed', checkout(v));
  assert(horas(usuarioBD(v.id).pro_hasta) > 700, 'no tomó el periodo real: ' + usuarioBD(v.id).pro_hasta);
});
t('S10 un Pro de Stripe sin fecha no es Pro indefinido; uno puesto a mano sí se respeta', async () => {
  const a = nuevoUsuario({ plan: 'pro', stripe_sub: 'sub_sin_fecha', stripe_estado: 'active' }); assert(!await esPro(a), 'Pro indefinido');
  const b = nuevoUsuario({ plan: 'pro' }); assert(await esPro(b), 'se quitó un Pro manual');
});
t('S11 una suscripción activa sin fecha de periodo recibe un máximo de 35 días', async () => {
  const u = nuevoUsuario(); await S.webhook('customer.subscription.updated', { id: 'sub_x' + u.id, customer: 'c', status: 'active', metadata: { uid: String(u.id) } });
  const h = horas(usuarioBD(u.id).pro_hasta); assert(h > 24 && h <= 35 * 24 + 1, 'fecha: ' + h);
});
t('S12 un cobro atrasado da 7 días de gracia, no el periodo entero, y repetirlo no los alarga', async () => {
  const u = nuevoUsuario(); activo(u); const s = S.subs['sub_' + u.id];
  await S.webhook('customer.subscription.updated', s, { created: ahora() + 1 }); await S.webhook('customer.subscription.updated', { ...s, status: 'past_due' }, { created: ahora() + 2 });
  const h = horas(usuarioBD(u.id).pro_hasta); assert(h > 6 * 24 && h <= 7 * 24, 'gracia: ' + h);
  const antes = usuarioBD(u.id).pro_hasta; await L.espera(1100); await S.webhook('customer.subscription.updated', { ...s, status: 'past_due' }, { created: ahora() + 3 });
  assert(usuarioBD(u.id).pro_hasta === antes, 'se alargó');
});
const cargo = (u, x = {}) => ({ id: 'ch_' + u.id, customer: 'cus_' + u.id, amount: 499, amount_refunded: 499, refunded: true, ...x });
t('S13 un reembolso total suspende Pro aunque la suscripción siga activa; uno parcial no', async () => {
  const u = nuevoUsuario(); activo(u); await S.webhook('charge.refunded', cargo(u, { refunded: false, amount_refunded: 100 })); assert(await esPro(u), 'el parcial quitó Pro');
  await S.webhook('charge.refunded', cargo(u)); assert(!await esPro(u), 'sigue Pro');
  await S.webhook('customer.subscription.updated', S.subs['sub_' + u.id], { created: ahora() + 5 }); assert(!await esPro(u), 'un aviso de suscripción lo reactivó');
});
t('S14 un pago posterior levanta el reembolso; un reembolso atrasado no bloquea a quien ya volvió a pagar', async () => {
  const u = nuevoUsuario(); activo(u); const x = ahora();
  await S.webhook('charge.refunded', cargo(u), { created: x }); await S.webhook('invoice.paid', { customer: 'cus_' + u.id, amount_paid: 499 }, { created: x - 100 });
  assert(!await esPro(u), 'una factura anterior levantó el bloqueo');
  await S.webhook('invoice.paid', { customer: 'cus_' + u.id, amount_paid: 499 }, { created: x + 60 }); assert(await esPro(u), 'no se levantó');
  await S.webhook('charge.refunded', cargo(u), { created: x + 10 }); assert(await esPro(u), 'un aviso atrasado volvió a bloquear');
});
const disputa = (u, x = {}) => ({ id: 'dp_' + u.id, charge: 'ch_' + u.id, status: 'needs_response', ...x });
t('S15 una disputa suspende Pro y si se gana lo devuelve', async () => {
  const u = nuevoUsuario(); activo(u); S.cargos['ch_' + u.id] = cargo(u, { refunded: false });
  await S.webhook('charge.dispute.created', disputa(u)); assert(!await esPro(u), 'sigue Pro'); assert(alertas('disputa').length === 1, 'sin alerta');
  await S.webhook('charge.dispute.closed', disputa(u, { status: 'won' })); assert(await esPro(u), 'no volvió');
});
t('S16 una disputa perdida mantiene el bloqueo y cancela la suscripción', async () => {
  const u = nuevoUsuario(); activo(u); S.cargos['ch_' + u.id] = cargo(u);
  await S.webhook('charge.dispute.created', disputa(u)); await S.webhook('charge.dispute.closed', disputa(u, { status: 'lost' }));
  assert(!await esPro(u) && S.subs['sub_' + u.id].status === 'canceled', 'sigue cobrando');
  const c = new Cliente(); await c.entrar(u.email, u.pw); S.log.length = 0; await pagar(c); assert(creadas() === 0, 'puede volver a pagar sin revisión');
});
t('S17 si el cierre de la disputa llega antes que la apertura, gana el cierre', async () => {
  const u = nuevoUsuario(); activo(u); S.cargos['ch_' + u.id] = cargo(u);
  await S.webhook('charge.dispute.closed', disputa(u, { status: 'won' })); await S.webhook('charge.dispute.created', disputa(u)); assert(await esPro(u), 'quedó bloqueado');
});
t('S18 si no se puede consultar el cargo, se responde error para que Stripe reintente', async () => {
  const u = nuevoUsuario(); activo(u); S.cargos['ch_' + u.id] = cargo(u); S.falla = true;
  const a = await S.webhook('charge.dispute.created', disputa(u), { id: 'evt_dp_' + u.id }); assert(a.status === 500, 'estado ' + a.status); S.falla = false;
  const b = await S.webhook('charge.dispute.created', disputa(u), { id: 'evt_dp_' + u.id }); assert(b.status === 200 && !await esPro(u), 'el reintento no se aplicó');
});
const borrar = async (c, u) => c.form('cuenta.php', { csrf: await c.csrf('cuenta.php'), accion: 'borrar', confirma: 'BORRAR', pw_borrar: u.pw });
t('S19 borrar la cuenta cierra la sesión de pago abierta', async () => {
  const { u, c } = await logueado(); await pagar(c); await borrar(c, u);
  assert(Object.values(S.sesiones)[0].status === 'expired', 'se podría pagar una cuenta borrada'); assert(!usuarioBD(u.id), 'no se borró');
});
t('S20 borrar la cuenta cancela todas las suscripciones vivas del cliente', async () => {
  const { u, c } = await logueado(); activo(u); subDe(u, { id: 'sub_extra' }); await borrar(c, u);
  assert(Object.values(S.subs).every(s => s.status === 'canceled'), 'quedó una cobrando');
});
t('S21 la reconciliación corrige cancelaciones, renovaciones y pagos cuyo aviso no llegó', async () => {
  const a = nuevoUsuario(); activo(a); S.subs['sub_' + a.id].status = 'canceled';
  const b = nuevoUsuario(); activo(b); sql('UPDATE usuarios SET pro_hasta = ? WHERE id = ?', [fecha(-86400000), b.id]);
  const { u: d, c } = await logueado(); await pagar(c); const s = Object.values(S.sesiones).pop(); Object.assign(s, { status: 'complete', payment_status: 'paid', customer: 'cus_' + d.id, subscription: 'sub_' + d.id }); subDe(d);
  const r = await reconciliar(); assert(r.code === 0, r.out);
  assert(!await esPro(a), 'no quitó la cancelada'); assert(await esPro(b), 'no renovó'); assert(await esPro(d), 'no activó el pago perdido');
  assert(sql("SELECT * FROM sistema WHERE clave = 'ultima_reconciliacion'").length === 1);
});
t('S22 --solo-comprobar informa sin cambiar nada', async () => {
  const a = nuevoUsuario(); activo(a); S.subs['sub_' + a.id].status = 'canceled';
  const r = await reconciliar('--solo-comprobar'); assert(r.code === 0 && r.out.includes('canceled') && await esPro(a), r.out);
});
t('S23 con Stripe caído no se quita ni se da acceso, se avisa y sale con error', async () => {
  const a = nuevoUsuario(); activo(a); S.falla = true; const r = await reconciliar(); S.falla = false;
  assert(r.code !== 0 && await esPro(a) && alertas('reconciliacion_fallida').length === 1, r.out);
});
t('S24 una suscripción que Stripe no conoce no se toca: se avisa (p. ej. claves de otro modo)', async () => {
  const a = nuevoUsuario(); activo(a); delete S.subs['sub_' + a.id]; await reconciliar();
  assert(await esPro(a) && alertas('suscripcion_desconocida').length >= 1);
});
t('S25 un pago sin cuenta correspondiente genera una alerta', async () => {
  await S.webhook('checkout.session.completed', checkout({ id: 999999 })); assert(alertas('pago_sin_cuenta').length === 1);
});
t('S26 un cliente que Stripe no conoce (otra cuenta o modo) no impide borrar la cuenta', async () => {
  S.clienteDesconocido = 'cus_fantasma'; const { u, c } = await logueado({ stripe_customer: 'cus_fantasma' }); await borrar(c, u);
  S.clienteDesconocido = null; assert(!usuarioBD(u.id), 'no se pudo borrar');
});
t('S27 si Stripe no responde no se borra una cuenta cliente, y queda avisado', async () => {
  const { u, c } = await logueado({ stripe_customer: 'cus_s27' }); S.falla = true; await borrar(c, u); S.falla = false;
  assert(usuarioBD(u.id) && alertas('borrado_bloqueado').length === 1);
});
t('S28 quien administra puede ver una cuenta y levantar una suspensión a mano', async () => {
  const u = nuevoUsuario(); activo(u); await S.webhook('charge.refunded', cargo(u)); assert(!await esPro(u));
  let r = await cli([APP + '/bin/pro.php', 'ver', u.email]); assert(r.code === 0 && /reembolso/.test(r.out) && /sub_/.test(r.out), r.out);
  r = await cli([APP + '/bin/pro.php', 'desbloquear', u.email]); assert(r.code === 0 && await esPro(u), r.out);
  assert((await cli([APP + '/bin/pro.php', 'ver', 'nadie@ejemplo.test'])).code === 1);
});
