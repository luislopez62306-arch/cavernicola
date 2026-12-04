const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const fs = require('fs');
const B = process.env.BASE; let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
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
  // copia de seguridad
  const out = execFileSync('php', [process.env.ROOT + '/forja-app/bin/backup.php', process.env.BACKUP_DIR]).toString();
  ok(/^OK /.test(out) && fs.readdirSync(process.env.BACKUP_DIR).length === 1, 'backup.php genera .json.gz');
  // borrar cuenta: contraseña incorrecta no borra; correcta sí
  await p.fill('#confirma', 'BORRAR'); await p.fill('#pw_borrar', 'mal'); await p.click('text=Borrar mi cuenta');
  ok((await p.textContent('main')).includes('Para borrar la cuenta'), 'borrado rechazado con contraseña errónea');
  await p.fill('#confirma', 'BORRAR'); await p.fill('#pw_borrar', pw); await p.click('text=Borrar mi cuenta'); await p.waitForURL('**/index.php');
  await p.goto(B + 'entrar.php'); await p.fill('#email', email); await p.fill('#password', pw); await p.click('button[type=submit]'); await p.waitForTimeout(500);
  ok(p.url().includes('entrar.php'), 'la cuenta borrada ya no puede entrar');
  ok(errs.length === 0, 'sin errores de JS ' + JSON.stringify(errs));
  await b.close(); process.exit(fails ? 1 : 0);
})();
