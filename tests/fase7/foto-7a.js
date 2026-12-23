module.exports = { nombre: '7a', async fotos(p, n, X) {
  await X.ir(p, 'editor'); await p.getByRole('button', { name: 'Editar mi plan' }).last().click(); await X.ir(p, 'editor'); await X.foto(p, 'editor' + n);
  await p.locator('.ed-cambiar summary').first().click(); await X.ir(p, 'editor', '.ed-ej'); await X.foto(p, 'editor-ejercicio' + n); await X.ir(p, 'editor', '#edResumen'); await X.foto(p, 'editor-resumen' + n);
  await X.ir(p, 'progreso', '#mtPrefs'); if (!(await p.locator('#mtPrefs details').evaluate(d => d.open))) await p.locator('#mtPrefs summary').click(); await p.locator('#mtPrefs').getByRole('button', { name: 'Guardar ajustes' }).click(); await X.ir(p, 'progreso', '#mtPrefs'); await X.foto(p, 'lugares' + n);
  await X.ir(p, 'plan', '.adaptar'); await p.locator('.adaptar summary').click(); await p.getByRole('button', { name: 'Hoy entreno en casa' }).click(); await X.ir(p, 'plan', '.adaptar'); await X.foto(p, 'hoy-en-casa' + n);
} };
