const L = require(process.env.NUEVO + '/tests/fase4/comun'); const { test, sql, abrir, listo, espera, fs } = L;
test('plan', async () => { const u = L.nuevoUsuario(), x = await abrir(Object.assign(u, { vistas: true })), p = x.p; p.on('dialog', d => d.accept()); await listo(p); await p.evaluate(() => { location.hash = 'programas'; }); await espera(500);
  await p.locator('.pg-item', { hasText: 'Base con barra' }).click(); const b = p.locator('#progDetalle .btn.gold').first(); await b.click(); if (await b.count()) await b.click({ timeout: 2000 }).catch(() => {}); await espera(2500);
  const c = JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0].datos).custom; fs.writeFileSync(process.env.SAL, JSON.stringify(c)); console.log(c && c.nombre, c && JSON.stringify(c.per)); await x.ctx.close(); });
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
