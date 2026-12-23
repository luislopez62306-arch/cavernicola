// Stripe falso y con estado. No hay red ni cobros: solo imita las respuestas que usa la app.
const http = require('http'); const crypto = require('crypto');
const E = process.env;
const S = { log: [], subs: {}, sesiones: {}, cargos: {}, idem: {}, falla: false, n: 0,
  webhooks: [{ url: 'x/stripe-webhook.php', enabled_events: ['*'] }] };
const responder = (r, code, obj) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(obj)); };
const noExiste = r => responder(r, 404, { error: { code: 'resource_missing', message: 'No such object' } });
const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  const u = new URL(q.url, 'http://x'), ruta = u.pathname.replace('/v1/', ''), body = new URLSearchParams(b);
  S.log.push({ method: q.method, url: q.url, ruta, headers: q.headers, body });
  if (S.falla) return responder(r, 500, { error: { message: 'caído' } });
  let m;
  if (q.method === 'POST' && ruta === 'checkout/sessions') {
    const k = q.headers['idempotency-key'];
    if (k && S.idem[k]) return responder(r, 200, S.sesiones[S.idem[k]]);
    const id = 'cs_test_' + (++S.n);
    const s = S.sesiones[id] = { id, url: 'https://checkout.stripe.test/' + id, status: 'open', payment_status: 'unpaid', mode: 'subscription', client_reference_id: body.get('client_reference_id'), customer: body.get('customer'), subscription: null, expires_at: Math.floor(Date.now() / 1000) + 86400 };
    if (k) S.idem[k] = id;
    return responder(r, 200, s);
  }
  if ((m = ruta.match(/^checkout\/sessions\/([^/]+)\/expire$/))) { const s = S.sesiones[m[1]]; if (!s) return noExiste(r); if (s.status !== 'open') return responder(r, 400, { error: { message: 'no abierta' } }); s.status = 'expired'; return responder(r, 200, s); }
  if ((m = ruta.match(/^checkout\/sessions\/([^/]+)$/))) return S.sesiones[m[1]] ? responder(r, 200, S.sesiones[m[1]]) : noExiste(r);
  if (q.method === 'GET' && ruta === 'subscriptions' && S.clienteDesconocido === u.searchParams.get('customer')) return noExiste(r);
  if (q.method === 'GET' && ruta === 'subscriptions') return responder(r, 200, { data: Object.values(S.subs).filter(s => s.customer === u.searchParams.get('customer')), has_more: false });
  if ((m = ruta.match(/^subscriptions\/([^/]+)$/))) {
    const s = S.subs[m[1]]; if (!s) return noExiste(r);
    if (q.method === 'DELETE') s.status = 'canceled';
    if (q.method === 'POST' && body.has('cancel_at_period_end')) s.cancel_at_period_end = body.get('cancel_at_period_end') === 'true';
    return responder(r, 200, s);
  }
  if ((m = ruta.match(/^charges\/([^/]+)$/))) return S.cargos[m[1]] ? responder(r, 200, S.cargos[m[1]]) : noExiste(r);
  if (ruta === 'billing_portal/sessions') return responder(r, 200, { id: 'bps_1', url: 'https://billing.stripe.test/p' });
  if ((m = ruta.match(/^prices\/([^/]+)$/))) return responder(r, 200, { id: m[1], active: true, type: 'recurring', livemode: false });
  if (ruta === 'webhook_endpoints') return responder(r, 200, { data: S.webhooks });
  noExiste(r);
}); });
S.arrancar = () => new Promise(res => srv.listen(Number(E.STRIPE_PORT), res));
S.parar = () => srv.close();
S.limpiar = () => { S.log.length = 0; S.subs = {}; S.sesiones = {}; S.cargos = {}; S.idem = {}; S.falla = false; };
S.crearSub = (id, customer, x = {}) => (S.subs[id] = Object.assign({ id, customer, status: 'active', current_period_start: Math.floor(Date.now() / 1000) - 86400, current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400, created: Math.floor(Date.now() / 1000), metadata: {} }, x));
let nEv = 0;
S.webhook = async (type, object, o = {}) => {
  const ev = { id: o.id || `evt_${Date.now()}_${++nEv}`, type, created: o.created || Math.floor(Date.now() / 1000), data: { object } };
  const body = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', 'whsec_prueba').update(t + '.' + body).digest('hex');
  const r = await fetch(E.BASE + 'stripe-webhook.php', { method: 'POST', body, headers: { 'Stripe-Signature': `t=${t},v1=${sig}` } });
  return { status: r.status, id: ev.id };
};
module.exports = S;
