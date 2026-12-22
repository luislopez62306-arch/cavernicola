// El coach en el navegador (la API de Anthropic es la falsa local). Datos ficticios.
const L = require('./comun'); const F = require('./ia_falsa');
const { test, assert, sql, consentir, espera, E1, entrada, clave, fecha, sinErrores } = L;

const hace = n => { const d = new Date(Date.now() - n * 86400000), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const sembrarSesion = (u, f) => sql('INSERT INTO entrenos (usuario_id, clave, datos, actualizado) VALUES (?, ?, ?, ?)', [u.id, clave(f), JSON.stringify(entrada(f, { w: 1, obj: '8–10', np: 3, s: [[60, 10, 4], [60, 10, 4], [60, 10, 4]] })), fecha()]);
const over = u => JSON.parse(sql('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0', [u.id])[0]?.datos || '{}').over || {};
async function cuenta(antes) {
  F.limpiar(); sql('DELETE FROM ia_consumo');
  const u = L.nuevoUsuario({ plan: 'pro' }); if (antes) antes(u);
  const a = await L.abrir(u); await a.p.locator('#coach .coach-log').waitFor(); return Object.assign(a, { u });
}
const coach = p => p.locator('#coach');
const ultimo = p => p.locator('#coach .msg-coach').last();
const autorizar = async p => coach(p).getByRole('button', { name: 'Autorizar el coach IA' }).click();
const enviar = async (p, t) => { await coach(p).locator('#coachTexto').fill(t); await coach(p).getByRole('button', { name: 'Enviar' }).click(); };

test('W1 sin autorizar responde con reglas; al autorizar usa la IA y el texto se muestra como texto', async () => {
  const a = await cuenta(); const p = a.p;
  assert(/Anthropic/.test(await coach(p).textContent()), 'no explica qué se envía');
  await enviar(p, '¿cómo va mi semana?'); await ultimo(p).waitFor(); assert(/Últimos 7 días/.test(await ultimo(p).textContent()) && F.pedidos.length === 0);
  await autorizar(p); await coach(p).getByRole('button', { name: 'Retirar autorización' }).waitFor();
  F.encolar({ datos: { respuesta: 'Hola **tú** & <b>negrita</b> 2 < 3', propuestas: [], recordar: ['Entrena por la tarde'] } });
  await enviar(p, 'hola'); await coach(p).getByText('Hola **tú**').waitFor();
  assert((await ultimo(p).locator('b, script, img').count()) <= 1 && /2 < 3/.test(await ultimo(p).textContent()), await ultimo(p).innerHTML());
  await ultimo(p).getByRole('button', { name: 'Anotar: Entrena por la tarde' }).click();
  await coach(p).locator('summary', { hasText: 'Lo que recuerda' }).click(); await coach(p).locator('.coach-nota input').first().waitFor();
  assert((await coach(p).locator('.coach-nota input').first().inputValue()) === 'Entrena por la tarde'); sinErrores(a); await a.ctx.close();
});

test('W2 una propuesta no cambia nada hasta pulsar Aplicar', async () => {
  const a = await cuenta(u => sql('INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, ?, ?, 1, ?)', [u.id, 'coach', '1', fecha()])); const p = a.p;
  F.encolar({ datos: { respuesta: 'Propongo una serie más.', propuestas: [{ tipo: 'series', dia: 1, indice: 0, valor: '5', motivo: 'Más volumen.' }], recordar: [] } });
  await enviar(p, 'quiero más pecho'); await ultimo(p).getByRole('button', { name: /^Aplicar/ }).waitFor();
  await espera(900); assert(!over(a.u)['1|0'], 'cambió sin confirmar');
  await ultimo(p).getByRole('button', { name: /^Aplicar/ }).click(); await ultimo(p).getByText('Aplicado').waitFor(); await espera(1200);
  assert(over(a.u)['1|0']?.n === 5, JSON.stringify(over(a.u)));
  await p.reload(); await L.listo(p); await coach(p).getByText('Propongo una serie más.').waitFor();
  assert((await ultimo(p).getByRole('button', { name: /^Aplicar/ }).count()) === 0, 'se puede aplicar dos veces'); sinErrores(a); await a.ctx.close();
});

test('W3 análisis semanal y explicación de una sugerencia', async () => {
  const a = await cuenta(u => { sembrarSesion(u, hace(3)); }); const p = a.p;
  await coach(p).getByRole('button', { name: 'Analizar mi semana' }).click(); await ultimo(p).locator('dl').waitFor();
  assert(/Sesiones/.test(await ultimo(p).textContent()));
  await p.locator('#exList .ex').first().getByRole('button', { name: 'Que el coach me lo explique' }).click();
  await coach(p).getByText('¿Por qué esta sugerencia para Press inclinado').waitFor(); await espera(500);
  assert(/\d/.test(await ultimo(p).textContent()), await ultimo(p).textContent()); sinErrores(a); await a.ctx.close();
});

test('W4 en móvil y en ambos temas el coach cabe y no tiene fallos de accesibilidad', async () => {
  const a = await cuenta(); const p = a.p;
  await p.setViewportSize({ width: 360, height: 800 }); await enviar(p, 'semana'); await ultimo(p).waitFor(); await coach(p).locator('summary', { hasText: 'Lo que recuerda' }).click();
  assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'hay desplazamiento lateral');
  await p.evaluate(require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  for (const tema of ['dark', 'light']) {
    await p.evaluate(t => { document.documentElement.dataset.theme = t; }, tema); await espera(400);
    const mal = await p.evaluate(async () => (await axe.run('#coach', { preload: false, runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ' ' + v.nodes[0].target));
    assert(!mal.length, tema + ': ' + mal.join(' · '));
  }
  sinErrores(a); await a.ctx.close();
});
