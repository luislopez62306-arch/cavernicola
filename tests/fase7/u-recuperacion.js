module.exports = ({ test, assert, M, dia }) => {
  const H = '2026-03-28', f = n => new Date(Date.parse(H) - n * 864e5).toISOString().slice(0, 10), p = o => M.propuestaHoy(Object.assign({ hoy: H }, o));
  test('R1 la propuesta de hoy: normal sin datos, reducir si hoy es malo, descansar solo si además lo fue hace poco', () => {
    assert(p({}).accion === 'normal' && p({ diario: { [f(1)]: { cal: 1, fat: 5 } } }).accion === 'normal', 'propuso sin datos de hoy'); const malo = { cal: 2, fat: 4, mus: 3 };
    assert(p({ diario: { [H]: malo } }).accion === 'reducir' && p({ diario: { [H]: malo, [f(1)]: malo } }).accion === 'descansar' && p({ diario: { [H]: malo, [f(5)]: malo } }).accion === 'reducir');
    assert(p({ diario: { [H]: { est: 5 } } }).accion === 'normal' && p({ diario: { [H]: { h: 4 } } }).accion === 'normal', 'una sola señal no basta');
  });
  test('R2 las respuestas rápidas de la sesión y el diario se unen sin contarse dos veces', () => {
    const c = { [H]: { s: 'mal', g: 'algo', c: 'medio' } }; assert(p({ checkins: c }).accion === 'reducir'); assert(p({ checkins: { [H]: { s: 'mal' } }, diario: { [H]: { cal: 1 } } }).accion === 'normal', 'contó dos veces el sueño');
    assert(M.recuperacion({ hoy: H, historial: {}, checkins: c, diario: { [H]: { fat: 5 } } }).respuestas === 1 && M.recuperacion({ hoy: H, historial: {}, checkins: c }).nivel === 'baja');
  });
  test('R3 medias y cambios: solo días anotados, y ningún cambio con menos de 3 días por semana', () => {
    const d = {}; [0, 1, 2].forEach(i => { d[f(i)] = { h: 6, est: 4 }; }); [7, 8, 9].forEach(i => { d[f(i)] = { h: 7.5, est: 2 }; }); const t = M.tendenciasDescanso(d, H); assert(t.semanas.length === 4 && t.semanas[3].h === 6 && t.semanas[3].dias === 3 && t.semanas[0].h === null, JSON.stringify(t));
    assert(t.cambios.length === 2 && /1,5 h menos/.test(t.cambios[0]) && /subió de 2 a 4/.test(t.cambios[1]), t.cambios.join()); delete d[f(9)]; assert(!M.tendenciasDescanso(d, H).cambios.length);
  });
  test('R4 los textos no diagnostican, no culpan y siempre dejan elegir; datos dañados no rompen nada', () => {
    const malo = { cal: 1, fat: 5, est: 5, mus: 5 }, t = [p({ diario: { [H]: malo } }), p({ diario: { [H]: malo, [f(2)]: malo } })].map(x => x.texto + x.motivos.join()).join(' '); assert(!/debes|lesi|enferm|sobreentren|compens|perder/i.test(t.replace('no pierdes', '')), t);
    assert(p({ diario: { [H]: null, x: { cal: 1 }, [f(-2)]: malo }, checkins: { [H]: { s: 'constructor' } } }).accion === 'normal');
  });
  test('R5 el diario también cuenta para la sugerencia de descarga, que necesita dos señales', () => {
    const malo = { cal: 1, fat: 5 }, diario = { [H]: malo, [f(1)]: malo, [f(2)]: malo }; assert(!M.descarga({ hoy: H, historial: {}, diario, nivel: 'intermedio' }).recomendar); assert(M.recuperacion({ hoy: H, historial: {}, diario: { [H]: { est: 5 } } }).senales.includes('Estrés alto'));
  });
};
