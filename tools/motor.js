// Motor de entrenamiento de FORJA: reglas y cálculos, sin DOM, sin red y sin reloj propio.
// Es la única fuente de estas reglas (ver docs/fase-2a/MOTOR.md). tools/build.py lo inserta en la app
// y las pruebas lo cargan en Node con el mismo catálogo (tools/ejercicios.json).
function crearMotor(CATALOGO) {
  'use strict';
  const MUS_KEYS = [['pecho','pecho'],['deltoides','hombro'],['hombro','hombro'],['bíceps','biceps'],['braquial','biceps'],['tríceps','triceps'],['cuádriceps','cuadriceps'],['femoral','femoral'],['glúteo','gluteo'],['dorsal','dorsal'],['espalda','dorsal'],['trapecio','trapecio'],['romboides','trapecio'],['gastrocnemio','pantorrilla'],['sóleo','pantorrilla'],['pantorrilla','pantorrilla'],['abdomen','abs'],['aductor','aductor'],['antebrazo','antebrazo']];
  const MUS_LABEL = { pecho:'Pecho', hombro:'Hombros', biceps:'Bíceps', triceps:'Tríceps', cuadriceps:'Cuádriceps', femoral:'Femoral', gluteo:'Glúteo', dorsal:'Dorsal', trapecio:'Trapecio', pantorrilla:'Pantorrillas', abs:'Abdomen', aductor:'Aductores', antebrazo:'Antebrazos' };
  const EQUIPOS = { barra:'Barra', mancuernas:'Mancuernas', maquina:'Máquinas', polea:'Poleas', smith:'Multipower (Smith)', banda:'Bandas elásticas', banco:'Banco', dominadas:'Barra de dominadas', paralelas:'Paralelas' };
  const AVISO_E1RM = 'El 1RM estimado sale de la fórmula de Epley a partir de tus series. Es una aproximación: pierde precisión por encima de 10–12 repeticiones, cambia con la técnica y el ejercicio, y no hace falta probar tu máximo para usarlo.';
  const AVISO_RECUPERACION = 'Es una estimación a partir de lo que respondes y registras; no es una medición fisiológica ni un diagnóstico.';
  const AVISO_DOLOR = 'Marcaste molestia en este ejercicio: no lo hagas hoy y no entrenes con dolor. Sáltalo, o usa otra variante solo si no molesta nada, y consulta con un profesional sanitario si continúa, empeora o aparece en reposo.';

  // ---------- catálogo ----------
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const porNombre = {}, porId = {};
  CATALOGO.forEach(x => { porId[x.id] = x; [x.nombre].concat(x.alias || []).forEach(n => { porNombre[norm(n)] = x; }); });
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  const idLibre = k => 'x-' + (k.replace(/ /g, '-').slice(0, 22).replace(/-+$/, '') || 'ejercicio') + '-' + hash(k);
  // Un ejercicio que antes no estaba en el catálogo se guardó con un identificador propio: se reconoce y conserva su historial
  const viejos = {}; Object.keys(porNombre).forEach(k => { viejos[idLibre(k)] = porNombre[k].id; });
  const canon = id => viejos[id] || id;
  function ejercicio(nombre) {
    const k = norm(nombre), x = porNombre[k];
    if (x) return { id: x.id, nombre: x.nombre, conocido: true, musculo: x.musculo, equipo: x.equipo, tipo: x.tipo, indirectos: (x.indirectos || []).slice(), carga: x.carga || 'externa', sustituye: x.sustituye !== false };
    return { id: idLibre(k), nombre: String(nombre || 'Ejercicio'), conocido: false, musculo: '', equipo: null, tipo: null, indirectos: [], carga: 'externa', sustituye: false };
  }
  function gruposDe(etiqueta) { const m = String(etiqueta || '').toLowerCase(), g = []; MUS_KEYS.forEach(([k, v]) => { if (m.includes(k) && !g.includes(v)) g.push(v); }); return g; }
  /** Directos: los que nombra la etiqueta del ejercicio. Indirectos: los de apoyo según el catálogo. */
  function musculos(nombre, etiqueta) {
    const e = ejercicio(nombre), directos = gruposDe(etiqueta || e.musculo);
    return { directos, indirectos: e.indirectos.filter(k => !directos.includes(k)) };
  }
  /** Series por músculo. Las indirectas se cuentan aparte: no se suman a las directas. */
  function volumen(lista) {
    const g = {};
    const de = k => g[k] || (g[k] = { k, label: MUS_LABEL[k], directas: 0, hechas: 0, indirectas: 0, indirectasHechas: 0 });
    (lista || []).forEach(x => { const m = musculos(x.nombre, x.musculo), n = x.n || 0, h = x.hechas || 0;
      m.directos.forEach(k => { const v = de(k); v.directas += n; v.hechas += h; });
      m.indirectos.forEach(k => { const v = de(k); v.indirectas += n; v.indirectasHechas += h; }); });
    return Object.values(g).sort((a, b) => b.directas - a.directas || b.indirectas - a.indirectas);
  }

  // ---------- validación ----------
  const num = v => { if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
  /** Serie registrada → [kg, reps, rir|null], o null si falta algo o no es creíble. */
  function serie(v, carga) {
    if (!v || typeof v !== 'object') return null;
    let kg = num(v.kg); const r = num(v.r), rir = num(v.rir);
    if (kg === null && (carga === 'corporal' || carga === 'asistida' || carga === 'combinada')) kg = 0;
    if (kg === null || Number.isNaN(kg) || kg < 0 || kg > 500 || (kg === 0 && (!carga || carga === 'externa'))) return null;
    if (!Number.isInteger(r) || r < 1 || r > 100) return null;
    return [Math.round(kg * 100) / 100, r, rir !== null && rir >= 0 && rir <= 10 ? rir : null];
  }
  const e1rm = (kg, r) => !(kg > 0) || !(r > 0) ? 0 : r === 1 ? kg : kg * (1 + Math.min(r, 15) / 30);
  function rango(t) { const m = String(t == null ? '' : t).match(/\d+(?:[.,]\d+)?/g); if (!m) return null; const a = Number(m[0].replace(',', '.')), b = m[1] ? Number(m[1].replace(',', '.')) : a; return [Math.min(a, b), Math.max(a, b)]; }
  // En un ejercicio con peso, una serie de 0 kg es un dato que falta: no sirve para progresar ni para récords
  const conPeso = e => { const x = porId[e.ej]; return !!x && (x.carga || 'externa') === 'externa'; };
  const seriesDe = e => (e && Array.isArray(e.s) ? e.s : []).filter(x => Array.isArray(x) && Number.isFinite(x[0]) && x[0] >= 0 && x[0] <= 500 && Number.isInteger(x[1]) && x[1] >= 1 && x[1] <= 100 && !(x[0] === 0 && conPeso(e)));
  const orden = (a, b) => String(a.f || '').localeCompare(String(b.f || '')) || (a.b || 0) - (b.b || 0) || (a.w || 0) - (b.w || 0) || (a.d || 0) - (b.d || 0);
  const validas = (entradas, filtro) => (entradas || []).filter(e => e && seriesDe(e).length && (!filtro || filtro(e))).slice().sort(orden);

  // ---------- historial ----------
  /** Convierte las series marcadas del registro en entradas de historial por ejercicio y día. */
  function entradas(huecos) {
    const out = {};
    (huecos || []).forEach(h => {
      const actual = ejercicio(h.nombre);
      (h.sets || []).forEach(v => {
        if (!v || !v.ok) return;
        const id = typeof v.ej === 'string' && v.ej ? canon(v.ej) : actual.id, x = porId[id];
        const s = serie(v, x ? (x.carga || 'externa') : actual.carga); if (!s) return;
        const f = /^\d{4}-\d{2}-\d{2}$/.test(v.f || '') ? v.f : null;
        const k = id + '|' + (f || 'A' + (h.b || 1) + '.' + h.w) + '|' + h.d;
        const e = out[k] || (out[k] = { ej: id, n: x ? x.nombre : (id === actual.id ? actual.nombre : id), m: x ? x.musculo : (h.musculo || ''), f, w: h.w, b: h.b || 1, d: h.d, obj: h.reps || null, np: h.n || null, dl: h.descarga ? 1 : 0, c: h.cansado ? 1 : 0, s: [] });
        e.s.push(s);
      });
    });
    return out;
  }
  /** Antes de vaciar el registro: las claves sin fecha se vuelven únicas para no pisarse con el siguiente bloque. */
  function archivar(mapa, sello) {
    const out = {};
    Object.entries(mapa || {}).forEach(([k, e]) => { out[k.replace(/\|A\d+\.(\d+)\|/, '|L' + sello + '.$1|')] = e; });
    return out;
  }

  // ---------- progresión ----------
  const paso = (kg, equipo) => equipo === 'mancuernas' ? (kg < 10 ? 1 : 2) : (kg >= 40 ? 2.5 : 1.25);
  const redondea = (kg, p) => Math.max(0, Math.round(Math.floor(kg / p + 1e-9) * p * 100) / 100);
  const coma = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const lista = sets => sets.map(x => x[1]).join(', ');
  const carga = (e, x) => e.carga === 'asistida' ? Math.min(...x.map(s => s[0])) : Math.max(...x.map(s => s[0]));
  const deTrabajo = (e, x) => { const top = carga(e, x); return x.filter(s => e.carga === 'asistida' ? s[0] <= top * 1.05 + 0.01 : s[0] >= top * 0.95 - 0.01); };

  /**
   * Recomendación para la próxima vez. No cambia nada: la interfaz la ofrece y la persona decide.
   * datos: {nombre, entradas, reps:'6–8', rir:'1–2', series, nivel, anterior:{kg,r}, dolor, cansado, descarga}
   */
  function recomendar(datos) {
    const d = datos || {}, e = ejercicio(d.nombre), nivel = d.nivel || 'intermedio';
    const res = (accion, kg, motivo, extra) => Object.assign({ ej: e.id, accion, kg: kg === undefined ? null : kg, objetivoReps: null, motivo, detalle: [], confianza: 'baja' }, extra);
    if (d.dolor) return res('parar', null, AVISO_DOLOR);
    if (e.carga === 'combinada') return res('sin_carga', null, 'Este ejercicio combina dos movimientos o no progresa por peso, así que no se calcula una carga. Anota lo que hagas y busca el margen indicado.');
    const obj = rango(d.reps), rir = rango(d.rir);
    if (!obj) return res('sin_datos', null, 'Este ejercicio no tiene un rango de repeticiones con el que calcular. Guíate por el margen (RIR) indicado.');
    const [lo, hi] = obj, asistida = e.carga === 'asistida';
    const ses = validas(d.entradas, x => !x.dl);
    if (!ses.length) {
      const a = d.anterior && serie(d.anterior, e.carga);
      if (a && e.carga === 'externa') {
        const reps = lo + (rir ? rir[1] : 2) + 1, kg = redondea(e1rm(a[0], a[1]) / (1 + reps / 30), paso(a[0], e.equipo));
        if (kg > 0) return res('estimar', kg, 'Punto de partida estimado desde tu mejor serie anterior (' + coma(a[0]) + ' kg × ' + a[1] + '), con margen de sobra. Es una estimación: ajusta según te sientas en la primera serie.', { objetivoReps: lo });
      }
      return res('sin_datos', null, 'Todavía no hay series registradas de este ejercicio. Empieza con un peso que te deje ' + (rir ? Math.round(rir[1]) + ' o más' : '2 o más') + ' repeticiones de margen y anótalo.', { objetivoReps: lo });
    }
    const ult = ses[ses.length - 1], sets = seriesDe(ult), top = carga(e, sets), trabajo = deTrabajo(e, sets);
    const minR = Math.min(...trabajo.map(x => x[1])), p = paso(top, e.equipo);
    const rirs = trabajo.map(x => x[2]).filter(x => x !== null && x !== undefined), rirMedio = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
    const detalle = [
      'Última vez' + (ult.f ? ' (' + ult.f + ')' : '') + ': ' + (top ? coma(top) + ' kg' + (asistida ? ' de ayuda' : '') + ' × ' : 'sin lastre × ') + lista(trabajo) + ' repeticiones' + (rirMedio === null ? ' (sin RIR anotado)' : ', RIR medio ' + coma(Math.round(rirMedio * 10) / 10)),
      'Objetivo: ' + d.reps + ' repeticiones' + (d.rir ? ' con RIR ' + d.rir : ''), 'Sesiones de este ejercicio registradas: ' + ses.length];
    const conf = ses.length < 3 ? 'baja' : ses.length < 6 ? 'media' : 'alta';
    const fin = (accion, kg, motivo, objetivoReps) => res(accion, kg, motivo, { objetivoReps: objetivoReps == null ? lo : objetivoReps, detalle, confianza: conf });
    const texto = top ? coma(top) + ' kg' : 'tu peso corporal';

    if (d.descarga) {
      const kg = asistida ? top + p : redondea(top * 0.9, p);
      return fin('descarga', top ? kg : 0, 'Semana de descarga: usa un poco menos (' + (top ? coma(kg) + ' kg' : 'sin lastre') + ') y deja varias repeticiones de margen. No busques marcas.', lo);
    }
    const prev = ses.length > 1 ? ses[ses.length - 2] : null;
    // Con porcentajes el peso sale de la fuerza estimada; las paradas y bajadas de arriba mandan igual
    const porPct = q => { const r = fin(q.kg > top + 0.01 ? 'subir' : q.kg < top - 0.01 ? 'bajar' : 'mantener', q.kg, q.texto, lo); r.porcentaje = q.pct; r.detalle = detalle.concat('Fuerza estimada: ' + coma(q.e1rm) + ' kg, la mejor de tus últimas ' + q.sesiones + ' sesiones (fórmula de Epley). No hace falta probar tu máximo.', 'Nunca propone más de un 5 % por encima del último peso.'); return r; };
    const salto = prev && !asistida && carga(e, seriesDe(prev)) > 0 && top > carga(e, seriesDe(prev)) * 1.5 + p;
    // ¿Se cumplió lo pedido en una sesión con este peso?
    const cumple = x => {
      const s = seriesDe(x); if (Math.abs(carga(e, s) - top) > 0.01) return false;
      const w = deTrabajo(e, s), rs = w.map(v => v[2]).filter(v => v !== null && v !== undefined), medio = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;
      const completas = s.length >= Math.min(d.series || s.length, x.np || d.series || s.length);
      const tope = w.every(v => v[1] >= hi) && (medio === null || !rir || medio >= rir[0] - 0.5);
      const facil = medio !== null && rir && medio > rir[1] + 1 && w.every(v => v[1] >= lo);
      return completas && (tope || facil);
    };
    const bajo = x => { const w = deTrabajo(e, seriesDe(x)); return Math.min(...w.map(v => v[1])) < lo; };

    if (minR < lo - 2 || (bajo(ult) && prev && bajo(prev))) {
      if (!top) return fin('mantener', 0, 'Quedaste por debajo del rango sin lastre: busca una variante más fácil o menos recorrido asistido hasta llegar a ' + lo + ' repeticiones con buena técnica.', lo);
      const kg = asistida ? Math.round((top + Math.max(p, redondea(top * 0.07, p))) * 100) / 100 : Math.min(top - p, redondea(top * 0.93, p));
      return fin('bajar', Math.max(0, kg), 'Con ' + texto + ' quedaste por debajo de ' + lo + ' repeticiones' + (minR < lo - 2 ? ' por bastante' : ' dos sesiones seguidas') + '. ' + (asistida ? 'Sube la ayuda a ' : 'Baja a ') + coma(Math.max(0, kg)) + ' kg y vuelve a construir desde ahí.', lo);
    }
    if (cumple(ult)) {
      if (salto) return fin('mantener', top, 'El último peso es mucho mayor que el anterior: comprueba que no sea un error al escribirlo y repítelo antes de subir.', hi);
      if (d.cansado) return fin('mantener', top, 'Cumpliste el objetivo, pero hoy marcaste cansancio: repite ' + texto + ' y sube otro día.', hi);
      if (nivel === 'principiante' && !(prev && cumple(prev))) return fin('mantener', top, 'Buen trabajo con ' + texto + '. Repítelo una sesión más con buena técnica antes de subir.', hi);
      if (!top) return fin('mantener', 0, 'Llegaste al tope sin lastre: añade repeticiones, baja más lento o suma un lastre pequeño si la técnica sigue limpia.', hi + 1);
      if (e.carga === 'externa' && p / top > 0.1 + 1e-9 && minR < hi + 2) return fin('mantener', top, 'El siguiente peso es un salto grande respecto a ' + texto + ': antes de subir, llega a ' + (hi + 2) + ' repeticiones en todas las series.', Math.min(hi + 2, minR + 1));
      const kg = Math.round((asistida ? Math.max(0, top - p) : top + p) * 100) / 100;
      const q = d.porcentaje && porcentaje(d); if (q) return porPct(q);
      return fin('subir', kg, 'Completaste tus series con ' + texto + ' llegando a ' + lista(trabajo) + ' repeticiones (rango ' + d.reps + '). ' + (asistida ? 'Quita un poco de ayuda: ' : 'Sube un paso: ') + coma(kg) + ' kg, y vuelve a ' + lo + ' repeticiones.', lo);
    }
    const q = d.porcentaje && !d.cansado && !salto && porcentaje(d); if (q) return porPct(q);
    const meta = Math.min(hi, Math.max(lo, minR + 1));
    return fin('mantener', top, (top ? 'Repite ' + coma(top) + ' kg' : 'Repite') + ' e intenta llegar a ' + meta + ' repeticiones con el margen indicado antes de subir.', meta);
  }

  /**
   * Peso por porcentaje de la fuerza ESTIMADA (opcional). Solo en básicos con carga, con varias sesiones recientes y desde nivel intermedio.
   * No pide probar el máximo. Devuelve null si no hay base para calcularlo.
   */
  const PCT = { sesiones: 3, usar: 4, dias: 42, reps: 10, tope: 1.05 };
  function porcentaje(d) {
    const e = ejercicio(d.nombre), obj = rango(d.reps), rir = rango(d.rir);
    if (!e.conocido || e.tipo !== 'c' || e.carga !== 'externa' || e.equipo === 'banda' || (d.nivel || 'intermedio') === 'principiante' || !obj || obj[0] > PCT.reps || d.dolor || d.descarga) return null;
    const ses = validas(d.entradas, x => !x.dl && !x.c), ult = ses[ses.length - 1]; if (!ult) return null;
    const cerca = x => !x.f || !ult.f || dias(ult.f) - dias(x.f) <= PCT.dias, m = x => Math.max(0, ...seriesDe(x).filter(s => s[1] <= PCT.reps).map(s => e1rm(s[0], s[1])));
    const con = ses.filter(x => cerca(x) && m(x) > 0).slice(-PCT.usar); if (con.length < PCT.sesiones) return null;
    const max = Math.max(...con.map(m)), top = carga(e, seriesDe(ult)), frac = 1 / (1 + (obj[0] + (rir ? rir[1] : 2)) / 30), p = paso(top, e.equipo);
    const kg = Math.min(redondea(max * frac, p), Math.max(top, redondea(top * PCT.tope, p))); if (!(kg > 0)) return null;
    const pct = Math.round(kg / max * 100);
    return { kg, pct, e1rm: Math.round(max * 10) / 10, sesiones: con.length, texto: coma(kg) + ' kg es cerca del ' + pct + ' % de tu fuerza estimada, para ' + d.reps + ' repeticiones' + (d.rir ? ' con RIR ' + d.rir : '') + '. Si en la primera serie te queda menos margen del indicado, baja el peso.' };
  }

  // ---------- estancamiento y récords ----------
  const marca = x => Math.max(...seriesDe(x).map(s => e1rm(s[0], s[1]) || s[1]));
  /** Solo compara sesiones con el mismo rango de repeticiones, sin descarga ni cansancio. */
  function estancamiento(lista_) {
    const todas = validas(lista_, x => !x.dl && !x.c), ult = todas[todas.length - 1];
    const ses = ult ? todas.filter(x => (x.obj || null) === (ult.obj || null)) : [];
    if (ses.length < 4) return { estado: 'sin_datos', sesiones: ses.length, consejo: 'Hacen falta al menos 4 sesiones comparables para saber si te estancaste.' };
    // Completar las series en el tope del rango no es estancarse: toca subir la carga
    const r = rango(ult.obj), hechas = seriesDe(ult);
    if (r && ult.np && hechas.length >= ult.np && hechas.every(x => x[1] >= r[1])) return { estado: 'progresa', sesiones: ses.length, consejo: 'Llegas al tope del rango: toca subir la carga.' };
    const rec = ses.slice(-3), antes = ses.slice(0, -3);
    if (Math.max(...rec.map(marca)) > Math.max(...antes.map(marca)) * 1.005) return { estado: 'progresa', sesiones: ses.length, consejo: 'Sigues mejorando: mantén el plan.' };
    return { estado: 'estancado', sesiones: ses.length, consejo: 'Llevas 3 sesiones comparables sin superar tu marca anterior. Revisa sueño y comida, controla más la bajada, prueba otro rango o una variante, y considera una descarga si se repite en varios ejercicios.' };
  }
  /** Cada vez que mejoraste la marca, en orden. Las descargas no cuentan. */
  function records(lista_) {
    const out = []; let mejorE = 0, mejorKg = null, mejorR = 0;
    validas(lista_, x => !x.dl).forEach(x => {
      const e = ejercicio(x.n || ''), asistida = (porId[x.ej] ? porId[x.ej].carga : e.carga) === 'asistida';
      const s = seriesDe(x).slice().sort((a, b) => asistida ? a[0] - b[0] || b[1] - a[1] : (e1rm(b[0], b[1]) - e1rm(a[0], a[1])) || b[0] - a[0] || b[1] - a[1])[0];
      const est = asistida ? 0 : e1rm(s[0], s[1]);
      const nuevo = !out.length || (asistida ? s[0] < mejorKg - 0.01 || (Math.abs(s[0] - mejorKg) < 0.01 && s[1] > mejorR)
        : est ? est > mejorE + 0.01 || s[0] > mejorKg + 0.01 : s[1] > mejorR);
      if (!nuevo) return;
      out.push({ f: x.f || null, b: x.b || 1, w: x.w || null, kg: s[0], r: s[1], e1rm: Math.round(est * 10) / 10, asistida, inicial: !out.length });
      mejorE = Math.max(mejorE, est); mejorKg = mejorKg === null ? s[0] : asistida ? Math.min(mejorKg, s[0]) : Math.max(mejorKg, s[0]); mejorR = asistida && s[0] < mejorKg ? s[1] : Math.max(mejorR, s[1]);
    });
    return out;
  }

  // ---------- recuperación y descarga ----------
  const dias = f => Math.floor(Date.parse(f + 'T00:00:00Z') / 86400000);
  const RESPUESTAS = { s: { bien: 0, regular: 1, mal: 2 }, g: { no: 0, algo: 1, mucho: 2 }, c: { bajo: 0, medio: 1, alto: 2 } };
  const porEjercicio = historial => { const m = {}; Object.values(historial || {}).forEach(e => { if (e && e.ej) (m[e.ej] = m[e.ej] || []).push(e); }); return m; };
  function caidas(historial, hoy) {
    return Object.values(porEjercicio(historial)).filter(v => {
      const s = validas(v, x => !x.dl && !x.c); if (s.length < 2) return false;
      const u = s[s.length - 1], a = s.slice(0, -1).filter(x => (x.obj || null) === (u.obj || null)).pop();
      return !!a && u.f && dias(hoy) - dias(u.f) <= 14 && marca(u) < marca(a) * 0.95;
    }).length;
  }
  // Diario de descanso: { fecha: { h horas, cal calidad 1 muy mala … 5 muy buena, fat, est, mus 1 nada … 5 muchísimo } }. Todo opcional.
  const CAMPOS_DESCANSO = ['h', 'cal', 'fat', 'est', 'mus'], alto = v => v >= 4 ? 2 : v === 3 ? 1 : 0;
  /** Une las respuestas rápidas de la sesión y el diario: de cada señal queda la peor de las dos. */
  function unirRespuestas(checkins, diario, hoy) {
    const o = {}, pon = (f, k, n) => { o[f] = o[f] || {}; o[f][k] = Math.max(o[f][k] || 0, n); }, vale = f => /^\d{4}-\d{2}-\d{2}$/.test(f) && dias(hoy) - dias(f) >= 0 && dias(hoy) - dias(f) <= 7;
    Object.entries(checkins || {}).forEach(([f, v]) => { if (vale(f) && v) Object.keys(RESPUESTAS).forEach(k => { if (Object.prototype.hasOwnProperty.call(RESPUESTAS[k], v[k])) pon(f, k, RESPUESTAS[k][v[k]]); }); });
    Object.entries(diario || {}).forEach(([f, v]) => { if (!vale(f) || !v) return; if (v.cal) pon(f, 's', alto(6 - v.cal)); if (v.mus) pon(f, 'g', alto(v.mus)); if (v.fat) pon(f, 'c', alto(v.fat)); });
    return o;
  }
  const sumaDia = o => o ? (o.s || 0) + (o.g || 0) + (o.c || 0) : 0;
  /** Medias del diario en una ventana de n días que termina en «hasta». Los días sin anotar no cuentan. */
  function mediaDescanso(diario, hasta, n) {
    const fin = dias(hasta), v = Object.entries(diario || {}).filter(([f, x]) => x && /^\d{4}-\d{2}-\d{2}$/.test(f) && dias(f) <= fin && dias(f) > fin - n).map(x => x[1]), o = { desde: new Date((fin - n + 1) * 86400000).toISOString().slice(0, 10), hasta, dias: v.length, de: n };
    CAMPOS_DESCANSO.forEach(c => { const l = v.map(x => x[c]).filter(x => typeof x === 'number'); o[c] = l.length ? Math.floor(l.reduce((a, x) => a + x, 0) / l.length * 10 + 0.5) / 10 : null; o['n_' + c] = l.length; });
    return o;
  }
  /** Cuatro semanas de medias y, si hay al menos 3 días anotados en cada una de las dos últimas, qué cambió. */
  function tendenciasDescanso(diario, hoy) {
    const s = [3, 2, 1, 0].map(i => mediaDescanso(diario, new Date((dias(hoy) - 7 * i) * 86400000).toISOString().slice(0, 10), 7)), a = s[2], b = s[3], cambios = [], n1 = x => String(Math.round(Math.abs(x) * 10) / 10).replace('.', ',');
    const par = c => a['n_' + c] >= 3 && b['n_' + c] >= 3 ? b[c] - a[c] : null, h = par('h');
    if (h !== null && Math.abs(h) >= 0.5) cambios.push('Dormiste ' + n1(h) + ' h ' + (h < 0 ? 'menos' : 'más') + ' por noche que la semana anterior.');
    [['cal', 'La calidad del descanso', -1], ['fat', 'La fatiga', 1], ['est', 'El estrés', 1], ['mus', 'La carga muscular', 1]].forEach(([c, t]) => { const x = par(c); if (x !== null && Math.abs(x) >= 0.7) cambios.push(t + ' que anotas ' + (x > 0 ? 'subió' : 'bajó') + ' de ' + n1(a[c]) + ' a ' + n1(b[c]) + ' sobre 5.'); });
    return { semanas: s, cambios };
  }
  /** Propuesta para la sesión de hoy a partir de lo anotado. Nunca se aplica sola y nunca pide compensar un descanso. */
  function propuestaHoy(d) {
    const u = unirRespuestas(d.checkins, d.diario, d.hoy), hoy = sumaDia(u[d.hoy]), previos = Object.keys(u).filter(f => f < d.hoy && dias(d.hoy) - dias(f) <= 3), malos = previos.filter(f => sumaDia(u[f]) >= 4).length, x = (d.diario || {})[d.hoy] || {}, motivos = [];
    if (u[d.hoy]) { if (u[d.hoy].s === 2) motivos.push('descansaste mal'); if (u[d.hoy].c === 2) motivos.push('la fatiga es alta'); if (u[d.hoy].g === 2) motivos.push('tienes los músculos muy cargados'); }
    if (x.est >= 4) motivos.push('el estrés es alto');
    const nada = { accion: 'normal', motivos, texto: motivos.length ? 'Entrena según lo previsto si te apetece y corta antes si no va bien.' : '' };
    if (hoy < 4) return nada;
    if (malos >= 1) return { accion: 'descansar', motivos, texto: 'Llevas más de un día así. Descansar hoy es una buena opción: la sesión puede esperar y no pierdes nada por hacerla otro día.' };
    return { accion: 'reducir', motivos, texto: 'Puedes hacer hoy la sesión más ligera: una serie menos por ejercicio y una repetición más en reserva.' };
  }
  function recuperacion(d) {
    const juntas = unirRespuestas(d.checkins, d.diario, d.hoy), r = Object.values(juntas), bajadas = caidas(d.historial, d.hoy), senales = [], estres = Object.entries(d.diario || {}).filter(([f, v]) => v && v.est && dias(d.hoy) - dias(f) >= 0 && dias(d.hoy) - dias(f) <= 7).map(x => x[1].est);
    const mitad = k => r.length && r.filter(o => o[k] === 2).length * 2 >= r.length;
    if (mitad('s')) senales.push('Dormiste mal en tus últimas respuestas');
    if (mitad('g')) senales.push('Muchas agujetas');
    if (mitad('c')) senales.push('Cansancio alto');
    if (estres.length && estres.filter(x => x >= 4).length * 2 >= estres.length) senales.push('Estrés alto');
    if (bajadas >= 2) senales.push('Rendiste menos que la vez anterior en ' + bajadas + ' ejercicios');
    let nivel = 'sin_datos';
    if (r.length) { const media = r.reduce((a, o) => a + (o.s || 0) + (o.g || 0) + (o.c || 0), 0) / r.length; nivel = media >= 4 ? 'baja' : media >= 2 ? 'media' : 'buena'; }
    if (bajadas >= 2 && (nivel === 'sin_datos' || nivel === 'buena')) nivel = 'media';
    return { nivel, senales, respuestas: r.length, aviso: AVISO_RECUPERACION };
  }
  /** Solo sugiere descargar con dos señales distintas que se repiten. Nunca se aplica sola. */
  function descarga(d) {
    const no = { recomendar: false, motivos: [], texto: '' };
    if (d.yaEnDescarga || (d.rechazada && dias(d.hoy) - dias(d.rechazada) < 7)) return no;
    const rec = recuperacion(d), bajadas = caidas(d.historial, d.hoy), principiante = d.nivel === 'principiante', motivos = [];
    if (rec.nivel === 'baja' && rec.respuestas >= 2) motivos.push('Varias respuestas de sueño, agujetas o cansancio malas esta semana');
    if (bajadas >= (principiante ? 3 : 2)) motivos.push('Bajó tu rendimiento en ' + bajadas + ' ejercicios');
    const estancados = Object.values(porEjercicio(d.historial)).filter(v => estancamiento(v).estado === 'estancado' && validas(v).some(x => x.f && dias(d.hoy) - dias(x.f) <= 21)).length;
    if (estancados >= (principiante ? 3 : 2)) motivos.push(estancados + ' ejercicios llevan varias sesiones sin mejorar');
    if (motivos.length < 2) return no;
    return { recomendar: true, motivos, texto: 'Podría venirte bien una semana de descarga (menos series y más margen). Es una sugerencia estimada, no una medición. No se aplica nada hasta que la aceptes; si hay dolor, lo indicado es parar y consultar.' };
  }

  // ---------- equipamiento ----------
  // Una lista con «detalle» distingue banco, barra de dominadas y paralelas; las listas anteriores los daban por hechos
  const CUBRE = { banco: ['banco', 'barra', 'smith', 'maquina'], 'banco-romano': ['maquina'], dominadas: ['dominadas'], paralelas: ['paralelas'] };
  /** Qué falta para hacer un ejercicio con ese equipo (clave de EQUIPOS), o '' si se puede. De lo desconocido no se sabe: no falta nada. */
  function falta(nombre, equipo) {
    const x = porId[ejercicio(nombre).id]; if (!Array.isArray(equipo) || !x) return '';
    if (x.equipo && x.equipo !== 'corporal' && !equipo.includes(x.equipo)) return x.equipo;
    return equipo.includes('detalle') ? CUBRE[(x.requiere || []).find(q => !CUBRE[q].some(k => equipo.includes(k)))]?.[0] || '' : '';
  }
  const disponible = (nombre, equipo) => !falta(nombre, equipo);
  /** Otro ejercicio del mismo músculo principal que sí se puede hacer, o null. */
  function sustituto(nombre, etiqueta, equipo, evitar) {
    if (disponible(nombre, equipo)) return null;
    const e = ejercicio(nombre), principal = musculos(nombre, etiqueta).directos[0], zona = t => norm(String(t).split('·')[0]).trim(), lbl = zona(etiqueta || e.musculo);
    const fuera = (evitar || []).map(n => ejercicio(n).id);
    const c = CATALOGO.filter(x => x.id !== e.id && !fuera.includes(x.id) && x.sustituye !== false && x.carga !== 'combinada' && x.carga !== 'asistida'
      && x.generador !== false && gruposDe(x.musculo)[0] === principal && disponible(x.nombre, equipo));
    const patron = (porId[e.id] || {}).patron, nota = x => (patron && x.patron === patron ? 5 : 0) + (zona(x.musculo) === lbl ? 4 : 0) + ((x.tipo === 'i') === (e.tipo === 'i') ? 2 : 0) + (x.equipo !== 'corporal' ? 1 : 0);
    c.sort((a, b) => nota(b) - nota(a));
    return c.length ? c[0].nombre : null;
  }

  // ---------- consistencia ----------
  const lunes = n => n - ((n + 3) % 7);   // el día 0 (1970-01-01) fue jueves
  function adherencia(historial, o) {
    const fechas = [...new Set(Object.values(historial || {}).map(e => e && e.f).filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f || '')))];
    const total = o.semanas || 4, ahora = lunes(dias(o.hoy)), semanas = [];
    for (let i = total - 1; i >= 0; i--) { const desde = ahora - 7 * i; semanas.push({ desde: new Date(desde * 86400000).toISOString().slice(0, 10), dias: fechas.filter(f => lunes(dias(f)) === desde).length }); }
    const con = new Set(fechas.map(f => lunes(dias(f))));
    let racha = 0, s = con.has(ahora) ? ahora : ahora - 7; while (con.has(s)) { racha++; s -= 7; }
    let porcentaje = null;
    if (fechas.length && o.dias > 0) {
      const transcurridas = Math.min(total, (ahora - Math.min(...fechas.map(f => lunes(dias(f))))) / 7 + 1);
      porcentaje = Math.min(100, Math.round(semanas.reduce((a, x) => a + x.dias, 0) / (o.dias * transcurridas) * 100));
    }
    return { semanas, racha, porcentaje, dias: o.dias || 0 };
  }

  // ---------- constancia, logros y recordatorios ----------
  // Se cuentan semanas y sesiones, nunca volumen: nada de esto premia entrenar de más.
  const diaIso = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const fechasHechas = (historial, hoy) => [...new Set(Object.values(historial || {}).filter(e => e && seriesDe(e).length).map(e => e.f).filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && (!hoy || f <= hoy)))].sort();
  const metaDias = (v, porDefecto) => { const n = Math.round(Number(v)), d = n >= 1 ? n : Math.round(Number(porDefecto)) || 3; return Math.max(1, Math.min(6, d)); };
  /** Las últimas n semanas naturales (lunes a domingo), de la más antigua a la actual. */
  function semanasNaturales(historial, o) {
    const ahora = lunes(dias(o.hoy)), out = [];
    for (let i = (o.n || 8) - 1; i >= 0; i--) {
      const desde = ahora - 7 * i, hasta = desde + 6, ent = Object.values(historial || {}).filter(e => e && e.f && dias(e.f) >= desde && dias(e.f) <= hasta && seriesDe(e).length);
      out.push({ desde: diaIso(desde), dias: new Set(ent.map(e => e.f)).size, series: ent.reduce((a, e) => a + seriesDe(e).length, 0), kilos: Math.round(ent.reduce((a, e) => a + seriesDe(e).reduce((b, x) => b + x[0] * x[1], 0), 0)) });
    }
    return out;
  }
  /** Resumen de un mes «AAAA-MM»: lo que se registró, sin puntuarlo. */
  function resumenMes(historial, mes) {
    const ent = Object.values(historial || {}).filter(e => e && typeof e.f === 'string' && e.f.slice(0, 7) === mes && seriesDe(e).length), por = {};
    ent.forEach(e => { musculos(e.n || '', e.m).directos.forEach(m => { por[m] = (por[m] || 0) + seriesDe(e).length; }); });
    return { mes, dias: new Set(ent.map(e => e.f)).size, sesiones: new Set(ent.map(e => e.f + '|' + e.d)).size, series: ent.reduce((a, e) => a + seriesDe(e).length, 0), kilos: Math.round(ent.reduce((a, e) => a + seriesDe(e).reduce((b, x) => b + x[0] * x[1], 0), 0)),
      ejercicios: new Set(ent.map(e => e.ej)).size, records: recordsNuevos(historial).filter(x => x.f && x.f.slice(0, 7) === mes).length, musculos: Object.entries(por).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5) };
  }
  /** Semanas en las que se llegó a la meta. Una semana incompleta o una sola semana sin entrenar no cortan la racha; dos seguidas, sí. */
  function racha(historial, o) {
    const fechas = fechasHechas(historial, o.hoy), por = {}, meta = metaDias(o.meta);
    fechas.forEach(f => { const s = lunes(dias(f)); por[s] = (por[s] || 0) + 1; });
    const ahora = lunes(dias(o.hoy)); let actual = 0, mejor = 0, vacias = 0;
    for (let s = fechas.length ? lunes(dias(fechas[0])) : ahora; s <= ahora; s += 7) {
      const n = por[s] || 0;
      if (n >= meta) { actual++; vacias = 0; mejor = Math.max(mejor, actual); } else if (n) vacias = 0; else if (s < ahora && ++vacias >= 2) actual = 0;
    }
    return { actual, mejor, estaSemana: por[ahora] || 0, meta };
  }
  /** Días naturales seguidos con entrenamiento hasta hoy (o hasta ayer si hoy aún no se entrenó). */
  function diasSeguidos(historial, hoy) {
    const con = new Set(fechasHechas(historial, hoy)); let n = dias(hoy), total = 0;
    if (!con.has(hoy)) n--;
    while (con.has(diaIso(n))) { total++; n--; }
    return total;
  }
  /** Récords que superan a uno anterior (la primera marca de cada ejercicio no cuenta). */
  const recordsNuevos = historial => Object.values(porEjercicio(historial)).flatMap(v => records(v).filter(r => !r.inicial));
  function nuevoRecord(previas, ej, nombre, kg, r) {
    const antes = validas(previas, x => !x.dl); if (!antes.length) return false;
    const u = records(antes.concat({ ej, n: nombre, f: '9999-12-31', b: 99, w: 9, d: 9, s: [[kg, r]] })).pop();
    return !!u && u.f === '9999-12-31';
  }
  function logros(historial, o) {
    const sesiones = fechasHechas(historial, o.hoy).length, semanas = racha(historial, o).mejor, marcas = recordsNuevos(historial).length;
    const descargas = Object.values(historial || {}).some(e => e && e.dl && seriesDe(e).length) ? 1 : 0;
    const uno = (id, titulo, texto, tengo, meta) => ({ id, titulo, texto, hecho: tengo >= meta, avance: [Math.min(tengo, meta), meta] });
    return [uno('s1', 'Primera sesión', 'Registraste tu primer entrenamiento.', sesiones, 1),
      ...[10, 25, 50, 100].map(n => uno('s' + n, n + ' sesiones', 'Sesiones registradas, al ritmo que sea.', sesiones, n)),
      ...[4, 8, 12].map(n => uno('r' + n, n + ' semanas de constancia', 'Semanas en las que llegaste a tu meta.', semanas, n)),
      uno('pr1', 'Primer récord', 'Superaste una marca anterior.', marcas, 1), uno('pr10', '10 récords', 'Diez marcas superadas.', marcas, 10),
      uno('desc', 'Descarga hecha', 'Registraste una semana de descarga: bajar la carga también es entrenar bien.', descargas, 1)];
  }
  /** Recordatorio semanal como archivo de calendario: lo gestiona el teléfono, sin servidor ni servicios externos. dias: 1 = lunes. */
  function calendarioIcs(o) {
    const DIA = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], elegidos = [...new Set((o.dias || []).filter(d => Number.isInteger(d) && d >= 1 && d <= 7))].sort();
    const h = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(o.hora || '');
    if (!elegidos.length || !h || !/^\d{4}-\d{2}-\d{2}$/.test(o.hoy || '')) return '';
    let n = dias(o.hoy); while (!elegidos.includes((n + 3) % 7 + 1)) n++;
    const f = x => x.replace(/-/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FORJA//Entrenamiento//ES', 'BEGIN:VEVENT', 'UID:forja-entreno@local', 'DTSTAMP:' + f(o.hoy) + 'T000000Z',
      'DTSTART:' + f(diaIso(n)) + 'T' + h[1] + h[2] + '00', 'DURATION:PT1H30M', 'RRULE:FREQ=WEEKLY;BYDAY=' + elegidos.map(d => DIA[d - 1]).join(','), 'SUMMARY:Entrenar (FORJA)',
      'DESCRIPTION:Si necesitas descansar\\, no pasa nada.', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Entrenar (FORJA)', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }

  // ---------- informe para un coach (futuro) ----------
  /** Resumen sin datos personales. Lo relativo a salud solo entra con autorización. */
  function informe(d) {
    const ejercicios = Object.values(porEjercicio(d.historial)).map(v => {
      const s = validas(v), u = s[s.length - 1]; if (!u) return null;
      return { id: u.ej, nombre: porId[u.ej] ? porId[u.ej].nombre : 'Ejercicio propio', sesiones: s.length, ultima: { fecha: u.f || null, series: seriesDe(u) },
        mejor_1rm_estimado: Math.round(Math.max(...s.flatMap(x => seriesDe(x).map(y => e1rm(y[0], y[1])))) * 10) / 10, estado: estancamiento(v).estado };
    }).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
    return { version: 1, fecha: d.hoy, nivel: d.nivel || null, dias_por_semana: d.dias || null, ejercicios, adherencia: adherencia(d.historial, { hoy: d.hoy, dias: d.dias }),
      recuperacion: d.conSalud ? recuperacion(d) : null, limitaciones: [AVISO_E1RM, AVISO_RECUPERACION, 'Los datos los escribe la persona y pueden tener errores.'] };
  }

  return { MUS_KEYS, MUS_LABEL, EQUIPOS, AVISO_E1RM, AVISO_RECUPERACION, AVISO_DOLOR, CATALOGO, norm, ejercicio, canon, falta, porId: id => porId[id] || null, gruposDe, musculos, volumen, serie, e1rm, porcentaje, rango,
    entradas, archivar, recomendar, estancamiento, records, recuperacion, mediaDescanso, resumenMes, tendenciasDescanso, propuestaHoy, descarga, disponible, sustituto, adherencia, informe,
    metaDias, semanasNaturales, racha, diasSeguidos, nuevoRecord, recordsNuevos, logros, calendarioIcs };
}
if (typeof module !== 'undefined' && module.exports) module.exports = crearMotor;
