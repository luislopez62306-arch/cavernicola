// Perfiles ficticios para las pruebas combinatorias: rejilla completa y variados con semilla fija (siempre los mismos).
const EQUIPOS = {
  gimnasio: null, mancuernas: ['detalle', 'mancuernas'], casa: ['detalle', 'mancuernas', 'banco', 'dominadas'], corporal: ['detalle'], bandas: ['detalle', 'banda'],
  barra: ['detalle', 'barra', 'mancuernas'], maquinas: ['detalle', 'maquina', 'polea'], antiguo: ['mancuernas', 'polea']
};
function rejilla(R) {
  const out = [];
  for (const nivel of Object.keys(R.niveles)) for (const objetivo of Object.keys(R.objetivos)) for (const dias of [2, 3, 4, 5, 6]) for (const minutos of R.tiempo.minutos) for (const k of Object.keys(EQUIPOS))
    out.push({ nivel, objetivo, dias, minutos, equipo: EQUIPOS[k] });
  return out;
}
function variados(R, cat, n, semilla) {
  let s = semilla || 7; const az = k => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % k; }, de = l => l[az(l.length)], varios = (l, k) => { const o = []; for (let i = az(k + 1); i > 0; i--) { const x = de(l); if (!o.includes(x)) o.push(x); } return o; };
  const ids = cat.map(x => x.id), ms = Object.keys(R.musculos), rep = ['auto', 'auto', ...Object.keys(R.repartos)];
  return Array.from({ length: n }, () => ({
    nivel: de(Object.keys(R.niveles)), objetivo: de(Object.keys(R.objetivos)), dias: 2 + az(5), minutos: de(R.tiempo.minutos), equipo: EQUIPOS[de(Object.keys(EQUIPOS))], prioridades: varios(ms, 3),
    favoritos: varios(ids, 4), excluidos: varios(ids, 12), estilo: de(['mixto', 'maquinas', 'libres']), tecnicas: varios(Object.keys(R.tecnicas), 4), rendimiento: de(['progresa', 'lento', 'estancado']),
    pausa: az(8) === 0, semanas: de([4, 6, 8, 12]), reparto: de(rep), dias_custom: Array.from({ length: 2 + az(4) }, () => varios(ms, 5)), les: de(['ninguna', 'ninguna', 'rodilla', 'hombro', 'lumbar']), recup: de(['sin', 'sin', 'buena', 'media', 'baja'])
  }));
}
module.exports = { EQUIPOS, rejilla, variados };
