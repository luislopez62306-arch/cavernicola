const { chromium } = require('playwright'); const crypto = require('crypto'); const { execFileSync } = require('child_process'); const fs = require('fs');
const B = process.env.BASE; let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const stripe = require('./fase1b/stripe-falso');   // Stripe falso local: ninguna prueba sale a Internet
(async () => {
  await stripe.arrancar();
  const b = await chromium.launch(); const p = await b.newPage(); await p.addInitScript(() => { try { localStorage.setItem('ui-vista-completa', '1'); } catch (e) {} }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const email = 'q' + Date.now() + '@x.com', pw = 'Abcdef1!xyz';
  await p.goto(B + 'app.php'); ok(p.url().includes('entrar.php'), 'sin sesión → redirige a entrar');
  await p.goto(B + 'registro.php');
  await p.fill('#nombre', 'Test'); await p.fill('#email', email); await p.fill('#password', pw); await p.fill('#password2', pw);
  await p.click('button[type=submit]'); await p.waitForURL('**/app.php'); await p.waitForTimeout(800);
  ok(await p.$$eval('.panel.ex', e => e.length) > 3, 'app muestra ejercicios');
  ok(!!(await p.$('a.vid')), 'enlace de video de técnica');
  // guardar kg/reps y recargar (persistencia en servidor)
  await p.locator('.set input').first().fill('80'); await p.locator('.set input').nth(1).fill('8'); await p.waitForTimeout(1500);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1000);
  ok(await p.locator('.set input').first().inputValue() === '80', 'progreso persiste en el servidor');
  // exportar datos
  await p.goto(B + 'cuenta.php');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Descargar mis datos')]);
  const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  ok(j.cuenta.email === email && j.progreso.length >= 1, 'exportación JSON con cuenta y progreso');
  // Stripe: webhook con firma mala se rechaza; firmado marca Pro; cancelación vuelve a Free
  const uid = execFileSync('php', ['-r', '$c=require $argv[1]; $p=new PDO($c["db_dsn"],$c["db_user"]?:null,$c["db_pass"]?:null); $s=$p->prepare("SELECT id FROM usuarios WHERE email=?"); $s->execute([$argv[2]]); echo $s->fetchColumn();', process.env.ROOT + '/forja-app/config.php', email]).toString().trim();
  const hook = async (ev, bad) => { const body = JSON.stringify(ev), t = Math.floor(Date.now() / 1000), sig = crypto.createHmac('sha256', bad ? 'otro' : 'whsec_test').update(t + '.' + body).digest('hex'); return (await fetch(B + 'stripe-webhook.php', { method: 'POST', body, headers: { 'Stripe-Signature': `t=${t},v1=${sig}` } })).status; };
  const evPro = { id: 'evt_alta_' + Date.now(), type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), data: { object: { mode: 'subscription', payment_status: 'paid', client_reference_id: uid, customer: 'cus_T', subscription: 'sub_T' } } };
  ok(await hook(evPro, true) === 400, 'webhook con firma inválida → 400');
  ok(await hook(evPro, false) === 200, 'webhook firmado → 200');
  await p.goto(B + 'cuenta.php'); ok((await p.textContent('main')).includes('Gestionar suscripción') && /Pro\s*·\s*tu plan/.test(await p.textContent('main')), 'cuenta pasa a Pro tras el pago');
  ok(await hook({ id: 'evt_baja_' + Date.now(), type: 'customer.subscription.deleted', created: Math.floor(Date.now() / 1000) + 1, data: { object: { id: 'sub_T', customer: 'cus_T', status: 'canceled' } } }, false) === 200, 'webhook de cancelación → 200');
  await p.goto(B + 'cuenta.php'); ok(/Gratis\s*·\s*tu plan/.test(await p.textContent('main')), 'cuenta vuelve a Gratis al cancelar');
  // copia de seguridad
  const out = execFileSync('php', [process.env.ROOT + '/forja-app/bin/backup.php', process.env.BACKUP_DIR]).toString();
  ok(/^OK /m.test(out) && fs.readdirSync(process.env.BACKUP_DIR).filter(f => f.endsWith('.json.gz.enc')).length === 1, 'backup.php genera .json.gz.enc (cifrada)');
  // borrar cuenta: contraseña incorrecta no borra; correcta sí
  await p.fill('#confirma', 'BORRAR'); await p.fill('#pw_borrar', 'mal'); await p.click('text=Borrar mi cuenta');
  ok((await p.textContent('main')).includes('Para borrar la cuenta'), 'borrado rechazado con contraseña errónea');
  await p.fill('#confirma', 'BORRAR'); await p.fill('#pw_borrar', pw); await p.click('text=Borrar mi cuenta'); await p.waitForURL('**/index.php');
  await p.goto(B + 'entrar.php'); await p.fill('#email', email); await p.fill('#password', pw); await p.click('button[type=submit]'); await p.waitForTimeout(500);
  ok(p.url().includes('entrar.php'), 'la cuenta borrada ya no puede entrar');
  ok(errs.length === 0, 'sin errores de JS ' + JSON.stringify(errs));
  await b.close(); stripe.parar(); process.exit(fails ? 1 : 0);
})();
