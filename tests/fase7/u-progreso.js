module.exports = ({ test, assert, M }) => {
  const e = (f, x = {}) => Object.assign({ ej: 'press-banca', n: 'Press banca', m: 'Pecho', f, w: 1, b: 1, d: 1, s: [[80, 8, 2], [80, 8, 2]] }, x);
  test('P1 resumen del mes: cuenta solo ese mes, sin duplicar sesiones y sin inventar si está vacío', () => {
    const h = { a: e('2026-03-02'), b: e('2026-03-02', { ej: 'remo', n: 'Remo con barra', m: 'Espalda' }), c: e('2026-03-31', { s: [[85, 8, 2]] }), d: e('2026-04-01'), x: null, y: e('2026-03-05', { s: [] }) }, r = M.resumenMes(h, '2026-03');
    assert(r.sesiones === 2 && r.dias === 2 && r.series === 5 && r.kilos === 80 * 8 * 4 + 85 * 8 && r.ejercicios === 2 && r.records >= 1, JSON.stringify(r)); const v = M.resumenMes(h, '2026-02'); assert(!v.sesiones && !v.kilos && !v.records && !v.musculos.length);
  });
};
