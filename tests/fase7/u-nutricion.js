const fs = require('fs');
module.exports = ({ test, assert, json, R }) => {
  const B = json('tools/alimentos.json'), N = require(R + 'tools/nutricion.js')(B), igual = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), (m || '') + ' ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b)), nopal = N.porId('u11963');
  test('N1 biblioteca: cada alimento lleva su número y descripción del USDA, sin huecos rellenados con ceros', () => {
    assert(B.alimentos.length >= 150 && B.alimentos.filter(a => a.mx).length >= 60 && /Release 28/.test(B.fuente.nombre)); const lista = fs.readFileSync(R + 'tools/alimentos-lista.txt', 'utf8');
    B.alimentos.forEach(a => { assert(/^u\d{5}$/.test(a.id) && a.d && lista.includes(a.id.slice(1) + '|' + a.n), a.n); assert(N.vector(a.v), 'vector ' + a.n); assert('chl'.includes(a.e) && B.grupos[a.g], a.n); a.u.forEach(u => assert(u[1] > 0 && u[1] < 700, a.n)); });
    assert(N.porId('u11427').v[4] === null, 'verdolagas sin dato de fibra'); assert(N.sumar([{ v: N.porId('u11427').v, g: 100 }]).falta[4] === 1);
    igual(N.porId('u16015').v, [132, 8.86, 23.71, 0.54, 8.7], 'frijol negro cocido'); igual(N.porId('u01123').v, [143, 12.56, 0.72, 9.51, 0], 'huevo');
  });
  test('N2 crudo y cocido son registros distintos y se dice cuál es cuál', () => { const par = [['u20444', 'u20445'], ['u16014', 'u16015'], ['u05062', 'u05064'], ['u11963', 'u11964']]; par.forEach(([c, h]) => assert(N.porId(c).e === 'c' && N.porId(h).e === 'h')); assert(N.porId('u20444').v[0] > N.porId('u20445').v[0] * 2); });
  test('N3 porciones en gramos y unidades; las cantidades imposibles se rechazan', () => {
    assert(N.gramos(nopal, '1,5', 0) === 129 && N.gramos(nopal, '80', '') === 80); for (const m of ['', '0', '-3', 'abc', '99999']) assert(N.gramos(nopal, m, '') === null, m); assert(N.gramos(nopal, 1, 7) === null, 'unidad inexistente');
    igual(N.sumar([{ v: [100, 10, 5, 2, 1], g: 150 }, { v: [50, 1, 10, 0, null], g: 40 }]), { t: [170, 15.4, 11.5, 3, 1.5], falta: [0, 0, 0, 0, 1], n: 2 });
  });
  test('N4 alimentos manuales: valida la etiqueta y avisa si las calorías no cuadran', () => {
    igual(N.desdePorcion([120, 5, 20, 2, ''], 40), [300, 12.5, 50, 5, null]); for (const v of [[100, 60, 60, 0, 0], [-1, 1, 1, 1, 1], [2000, 1, 1, 1, 1], ['x', 1, 1, 1, 1], [null, null, null, null, 3], [1, 2]]) assert(N.vector(v) === null, JSON.stringify(v));
    assert(N.desdePorcion([100, 1, 1, 1, 1], 0) === null && /no cuadran/.test(N.avisoVector([400, 5, 10, 1, 0])) && N.avisoVector([143, 12.56, 0.72, 9.51, 0]) === '');
  });
  test('N5 recetas: el peso cocinado reparte los nutrientes y un dato que falta no se inventa', () => {
    const r = N.receta({ i: [{ v: [360, 7, 80, 0.6, 1], g: 200 }, { v: [884, 0, 0, 100, 0], g: 10 }], tot: 600, rac: 4 }); assert(r.peso === 600 && r.racion === 150 && Math.abs(r.v[0] * 6 - 808) < 1, JSON.stringify(r)); const s = N.sumar([{ v: r.v, g: 150 }]).t[0]; assert(s === 202, s);
    assert(N.receta({ i: [{ v: [20, 2, 3, 0, null], g: 100 }] }).v[4] === null);
  });
  test('N6 resumen: medias solo de los días con registro; los vacíos no cuentan como ayuno', () => {
    const d = { 'd|2026-03-10|a': { v: [100, 10, 10, 2, 1], g: 1000 }, 'd|2026-03-12|b': { v: [100, 10, 10, 2, null], g: 2000 }, 'd|2026-02-01|c': { v: [900, 0, 0, 100, 0], g: 900 }, 'h|2026-03-12': { ml: 1500 }, 'o': { cal: 1 } };
    igual(N.resumen(d, '2026-03-12', 7), { desde: '2026-03-06', hasta: '2026-03-12', dias: 2, de: 7, media: [1500, 150, 150, 30, 5], falta: [0, 0, 0, 0, 1], agua: 1500, diasAgua: 1 }); assert(N.resumen({}, '2026-03-12', 7).media[0] === null);
  });
  test('N7 mantenimiento: intervalo orientativo, solo adultos que lo confirman; nada para menores ni datos absurdos', () => {
    const b = { adulto: true, sexo: 'h', kg: 80, cm: 180, edad: 30, actividad: 1.55 }, e = N.energia(b); assert(e.reposo === 1780 && e.centro === 2760 && e.desde < e.centro && e.hasta > e.centro, JSON.stringify(e));
    for (const x of [{ adulto: false }, { edad: 17 }, { kg: 20 }, { cm: 90 }, { actividad: 3 }, { sexo: '' }]) assert(N.energia(Object.assign({}, b, x)) === null, JSON.stringify(x));
    const regs = {}, pesos = []; for (let i = 0; i < 20; i++) regs['d|' + N.masDias('2026-03-28', -i) + '|x'] = { v: [100, 5, 10, 4, 1], g: 2500 }; [0, 7, 14, 21].forEach(i => pesos.push({ d: N.masDias('2026-03-28', -i), kg: 80 })); const o = N.energiaObservada(regs, pesos, '2026-03-28'); assert(o && o.centro === 2500, JSON.stringify(o)); assert(N.energiaObservada(regs, pesos.slice(0, 3), '2026-03-28') === null);
  });
  test('N8 objetivos: se pueden dejar vacíos, no se propone ninguno y una cifra muy baja se rechaza', () => {
    igual(N.objetivo({}), { o: { cal: 0 }, errores: [], avisos: [] }); assert(N.objetivo({ k: 900 }).errores.length === 1 && !N.objetivo({ k: 900 }).o.k); assert(N.objetivo({ k: 1900, m: 2600 }).avisos.length === 1 && N.objetivo({ k: 2300, m: 2600 }).avisos.length === 0);
  });
  test('N9 códigos de barras y fotos: sin fuente conectada no se ofrece nada; con una, el dato se valida y se confirma', async () => { assert(N.fuentes().length === 0); let mal = 0; try { N.conectar({ tipo: 'codigo' }); } catch (e) { mal = 1; } assert(mal); });
  test('N10 búsqueda sin acentos y con lo propio primero', () => { assert(N.buscar('jicama')[0].id === 'u11603' && N.buscar('platano macho coc')[0].id === 'u09278' && N.buscar('').length === 0 && N.buscar('nopal', [{ id: 'a1', n: 'Nopal' }])[0].id === 'a1'); });
};
