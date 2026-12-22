// Bloque 3C: conversar y crear rutinas son dos pestañas de un mismo coach.
const L = require('./comun'); const { test, assert, sinErrores, listo, abrir, logueado } = L;
test('Z1 un solo «Coach» en el menú, con pestañas para conversar y para crear rutina, en las dos páginas', async () => {
  const u = L.nuevoUsuario(); const x = await abrir(u); await x.p.setViewportSize({ width: 1280, height: 800 });
  const menu = await x.p.locator('.nav a').allTextContents();
  assert(menu.filter(t => t === 'Coach').length === 1 && !menu.includes('Coach IA') && !menu.includes('Chat'), menu.join('|'));
  const pest = x.p.locator('#coach nav[aria-label="Secciones del coach"]');
  assert(await pest.getByRole('link', { name: 'Conversar' }).getAttribute('aria-current') === 'page', 'pestaña activa');
  await pest.getByRole('link', { name: 'Crear rutina' }).click(); await x.p.waitForURL(/generador\.php/);
  const p2 = x.p.locator('nav[aria-label="Secciones del coach"]');
  assert(await p2.getByRole('link', { name: 'Crear rutina' }).getAttribute('aria-current') === 'page', 'pestaña activa en generador');
  await x.p.getByRole('button', { name: 'Generar rutina' }).click(); await x.p.getByText('Rutina guardada en tu historial.').waitFor();
  await p2.getByRole('link', { name: 'Conversar' }).click(); await x.p.waitForURL(/app\.php#coach/); await listo(x.p);
  sinErrores(x); await x.ctx.close();
});
