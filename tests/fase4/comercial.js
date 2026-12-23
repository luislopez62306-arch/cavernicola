// Bloque 6A: planes, precio configurable, cancelación y cobros fallidos. Stripe siempre simulado.
const L = require('./comun'); const { test, assert, sql, logueado, Cliente, B, fs, espera, abrir, conAjustes } = L;
const S = require('../fase1b/stripe-falso');
const texto = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const enDias = n => { const d = new Date(Date.now() + n * 86400000), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 12:00:00`; };
const suscrito = async () => {
  const x = await logueado(); const fin = Math.floor(Date.now() / 1000) + 20 * 86400;
  sql("UPDATE usuarios SET plan='pro', pro_hasta=?, stripe_customer=?, stripe_sub=?, stripe_estado='active' WHERE id=?", [enDias(23), 'cus_' + x.u.id, 'sub_' + x.u.id, x.u.id]);
  S.crearSub('sub_' + x.u.id, 'cus_' + x.u.id, { current_period_end: fin, metadata: { uid: String(x.u.id) } });
  return Object.assign(x, { fin });
};
const sus = async (c, accion) => c.form('pagar.php', { csrf: await c.csrf('cuenta.php'), accion });
const cuenta = async c => texto((await c.req('cuenta.php')).text);
const fechaES = s => { const d = new Date(s * 1000), p = x => String(x).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };
const t = (nombre, fn) => test(nombre, async () => { S.limpiar(); sql('DELETE FROM intentos'); await fn(); });

t('V1 comparación de planes pública, con moneda y precio configurables y sin precio fijado', async () => {
  const c = new Cliente(); let r = texto((await c.req('planes.php')).text);
  assert(/Gratis/.test(r) && /Pro/.test(r) && /Precio por confirmar/.test(r) && /3 rutinas/.test(r), r.slice(0, 600));
  await conAjustes({ plan_pro_precio: 9.5, moneda: 'MXN', free_monthly_routines: 5 }, async () => {
    r = texto((await c.req('planes.php')).text); assert(/9,50 MXN/.test(r) && /5 rutinas/.test(r) && !/por confirmar/.test(r), r.slice(0, 600));
  });
});
t('V2 «Tu suscripción»: gratis ofrece Pro; Pro puede cancelar al final del periodo y reactivar', async () => {
  const g = await logueado(); assert(/Tu suscripción/.test(await cuenta(g.c)) && /Hazte Pro/.test(await cuenta(g.c)), 'gratis');
  const { u, c, fin } = await suscrito(); assert(/Cancelar al final del periodo/.test(await cuenta(c)), await cuenta(c));
  assert((await c.form('pagar.php', { accion: 'cancelar' })).status === 400, 'sin CSRF');
  await sus(c, 'cancelar');
  const p = S.log.filter(x => x.method === 'POST' && x.ruta === 'subscriptions/sub_' + u.id); assert(p.length === 1 && p[0].body.get('cancel_at_period_end') === 'true', 'no canceló en Stripe');
  let r = await cuenta(c); assert(new RegExp('no se renovará.*' + fechaES(fin)).test(r) && /Reactivar/.test(r) && /Pro · tu plan/.test(r), r);
  await sus(c, 'reactivar'); r = await cuenta(c); assert(!/no se renovará/.test(r) && /Cancelar al final del periodo/.test(r), r);
});
t('V3 la cancelación hecha desde el portal de Stripe también se refleja', async () => {
  const { u, c, fin } = await suscrito();
  await S.webhook('customer.subscription.updated', Object.assign(S.subs['sub_' + u.id], { cancel_at_period_end: true }));
  assert(new RegExp('no se renovará.*' + fechaES(fin)).test(await cuenta(c)), await cuenta(c));
});
t('V4 si Stripe no responde, no se finge la cancelación', async () => {
  const { u, c } = await suscrito(); S.falla = true; const r = await sus(c, 'cancelar'); assert(/pago=error_cancelar/.test(r.location), r.location);
  S.falla = false; const h = await cuenta(c); assert(/Cancelar al final del periodo/.test(h) && !/no se renovará/.test(h), h);
});
t('V5 nadie puede cancelar la suscripción de otra cuenta', async () => {
  const a = await suscrito(), b = await logueado(); await sus(b.c, 'cancelar');
  assert(!S.log.some(x => x.method === 'POST' && /^subscriptions\//.test(x.ruta)), 'tocó una suscripción ajena'); assert(/Cancelar al final del periodo/.test(await cuenta(a.c)), 'se canceló');
});
t('V6 un cobro fallido avisa en la cuenta y en la app, y el aviso se va al cobrar', async () => {
  const { u, c } = await suscrito(); const inv = { id: 'in_f' + u.id, customer: 'cus_' + u.id, amount_due: 900, currency: 'usd' };
  const antes = Math.floor(Date.now() / 1000) - 60;
  await S.webhook('invoice.payment_failed', inv, { created: antes });
  assert(/No pudimos cobrar/.test(await cuenta(c)) && /Actualizar método de pago/.test(await cuenta(c)), await cuenta(c));
  const x = await abrir(Object.assign(u, { vistas: true })); await x.p.goto(B + 'app.php'); await x.p.getByRole('link', { name: 'Revisar el pago' }).waitFor({ timeout: 8000 }); await x.ctx.close();
  const r = await sus(c, 'portal'); assert(/billing\.stripe\.test/.test(r.location), r.location);
  await S.webhook('invoice.paid', Object.assign({}, inv, { amount_paid: 900 }));
  assert(!/No pudimos cobrar/.test(await cuenta(c)), 'el aviso sigue');
});
t('V7 «Tu suscripción» y los planes pasan axe y no desbordan a 320 px', async () => {
  const { u } = await suscrito(); const x = await abrir(u); await x.p.addInitScript(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')); const mal = [];
  for (const pag of ['cuenta.php', 'planes.php']) for (const tema of ['dark', 'light']) {
    await x.p.setViewportSize({ width: 320, height: 800 }); await x.p.goto(B + pag); await x.p.evaluate(t => { document.documentElement.dataset.theme = t; }, tema); await espera(350);
    mal.push(...await x.p.evaluate(async () => (await axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.flatMap(v => v.nodes.slice(0, 2).map(n => v.id + ' ' + n.target.join(' ')))).then(v => v.map(m => pag + '/' + tema + ' ' + m)));
    if (await x.p.evaluate(() => document.documentElement.scrollWidth) > 320) mal.push(pag + ' desborda');
    const corta = await x.p.evaluate(() => [...document.querySelectorAll('.planes .tabla')].map(e => e.scrollWidth - e.clientWidth).filter(d => d > 0));
    if (corta.length) mal.push(pag + ' la comparación se corta ' + corta);
  }
  assert(!mal.length, mal.join(' | ')); await x.ctx.close();
});
