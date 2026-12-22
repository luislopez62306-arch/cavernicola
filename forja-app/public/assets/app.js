(function(){
  const DATA = JSON.parse(document.getElementById('plan-data').textContent);
  const BASE_PLAN = DATA.dias, SEM = DATA.sem; let PLAN = BASE_PLAN; let CUSTOM = null;
  const $ = s => document.querySelector(s);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // ---------- state ----------
  // app con cuentas: sin autorización no se piden ni muestran medidas (en las demás versiones se quedan en el dispositivo)
  let SALUD = window.FORJA_SALUD !== false;
  const S = { week: 1, day: 1, prog: {}, over: {}, body: [], hist: {} }; // prog["w1"]["d1|i|j"] = {kg, r, ok, rir?, f?, ej?} · hist: entradas por ejercicio
  // Sueño, agujetas, cansancio y molestias: en la app con cuentas solo se guardan con autorización
  let RECUP = window.FORJA_RECUP !== false;
  // Reglas y cálculos: tools/motor.js (única fuente)
  // Regla única sobre dolor: ningún texto puede invitar a entrenar tolerándolo (fuente: tools/seguridad.json).
function crearSeguridad(CFG){
  const REGLA = CFG.regla_dolor, PATRONES = CFG.patrones_tolerancia.map(p => new RegExp(p, 'iu'));
  const inseguro = t => PATRONES.some(r => r.test(t));
  /** Cambia cada frase que tolera dolor por la regla (una sola vez). El resto no se toca. */
  function texto(t){
    if (typeof t !== 'string' || !inseguro(t)) return t;
    let puesta = false; const out = [];
    for (const frase of t.split(/(?<=[.!?])\s+/u)) { if (!inseguro(frase)) out.push(frase); else if (!puesta) { out.push(REGLA); puesta = true; } }
    return out.join(' ');
  }
  const todo = v => typeof v === 'string' ? texto(v) : Array.isArray(v) ? v.map(todo) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, todo(x)])) : v;
  const sinFinisher = (les, musculo) => (CFG.zonas_sin_finisher[les] || []).includes(musculo);
  return { REGLA, texto, todo, sinFinisher };
}
if (typeof module !== 'undefined' && module.exports) module.exports = crearSeguridad;
  const SEGURIDAD = crearSeguridad({"regla_dolor":"Si un ejercicio molesta, detenlo y no entrenes con dolor; usa otra variante solo si no molesta nada y consulta con un profesional sanitario si continúa, es intenso o va a más.","zonas_sin_finisher":{"rodilla":["cuadriceps"],"hombro":["hombro","pecho"],"lumbar":["femoral"]},"patrones_tolerancia":["(dolor|molesti[a-z]*)[^.;!?]{0,60}(\\d{1,2})\\s*(/|sobre|de)\\s*(10|diez)","(\\d{1,2})\\s*(/|sobre|de)\\s*(10|diez)[^.;!?]{0,30}(dolor|molesti)","(dolor|molestia)s?\\s+(es\\s+|sea\\s+|muy\\s+)?(leve|ligero|ligera|tolerable|soportable|aceptable|manejable)","(?<!no )(?<!nunca )(aguanta|soporta|ignora|tolera|entrena[a-z]*\\s+(con|a pesar del?|a través del?|atravesando)|a pesar del?|a través del?|atravesando)\\s+((el|la|un|una|tu)\\s+)?(dolor|molestia)","no pain,?\\s*no gain","sin dolor no hay"]});
  // Motor de entrenamiento de FORJA: reglas y cálculos, sin DOM, sin red y sin reloj propio.
// Es la única fuente de estas reglas (ver docs/fase-2a/MOTOR.md). tools/build.py lo inserta en la app
// y las pruebas lo cargan en Node con el mismo catálogo (tools/ejercicios.json).
function crearMotor(CATALOGO) {
  'use strict';
  const MUS_KEYS = [['pecho','pecho'],['deltoides','hombro'],['hombro','hombro'],['bíceps','biceps'],['braquial','biceps'],['tríceps','triceps'],['cuádriceps','cuadriceps'],['femoral','femoral'],['glúteo','gluteo'],['dorsal','dorsal'],['espalda','dorsal'],['trapecio','trapecio'],['romboides','trapecio'],['gastrocnemio','pantorrilla'],['sóleo','pantorrilla'],['pantorrilla','pantorrilla'],['abdomen','abs']];
  const MUS_LABEL = { pecho:'Pecho', hombro:'Hombros', biceps:'Bíceps', triceps:'Tríceps', cuadriceps:'Cuádriceps', femoral:'Femoral', gluteo:'Glúteo', dorsal:'Dorsal', trapecio:'Trapecio', pantorrilla:'Pantorrillas', abs:'Abdomen' };
  const EQUIPOS = { barra:'Barra y banco', mancuernas:'Mancuernas', maquina:'Máquinas', polea:'Poleas', smith:'Multipower (Smith)' };
  const AVISO_E1RM = 'El 1RM estimado sale de la fórmula de Epley a partir de tus series. Es una aproximación: pierde precisión por encima de 10–12 repeticiones, cambia con la técnica y el ejercicio, y no hace falta probar tu máximo para usarlo.';
  const AVISO_RECUPERACION = 'Es una estimación a partir de lo que respondes y registras; no es una medición fisiológica ni un diagnóstico.';
  const AVISO_DOLOR = 'Marcaste molestia en este ejercicio: no lo hagas hoy y no entrenes con dolor. Sáltalo, o usa otra variante solo si no molesta nada, y consulta con un profesional sanitario si continúa, empeora o aparece en reposo.';

  // ---------- catálogo ----------
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const porNombre = {}, porId = {};
  CATALOGO.forEach(x => { porId[x.id] = x; [x.nombre].concat(x.alias || []).forEach(n => { porNombre[norm(n)] = x; }); });
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  function ejercicio(nombre) {
    const k = norm(nombre), x = porNombre[k];
    if (x) return { id: x.id, nombre: x.nombre, conocido: true, musculo: x.musculo, equipo: x.equipo, tipo: x.tipo, indirectos: (x.indirectos || []).slice(), carga: x.carga || 'externa', sustituye: x.sustituye !== false };
    const slug = k.replace(/ /g, '-').slice(0, 22).replace(/-+$/, '') || 'ejercicio';
    return { id: 'x-' + slug + '-' + hash(k), nombre: String(nombre || 'Ejercicio'), conocido: false, musculo: '', equipo: null, tipo: null, indirectos: [], carga: 'externa', sustituye: false };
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
        const id = typeof v.ej === 'string' && v.ej ? v.ej : actual.id, x = porId[id];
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
      return fin('subir', kg, 'Completaste tus series con ' + texto + ' llegando a ' + lista(trabajo) + ' repeticiones (rango ' + d.reps + '). ' + (asistida ? 'Quita un poco de ayuda: ' : 'Sube un paso: ') + coma(kg) + ' kg, y vuelve a ' + lo + ' repeticiones.', lo);
    }
    const meta = Math.min(hi, Math.max(lo, minR + 1));
    return fin('mantener', top, (top ? 'Repite ' + coma(top) + ' kg' : 'Repite') + ' e intenta llegar a ' + meta + ' repeticiones con el margen indicado antes de subir.', meta);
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
  function respuestas(checkins, hoy) {
    return Object.entries(checkins || {}).filter(([f, v]) => /^\d{4}-\d{2}-\d{2}$/.test(f) && v && dias(hoy) - dias(f) >= 0 && dias(hoy) - dias(f) <= 7)
      .map(([, v]) => { const o = {}; Object.keys(RESPUESTAS).forEach(k => { if (Object.prototype.hasOwnProperty.call(RESPUESTAS[k], v[k])) o[k] = RESPUESTAS[k][v[k]]; }); return o; })
      .filter(o => Object.keys(o).length);
  }
  function recuperacion(d) {
    const r = respuestas(d.checkins, d.hoy), bajadas = caidas(d.historial, d.hoy), senales = [];
    const mitad = k => r.length && r.filter(o => o[k] === 2).length * 2 >= r.length;
    if (mitad('s')) senales.push('Dormiste mal en tus últimas respuestas');
    if (mitad('g')) senales.push('Muchas agujetas');
    if (mitad('c')) senales.push('Cansancio alto');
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
  function disponible(nombre, equipo) { const e = ejercicio(nombre); return !Array.isArray(equipo) || !e.equipo || e.equipo === 'corporal' || equipo.includes(e.equipo); }
  /** Otro ejercicio del mismo músculo principal que sí se puede hacer, o null. */
  function sustituto(nombre, etiqueta, equipo, evitar) {
    if (disponible(nombre, equipo)) return null;
    const e = ejercicio(nombre), principal = musculos(nombre, etiqueta).directos[0], lbl = norm(etiqueta || e.musculo);
    const fuera = (evitar || []).map(n => ejercicio(n).id);
    const c = CATALOGO.filter(x => x.id !== e.id && !fuera.includes(x.id) && x.sustituye !== false && x.carga !== 'combinada' && x.carga !== 'asistida'
      && gruposDe(x.musculo)[0] === principal && disponible(x.nombre, equipo));
    const nota = x => (norm(x.musculo) === lbl ? 4 : 0) + (x.tipo === e.tipo ? 2 : 0) + (x.equipo !== 'corporal' ? 1 : 0);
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

  return { MUS_KEYS, MUS_LABEL, EQUIPOS, AVISO_E1RM, AVISO_RECUPERACION, AVISO_DOLOR, CATALOGO, norm, ejercicio, porId: id => porId[id] || null, gruposDe, musculos, volumen, serie, e1rm, rango,
    entradas, archivar, recomendar, estancamiento, records, recuperacion, descarga, disponible, sustituto, adherencia, informe,
    metaDias, semanasNaturales, racha, diasSeguidos, nuevoRecord, recordsNuevos, logros, calendarioIcs };
}
if (typeof module !== 'undefined' && module.exports) module.exports = crearMotor;
  const MOTOR = crearMotor([{"id":"press-banca-inclinado","nombre":"Press inclinado con barra a 30°","musculo":"Pecho superior","equipo":"barra","tipo":"c","indirectos":["hombro","triceps"]},{"id":"press-inclinado-smith","nombre":"Smith inclinado","musculo":"Pecho superior","equipo":"smith","tipo":"a","indirectos":["hombro","triceps"]},{"id":"press-inclinado-mancuernas","nombre":"Press inclinado con mancuernas a 30°","musculo":"Pecho superior","equipo":"mancuernas","tipo":"a","indirectos":["hombro","triceps"]},{"id":"press-inclinado-neutro","nombre":"Press inclinado con mancuernas, agarre neutro","musculo":"Pecho superior","equipo":"mancuernas","tipo":"c","indirectos":["hombro","triceps"],"sustituye":false},{"id":"press-inclinado-maquina","nombre":"Press inclinado en máquina","musculo":"Pecho superior","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"]},{"id":"press-plano-mancuernas","nombre":"Press plano con mancuernas","musculo":"Pecho medio","equipo":"mancuernas","tipo":"c","indirectos":["hombro","triceps"]},{"id":"press-plano-maquina","nombre":"Press plano en máquina","musculo":"Pecho medio","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"]},{"id":"press-convergente","nombre":"Máquina de press convergente","musculo":"Pecho completo","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"]},{"id":"press-hammer","nombre":"Press en Hammer Strength","musculo":"Pecho completo","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"]},{"id":"press-declinado-maquina","nombre":"Press declinado en máquina","musculo":"Pecho inferior","equipo":"maquina","tipo":"a","indirectos":["triceps","hombro"]},{"id":"fondos-inclinados","nombre":"Fondos con torso inclinado","musculo":"Pecho inferior","equipo":"corporal","tipo":"a","indirectos":["triceps","hombro"],"carga":"corporal"},{"id":"fondos-lastre","nombre":"Fondos con lastre, torso inclinado","musculo":"Pecho inferior · tríceps","equipo":"corporal","tipo":"a","indirectos":["hombro"],"carga":"corporal"},{"id":"cruces-polea-baja","nombre":"Cruces en polea de abajo hacia arriba","musculo":"Pecho superior","equipo":"polea","tipo":"i","indirectos":["hombro"]},{"id":"cruces-polea-alta","nombre":"Cruces en polea alta","musculo":"Pecho","equipo":"polea","tipo":"i","indirectos":["hombro"]},{"id":"aperturas-peck-deck","nombre":"Aperturas en peck deck","musculo":"Pecho","equipo":"maquina","tipo":"i","indirectos":["hombro"]},{"id":"aperturas-inclinadas","nombre":"Aperturas inclinadas con mancuerna","musculo":"Pecho superior","equipo":"mancuernas","tipo":"i","indirectos":["hombro"]},{"id":"dominadas-lastradas","nombre":"Dominadas lastradas","musculo":"Dorsal ancho","equipo":"corporal","tipo":"c","indirectos":["biceps","trapecio"],"carga":"corporal"},{"id":"dominadas-neutras","nombre":"Dominadas agarre neutro","musculo":"Dorsal ancho","equipo":"corporal","tipo":"c","indirectos":["biceps","trapecio"],"carga":"corporal"},{"id":"dominadas-asistidas","nombre":"Dominadas neutras asistidas","musculo":"Dorsal ancho","equipo":"maquina","tipo":"a","indirectos":["biceps"],"carga":"asistida"},{"id":"jalon-pesado","nombre":"Jalón al pecho pesado","musculo":"Dorsal ancho","equipo":"polea","tipo":"c","indirectos":["biceps"]},{"id":"jalon-neutro","nombre":"Jalón al pecho, agarre neutro","musculo":"Dorsal ancho","equipo":"polea","tipo":"a","alias":["Jalón al pecho con agarre neutro","Jalón con agarre neutro"],"indirectos":["biceps"]},{"id":"jalon-unilateral","nombre":"Jalón unilateral en polea","musculo":"Dorsal ancho","equipo":"polea","tipo":"i","indirectos":["biceps"]},{"id":"remo-barra","nombre":"Remo con barra","musculo":"Espalda media · dorsal","equipo":"barra","tipo":"c","indirectos":["biceps","hombro"]},{"id":"remo-pendlay","nombre":"Remo Pendlay","musculo":"Espalda media · dorsal","equipo":"barra","tipo":"c","indirectos":["biceps","hombro"]},{"id":"remo-apoyo-pecho","nombre":"Remo con apoyo en el pecho","musculo":"Dorsal · romboides","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro"]},{"id":"remo-maquina-apoyo","nombre":"Remo en máquina con apoyo en el pecho","musculo":"Dorsal · romboides","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro"]},{"id":"remo-polea","nombre":"Remo sentado en polea","musculo":"Dorsal · romboides","equipo":"polea","tipo":"a","indirectos":["biceps","hombro"]},{"id":"remo-mancuerna","nombre":"Remo con mancuerna a una mano","musculo":"Dorsal · espalda baja","equipo":"mancuernas","tipo":"a","indirectos":["biceps","hombro"]},{"id":"remo-unilateral-maquina","nombre":"Remo unilateral en máquina","musculo":"Dorsal · espalda baja","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro"]},{"id":"remo-t","nombre":"Remo en T","musculo":"Espalda media · trapecio","equipo":"barra","tipo":"c","indirectos":["biceps","hombro"]},{"id":"remo-t-apoyo","nombre":"Remo en T con apoyo","musculo":"Espalda media","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro"]},{"id":"pullover-polea","nombre":"Pullover en polea","musculo":"Dorsal (aislado)","equipo":"polea","tipo":"i","indirectos":["triceps"]},{"id":"pullover-mancuerna","nombre":"Pullover con mancuerna","musculo":"Dorsal (aislado)","equipo":"mancuernas","tipo":"i","indirectos":["pecho","triceps"]},{"id":"press-militar-sentado","nombre":"Press militar sentado con mancuernas","musculo":"Deltoides anterior y lateral","equipo":"mancuernas","tipo":"c","indirectos":["triceps"]},{"id":"press-hombro-maquina","nombre":"Press de hombro en máquina","musculo":"Deltoides anterior y lateral","equipo":"maquina","tipo":"a","indirectos":["triceps"]},{"id":"press-militar-maquina","nombre":"Press militar en máquina","musculo":"Deltoides anterior","equipo":"maquina","tipo":"c","indirectos":["triceps"]},{"id":"press-militar-mancuernas","nombre":"Press militar con mancuernas","musculo":"Deltoides anterior","equipo":"mancuernas","tipo":"c","indirectos":["triceps"]},{"id":"press-maquina-neutro","nombre":"Press en máquina con agarre neutro","musculo":"Deltoides anterior","equipo":"maquina","tipo":"c","indirectos":["triceps"]},{"id":"elevacion-frontal-disco","nombre":"Elevación frontal con disco ligera","musculo":"Deltoides anterior","equipo":"mancuernas","tipo":"i","sustituye":false},{"id":"laterales-polea","nombre":"Elevaciones laterales en polea","musculo":"Deltoides lateral","equipo":"polea","tipo":"i","alias":["Laterales en polea","Laterales en polea a una mano","Elevación lateral en polea a una mano"]},{"id":"laterales-mancuernas","nombre":"Elevaciones laterales con mancuernas","musculo":"Deltoides lateral","equipo":"mancuernas","tipo":"i","alias":["Laterales con mancuerna"]},{"id":"laterales-maquina","nombre":"Elevaciones laterales en máquina","musculo":"Deltoides lateral","equipo":"maquina","tipo":"i","alias":["Laterales en máquina"]},{"id":"face-pull","nombre":"Face pull","musculo":"Deltoides posterior","equipo":"polea","tipo":"i","indirectos":["trapecio"]},{"id":"pajaros-maquina","nombre":"Pájaros en máquina","musculo":"Deltoides posterior","equipo":"maquina","tipo":"i","alias":["Pájaros en máquina (reverse peck deck)"],"indirectos":["trapecio"]},{"id":"pajaros-mancuernas","nombre":"Pájaros con mancuernas","musculo":"Deltoides posterior","equipo":"mancuernas","tipo":"i","indirectos":["trapecio"]},{"id":"pajaros-polea","nombre":"Pájaros en polea cruzada","musculo":"Deltoides posterior","equipo":"polea","tipo":"i","indirectos":["trapecio"]},{"id":"sentadilla-libre-profunda","nombre":"Sentadilla libre profunda","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"c","alias":["Sentadilla libre o hack"],"indirectos":["femoral","abs"]},{"id":"sentadilla-hack","nombre":"Sentadilla hack","musculo":"Cuádriceps · glúteo","equipo":"maquina","tipo":"c","alias":["Hack en máquina"]},{"id":"sentadilla-hack-pendulo","nombre":"Sentadilla hack o péndulo","musculo":"Cuádriceps (vasto lateral)","equipo":"maquina","tipo":"a","indirectos":["gluteo"]},{"id":"sentadilla-perfecta-inversa","nombre":"Sentadilla perfecta inversa","musculo":"Cuádriceps (vasto lateral)","equipo":"maquina","tipo":"a","alias":["Sentadilla perfecta inversa (o hack inversa)"],"indirectos":["gluteo"]},{"id":"sentadilla-smith-talones","nombre":"Sentadilla en Smith con talones elevados","musculo":"Cuádriceps (vasto medial)","equipo":"smith","tipo":"a","indirectos":["gluteo"]},{"id":"prensa-45","nombre":"Prensa de piernas a 45°","musculo":"Cuádriceps","equipo":"maquina","tipo":"c","alias":["Prensa de piernas, pies bajos"],"indirectos":["gluteo","femoral"]},{"id":"prensa-horizontal","nombre":"Prensa horizontal","musculo":"Cuádriceps","equipo":"maquina","tipo":"c","indirectos":["gluteo"]},{"id":"prensa-rango-limitado","nombre":"Prensa 45° con rango limitado (hasta 90°)","musculo":"Cuádriceps","equipo":"maquina","tipo":"c","indirectos":["gluteo"],"sustituye":false},{"id":"isometrico-prensa","nombre":"Isométrico en prensa 3×30 s","musculo":"Cuádriceps","equipo":"maquina","tipo":"i","carga":"combinada","sustituye":false},{"id":"bulgara","nombre":"Sentadilla búlgara","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["femoral"]},{"id":"bulgara-inclinada","nombre":"Sentadilla búlgara con torso inclinado","musculo":"Glúteo · femoral","equipo":"mancuernas","tipo":"a","indirectos":["cuadriceps"]},{"id":"zancadas-caminando","nombre":"Zancadas caminando","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["femoral"]},{"id":"zancada-atras-smith","nombre":"Zancada atrás en Smith","musculo":"Glúteo · femoral","equipo":"smith","tipo":"a","indirectos":["cuadriceps"]},{"id":"extension-cuadriceps","nombre":"Extensión de cuádriceps","musculo":"Cuádriceps","equipo":"maquina","tipo":"i"},{"id":"extension-rango-corto","nombre":"Extensión de cuádriceps en rango corto","musculo":"Cuádriceps","equipo":"maquina","tipo":"i","sustituye":false},{"id":"sissy-squat","nombre":"Sissy squat asistida","musculo":"Cuádriceps","equipo":"corporal","tipo":"i","carga":"corporal"},{"id":"biserie-ext-curl-sentado","nombre":"Biserie: extensión de cuádriceps + curl femoral sentado","musculo":"Cuádriceps · femoral","equipo":"maquina","tipo":"i","carga":"combinada"},{"id":"ext-curl-acostado","nombre":"Extensión + curl femoral acostado","musculo":"Cuádriceps · femoral","equipo":"maquina","tipo":"i","carga":"combinada"},{"id":"curl-femoral-sentado","nombre":"Curl femoral sentado","musculo":"Femoral","equipo":"maquina","tipo":"i"},{"id":"curl-femoral-acostado","nombre":"Curl femoral acostado","musculo":"Femoral","equipo":"maquina","tipo":"i"},{"id":"curl-nordico","nombre":"Curl femoral nórdico asistido","musculo":"Femoral","equipo":"corporal","tipo":"c","indirectos":["gluteo"],"carga":"corporal"},{"id":"peso-muerto-rumano","nombre":"Peso muerto rumano","musculo":"Femoral · glúteo","equipo":"barra","tipo":"c","indirectos":["dorsal","trapecio"]},{"id":"rumano-mancuernas","nombre":"Rumano con mancuernas","musculo":"Femoral · glúteo","equipo":"mancuernas","tipo":"c","indirectos":["dorsal","trapecio"]},{"id":"hip-thrust","nombre":"Hip thrust","musculo":"Glúteo mayor","equipo":"barra","tipo":"a","indirectos":["femoral"]},{"id":"hip-thrust-maquina","nombre":"Hip thrust en máquina","musculo":"Glúteo mayor","equipo":"maquina","tipo":"a","indirectos":["femoral"]},{"id":"hip-thrust-ligero","nombre":"Hip thrust ligero","musculo":"Glúteo","equipo":"barra","tipo":"a","indirectos":["femoral"],"sustituye":false},{"id":"puente-una-pierna","nombre":"Puente de glúteo a una pierna","musculo":"Glúteo","equipo":"corporal","tipo":"a","indirectos":["femoral"],"carga":"corporal"},{"id":"pantorrilla-pie","nombre":"Pantorrilla de pie","musculo":"Gastrocnemio","equipo":"maquina","tipo":"i"},{"id":"pantorrilla-prensa","nombre":"Pantorrilla en prensa","musculo":"Gastrocnemio","equipo":"maquina","tipo":"i"},{"id":"pantorrilla-sentado","nombre":"Pantorrilla sentado","musculo":"Sóleo","equipo":"maquina","tipo":"i"},{"id":"curl-inclinado","nombre":"Curl inclinado con mancuernas","musculo":"Bíceps (cabeza larga)","equipo":"mancuernas","tipo":"i"},{"id":"curl-bayesiano","nombre":"Curl bayesiano en polea","musculo":"Bíceps (cabeza larga)","equipo":"polea","tipo":"i"},{"id":"curl-barra","nombre":"Curl con barra","musculo":"Bíceps","equipo":"barra","tipo":"i"},{"id":"curl-barra-z","nombre":"Curl con barra Z","musculo":"Bíceps","equipo":"barra","tipo":"i"},{"id":"curl-predicador-maquina","nombre":"Curl en máquina predicador","musculo":"Bíceps","equipo":"maquina","tipo":"i"},{"id":"curl-martillo","nombre":"Curl martillo","musculo":"Braquial · antebrazo","equipo":"mancuernas","tipo":"i"},{"id":"curl-martillo-polea","nombre":"Curl martillo en polea","musculo":"Braquial · antebrazo","equipo":"polea","tipo":"i","alias":["Curl martillo en polea con cuerda"]},{"id":"frances-barra-z","nombre":"Press francés con barra Z","musculo":"Tríceps (cabeza larga)","equipo":"barra","tipo":"i"},{"id":"frances-polea","nombre":"Press francés en polea","musculo":"Tríceps (cabeza larga)","equipo":"polea","tipo":"i"},{"id":"extension-cabeza-polea","nombre":"Extensión de tríceps sobre la cabeza en polea","musculo":"Tríceps (cabeza larga)","equipo":"polea","tipo":"i","alias":["Extensión sobre la cabeza en polea"]},{"id":"extension-mancuerna","nombre":"Extensión con mancuerna a dos manos","musculo":"Tríceps (cabeza larga)","equipo":"mancuernas","tipo":"i","alias":["Extensión con mancuerna"]},{"id":"pushdown-cuerda","nombre":"Pushdown de tríceps con cuerda","musculo":"Tríceps (cabeza lateral)","equipo":"polea","tipo":"i","alias":["Pushdown con cuerda"]},{"id":"pushdown-barra-v","nombre":"Pushdown con barra V","musculo":"Tríceps (cabeza lateral)","equipo":"polea","tipo":"i"},{"id":"fondos-maquina","nombre":"Fondos en máquina","musculo":"Tríceps","equipo":"maquina","tipo":"a","indirectos":["pecho","hombro"]},{"id":"press-cerrado-smith","nombre":"Press cerrado en Smith","musculo":"Tríceps","equipo":"smith","tipo":"a","indirectos":["pecho","hombro"]},{"id":"superserie-curl-extension","nombre":"Superserie: curl en polea + extensión de tríceps en polea","musculo":"Bíceps · tríceps","equipo":"polea","tipo":"i","carga":"combinada"},{"id":"curl-extension-mancuernas","nombre":"Curl y extensión con mancuernas","musculo":"Bíceps · tríceps","equipo":"mancuernas","tipo":"i","carga":"combinada"},{"id":"piernas-colgado","nombre":"Elevación de piernas colgado","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"corporal"},{"id":"rodillas-banco","nombre":"Elevación de rodillas en banco","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"corporal"},{"id":"crunch-polea","nombre":"Crunch en polea alta","musculo":"Abdomen","equipo":"polea","tipo":"i"},{"id":"crunch-maquina","nombre":"Crunch en máquina","musculo":"Abdomen","equipo":"maquina","tipo":"i"},{"id":"rueda-abdominal","nombre":"Rueda abdominal","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"corporal"},{"id":"plancha-larga","nombre":"Plancha larga","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"combinada","sustituye":false}]);
  const { MUS_KEYS, MUS_LABEL } = MOTOR, e1rm = MOTOR.e1rm, groupsOf = MOTOR.gruposDe;
  const hoyISO = () => { const d = new Date(), p = n => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); };
  const kgTxt = n => String(Math.round(n*100)/100).replace('.',',');

  const isDeload = w => /descarga/i.test(SEM[w-1][1]);
  const setsFor = (w, s) => isDeload(w) ? Math.max(1, Math.ceil(s/2)) : s;
  // Cómo cambia cada ejercicio con la semana: reps, variante, serie extra y ejercicio añadido
  const VAR_WHY = {
    'Sentadilla hack o péndulo':['Sentadilla perfecta inversa: de cara a la máquina, la rodilla avanza más.','Carga el vasto medial y cambia la curva de resistencia, como la usaba el Charro Lomelí.'],
    'Biserie: extensión de cuádriceps + curl femoral sentado':['El femoral pasa a la máquina acostada.','Con la cadera extendida el femoral trabaja en otra longitud; un estímulo distinto para la semana de sobrecarga.'],
    'Crunch en polea alta':['Crunch en máquina: trayectoria guiada.','Te deja cargar más y concentrarte en enrollar la columna.'],
    'Elevaciones laterales en máquina':['Laterales en polea: tensión constante desde abajo.','La polea carga el deltoides también en la parte baja del recorrido, donde la mancuerna no pesa.'],
    'Elevación de piernas colgado':['Elevación de rodillas en banco o paralelas.','Menos agarre y menos balanceo: el abdomen trabaja sin que el antebrazo limite.'],
    'Máquina de press convergente':['Hammer Strength: brazos independientes y trayectoria más abierta.','Cada pecho trabaja por separado y se estira más abajo; el lado fuerte ya no compensa al débil.'],
    'Elevaciones laterales en polea':['Laterales con mancuerna: la carga es mayor en la parte alta del recorrido.','La polea cargaba abajo; la mancuerna carga arriba. El deltoides recibe estímulo en otro punto de la curva.'],
    'Press francés con barra Z':['Press francés en polea con tensión constante en todo el recorrido.','Tras 3 semanas con barra, la polea alivia los codos y no pierde tensión arriba.'],
    'Extensión de tríceps sobre la cabeza en polea':['Una mancuerna a dos manos sobre la cabeza: la carga cae más en el estiramiento.','Cambia la curva de resistencia; el estiramiento es lo que más hipertrofia la cabeza larga.'],
    'Prensa de piernas a 45°':['Hack en máquina: espalda apoyada y torso más vertical.','Más cuádriceps y menos cadera, con otro ángulo de rodilla que la prensa.'],
    'Sentadilla búlgara':['Zancadas caminando: mismo patrón unilateral, más dinámico.','Menos exigencia de equilibrio, más fatiga metabólica y estímulo nuevo para glúteo y cuádriceps.'],
    'Curl femoral sentado':['Curl femoral acostado: cadera extendida en lugar de flexionada.','Cambia el punto de máxima tensión del femoral y trabaja otras fibras.'],
    'Pantorrilla de pie':['Pantorrilla en prensa: misma elevación con la espalda libre de carga.','Puedes subir peso con seguridad y llegar más cerca del fallo.'],
    'Remo en máquina con apoyo en el pecho':['Remo sentado en polea: rango más largo y tensión continua.','La polea no pierde tensión al estirar el dorsal.'],
    'Pullover en polea':['Pullover con mancuerna: la carga máxima cae en el estiramiento.','Justo donde la polea suelta tensión; el dorsal se estira bajo carga.'],
    'Face pull':['Pájaros con mancuernas: aíslan el deltoides posterior.','El trapecio medio deja de robar trabajo y el hombro posterior recibe más tensión.'],
    'Curl inclinado con mancuernas':['Curl bayesiano en polea: el brazo queda por detrás del cuerpo con tensión constante.','Estira más la cabeza larga del bíceps que las mancuernas.'],
    'Curl martillo':['Martillo en polea con cuerda: misma posición neutra con resistencia constante.','Menos inercia y tensión continua en braquial y antebrazo.'],
    'Cruces en polea de abajo hacia arriba':['Aperturas inclinadas con mancuerna: la carga cae en el estiramiento.','La polea carga la contracción; la mancuerna carga el pecho estirado.'],
    'Press militar en máquina':['Press militar con mancuernas: más rango y control de cada hombro.','Obliga a estabilizar y recluta más fibras que la máquina.'],
    'Elevaciones laterales con mancuernas':['Laterales en máquina: tensión constante desde el primer centímetro.','Puedes llevar la serie al fallo sin trampas de balanceo.'],
    'Pushdown de tríceps con cuerda':['Pushdown con barra V: agarre fijo que permite más carga.','Cambia el ángulo de muñeca y el reclutamiento de la cabeza lateral.'],
    'Hip thrust':['Hip thrust en máquina: mismo patrón con carga más cómoda.','Menos fatiga en cadera y menos logística; llegas más cerca del fallo en el glúteo.'],
    'Prensa a una pierna':['Zancada inversa: de empuje guiado a patrón libre.','Más estiramiento de glúteo y control de cadera.'],
    'Sentadilla en Smith con talones elevados':['Sentadilla ciclista con mancuernas: torso vertical y rodilla adelante.','Otra carga y otro ángulo para el vasto medial del cuádriceps.'],
    'Pantorrilla sentado':['Pantorrilla en prensa: rodilla casi extendida.','Pasas de trabajar sóleo a un trabajo más global del gemelo.'],
    'Remo con mancuerna a una mano':['Remo unilateral en máquina: el torso va apoyado.','Subes la carga y todo el trabajo se enfoca en dorsal, no en estabilizar.'],
    'Pájaros en máquina (reverse peck deck)':['Pájaros en polea cruzada: recorrido más libre.','Tensión constante para el hombro posterior y otro ángulo de trabajo.'],
    'Curl con barra':['Curl con barra Z: antebrazos en posición más natural.','Menos estrés en muñeca y codo, más foco en el bíceps.'],
    'Superserie: curl en polea + extensión de tríceps en polea':['Curl y extensión con mancuernas en superserie.','Carga libre con más rango y trabajo independiente de cada brazo.']
  };
  const REPS_OFF = [2,1,0,0,-1,0];
  const BLOQUES = [
    { name:'Hipertrofia base', off:0, swap:false, txt:'Rangos de repeticiones base con los ejercicios principales.' },
    { name:'Tensión', off:-2, swap:true, txt:'Dos repeticiones menos y más carga. Los accesorios cambian por su alternativa durante todo el bloque.' },
    { name:'Metabólico', off:3, swap:false, txt:'Tres repeticiones más con descansos controlados: más estrés metabólico y bombeo.' }
  ];
  const blockNum = () => Math.max(1, parseInt(S.over['bloque'], 10) || 1);
  const blockDef = () => BLOQUES[(blockNum() - 1) % BLOQUES.length];
  const memReady = {};   // sin autorización, lo que marques al llegar solo dura esta visita
  const readyOf = (w, dn) => (RECUP ? S.over : memReady)['ready|'+w+'|'+dn] || '';
  const shiftReps = (r, off) => off ? r.replace(/\d+/g, m => String(Math.max(3, parseInt(m,10)+off))) : r;
  function rirFor(w, base, heavy){
    if (isDeload(w)) return '3–4';
    const [lo, hi] = rirRange(base), add = [2, 1, 0, 0, heavy ? 0 : -1][w-1] || 0;
    const a = Math.max(heavy ? 1 : 0, lo + add), b = Math.max(a, hi + add);
    return a === b ? String(a) : a + '–' + b;
  }
  function exFor(w, d){
    const B = blockDef(), off = (REPS_OFF[w-1] || 0) + B.off, deload = isDeload(w), out = [], seenG = {}, tired = readyOf(w, d.n) === 'mal' && !deload;
    d.ex.forEach((x, i) => {
      let [name, mus, series, reps, rir, tempo, rest, tec, alt] = x, tag = x[9] ? 'Mejora' : '', note = '';
      const ov = S.over[d.n+'|'+i]; if (ov) { if (ov.n) series = ov.n; if (ov.reps) reps = ov.reps; }
      if (B.swap && i >= 2 && alt && alt !== '—') { [name, alt] = [alt, name]; tag = tag || 'Bloque '+blockNum(); }
      const variant = w === 4 && i >= 2 && alt && alt !== '—';
      let vr = null;
      if (variant) { const w2 = VAR_WHY[name] || ['Cambia el ángulo y el equipo para estimular fibras distintas.','Un estímulo nuevo evita que el cuerpo se adapte y la progresión se estanque.']; tag = 'Variante'; vr = { from: name, to: alt, why: w2[1] }; tec = w2[0]; [name, alt] = [alt, name]; }
      if (ov && ov.swap && alt && alt !== '—') { [name, alt] = [alt, name]; if (vr) vr = null; tag = tag || 'Alternativa'; }
      if (ov && ov.nombre) { alt = name; name = ov.nombre; vr = null; tag = tag || 'Sustituido'; mus = MOTOR.ejercicio(name).musculo || mus; }
      let n = setsFor(w, series);
      const g0 = (mus.toLowerCase().match(/pecho|deltoides lateral|deltoides posterior|deltoides|dorsal|espalda|cuádriceps|femoral|glúteo|bíceps|tríceps|gastrocnemio|sóleo|abdomen/) || [mus])[0];
      const firstOfMuscle = !seenG[g0]; seenG[g0] = 1;
      if (w === 1 && n > 2 && !(ov && ov.n)) { n -= 1; note = note || 'Semana de adaptación: una serie menos para empezar con margen.'; }
      if ((w === 4 || w === 5) && firstOfMuscle && !deload && !/superserie|biserie/i.test(name)) { n += 1; tag = tag || '+1 serie'; note = note || (w === 4 ? 'Semana de sobrecarga: una serie más en el primer ejercicio de cada músculo.' : 'Semana pico: mantén la serie extra de la semana 4.'); }
      rir = rirFor(w, rir, parseRest(rest) >= 120);
      if (tired) { n = Math.max(2, n - 1); const [a1, b1] = rirRange(rir); rir = (a1+1) === (b1+1) ? String(a1+1) : (a1+1)+'–'+(b1+1); note = 'Hoy llegas cansado: una serie menos y una repetición más en reserva.'; }
      if (w === 3 && i < 2) note = note || 'Si llegaste al tope del rango en todas las series, sube 2,5–5 % de peso.';
      if (w === 5 && i === d.ex.length-1 && !/superserie|biserie/i.test(name)) { tag = tag || 'Drop set'; note = note || 'Última serie a RIR 0 y al terminar baja 25 % el peso y haz otra al fallo técnico.'; }
      out.push({ i, id: MOTOR.ejercicio(name).id, name, mus, n, reps: (ov && ov.reps) ? reps : shiftReps(reps, deload ? B.off : off), rir, tempo, rest, tec, alt, tag, note, vr });
    });
    if (w === 5 && d.p && d.ex.length > 1) {
      const src = d.ex.find((x, i) => i > 0 && x[8] && x[8] !== '—' && !/superserie|biserie|nórdico/i.test(x[0]+' '+x[8])) || d.ex[1];
      const extra = (S.over[d.n+'|'+d.ex.length] || {}).nombre || (src[8] && src[8] !== '—' ? src[8] : src[0]);
      out.push({ i: d.ex.length, id: MOTOR.ejercicio(extra).id, name: extra, mus: src[1], n: 3, reps: shiftReps(src[3], REPS_OFF[w-1] + B.off), rir: w === 5 ? '0–1' : '1–2', tempo: src[5], rest: src[6], tec: 'Ejercicio añadido esta semana para sumar volumen al músculo de este día. Misma técnica que ' + src[0].toLowerCase() + ', carga moderada.', alt: src[0], tag: 'Añadido', note: '' });
    }
    return out;
  }
  const wk = w => (S.prog['w'+w] = S.prog['w'+w] || {});
  const key = (d,i,j) => d+'|'+i+'|'+j;
  // Una serie guardada de otro ejercicio (se cambió el hueco) ni se muestra ni se cuenta: sigue en el historial
  const mia = (v, x) => !v || !v.ej || v.ej === x.id;
  const dato = (w, d, x, j) => { const v = wk(w)[key(d, x.i, j)]; return v && mia(v, x) ? v : {}; };
  function huecos(w){
    const porHueco = {}, out = [];
    Object.keys(S.prog['w'+w] || {}).forEach(k => { const [d,i] = k.split('|').map(Number); if (i >= 90 || !S.prog['w'+w][k]) return; (porHueco[d+'|'+i] = porHueco[d+'|'+i] || []).push(k); });
    PLAN.forEach(d => { let xs = null; Object.keys(porHueco).forEach(h => { const [dn,i] = h.split('|').map(Number); if (dn !== d.n) return; xs = xs || exFor(w, d); const x = xs.find(y => y.i === i); if (!x) return;
      out.push({ w, d: dn, i, b: blockNum(), nombre: x.name, musculo: x.mus, reps: x.reps, rir: x.rir, n: x.n, descarga: isDeload(w), cansado: RECUP && readyOf(w, dn) === 'mal',
        sets: porHueco[h].sort((a, b) => +a.split('|')[2] - +b.split('|')[2]).map(k => S.prog['w'+w][k]) }); }); });
    return out;
  }
  const vivas = () => MOTOR.entradas([1,2,3,4,5,6].reduce((a, w) => a.concat(huecos(w)), []));
  // Historial completo = lo archivado + lo que hay ahora en el registro. Se recalcula tras cada cambio.
  let HC = null;
  const histTodo = () => HC || (HC = Object.assign({}, S.hist, vivas()));
  const porEj = id => Object.values(histTodo()).filter(e => e.ej === id);
  function histPoner(cambios){ if (Object.keys(cambios).length) { HC = null; persistHist(cambios); } }
  function histRevisar(claves){
    if (!claves.length) return;
    HC = null; const v = vivas(), cambios = {};
    claves.forEach(c => { if (v[c]) { if (JSON.stringify(S.hist[c]) !== JSON.stringify(v[c])) { S.hist[c] = v[c]; cambios[c] = v[c]; } } else if (S.hist[c]) { delete S.hist[c]; cambios[c] = null; } });
    histPoner(cambios);
  }
  // Antes de vaciar o reemplazar el registro: todo lo anotado pasa al historial
  const sello = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
  function histArchivar(){
    HC = null; const v = vivas(), cambios = {};
    Object.keys(v).forEach(k => { const a = MOTOR.archivar({ [k]: v[k] }, sello(JSON.stringify(v[k]))); for (const q in a) if (!S.hist[q]) { S.hist[q] = a[q]; cambios[q] = a[q]; } });
    histPoner(cambios);
  }
  /** Único punto por el que se anota una serie: guarda ejercicio y fecha y actualiza su entrada del historial. */
  function registrar(w, d, x, j, cambio){
    const k = key(d, x.i, j), previo = wk(w)[k], propio = previo && mia(previo, x) ? previo : null;
    const v = Object.assign({}, propio || {}, cambio, { ej: x.id });
    if (v.rir === '') delete v.rir;
    if (cambio.ok) v.f = hoyISO();
    wk(w)[k] = v; HC = null; persist(w);
    const claves = [];
    if (propio && propio.ok && propio.f) claves.push(x.id+'|'+propio.f+'|'+d);
    if (v.ok && v.f) claves.push(v.ej+'|'+v.f+'|'+d);
    histRevisar(claves);
  }
  // Antes de cambiar el ejercicio de un hueco: las series sin identificar (anteriores a la 2A) quedan a nombre del actual
  // Único camino para ajustar un ejercicio (controles «Ajustar», equipo y propuestas confirmadas del coach)
  function ajustarEj(d, i, patch){
    const k = d.n+'|'+i; if ('swap' in patch || 'nombre' in patch) marcarEj(d, i);
    const o = Object.assign({}, S.over[k] || {}, patch); ['n','reps','swap','tech','nombre'].forEach(c => { if (!o[c]) delete o[c]; });
    if (Object.keys(o).length) S.over[k] = o; else delete S.over[k];
    persistPlan(); renderAll();
  }
  function marcarEj(d, i){
    for (let w = 1; w <= 6; w++) {
      const x = exFor(w, d).find(y => y.i === i), sem = S.prog['w'+w]; if (!x || !sem) continue;
      let cambio = false;
      Object.keys(sem).forEach(k => { const [dn, q] = k.split('|').map(Number); if (dn === d.n && q === i && sem[k] && !sem[k].ej) { sem[k] = Object.assign({}, sem[k], { ej: x.id }); cambio = true; } });
      if (cambio) { HC = null; persist(w); }
    }
  }
  const conservar = over => Object.keys(over).filter(k => k === 'motor' || k === 'meta' || k === 'aviso' || /^(rec|dolor|metaf)\|/.test(k)).reduce((o, k) => { o[k] = over[k]; return o; }, {});

  function setPlan(c){ CUSTOM = c && c.dias && c.dias.length ? c : null; PLAN = CUSTOM ? SEGURIDAD.todo(CUSTOM.dias) : BASE_PLAN; if (S.day > PLAN.length) S.day = 1; }
  // ---------- guardado en el servidor (solo app PHP; build.py lo inserta en app.js) ----------
  // Se envían SOLO los cambios. Lo pendiente se guarda en el dispositivo y se reintenta hasta que llega.
  const UID = window.FORJA_UID || 'x', PKEY = 'rir-pend-' + UID;
  const copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const vacio = () => ({ gen: null, reset: null, w: {}, over: {}, body: {}, hist: {}, nom: {}, bloque: null, lleno: {}, base: {}, llenoBody: {}, maxBody: 0 });
  // Claves de «over» que el servidor combina entre dispositivos (la misma lista que src/progreso.php)
  const fusionable = k => /^(nota\|.*|\d{1,2}\|\d{1,2}|motor|meta|aviso|metaf\|[a-z0-9-]+|dec\|[a-z0-9-]+)$/.test(k);
  const bodyEnviables = () => Object.keys(pend.body).filter(d => !pend.llenoBody[d]);
  let pend = vacio(); let synced = { prog: {}, over: {}, body: {}, custom: null };
  let avisoVivo = false;   // hay un aviso de descarte en pantalla: un envío de historial no lo tapa
  let loaded = false, loading = false, gen = null, timer = null, busy = false, again = false, fallos = 0, salido = false;
  try { const v = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (v && typeof v === 'object') pend = Object.assign(vacio(), v); } catch(e){}

  function setSave(txt, ok){
    const n = $('#saveState'); n.classList.toggle('ok', !!ok); n.querySelector('span').textContent = txt;
    let b = $('#reintentar');
    if (!b) {
      b = el('button','btn','Reintentar ahora'); b.id = 'reintentar'; b.type = 'button'; b.style.minHeight = '36px';
      b.addEventListener('click', () => { fallos = 0; setSave('Guardando…', false); flush(); }); n.append(b);
    }
    b.style.display = !!ok || txt === 'Guardando…' || !porEnviar() ? 'none' : '';   // .btn anula [hidden]
  }
  // Pendiente = lo que aún no está en la cuenta (se conserva). Por enviar = lo que se puede mandar ahora.
  function hayPendiente(){ return hayOtros() || Object.keys(pend.hist).length > 0; }
  const enviables = () => Object.keys(pend.hist).filter(k => !pend.lleno[k]);
  function porEnviar(){ return !!pend.reset || Object.keys(pend.w).some(w => Object.keys(pend.w[w]).length) || Object.keys(pend.over).length > 0 || bodyEnviables().length > 0 || 'custom' in pend || enviables().length > 0; }
  const sinSitio = () => Object.keys(pend.hist).filter(k => pend.lleno[k]);
  // Todo lo que depende de la generación del registro. El historial no: son sesiones hechas y valen siempre.
  function hayOtros(){ return !!pend.reset || Object.keys(pend.w).some(w => Object.keys(pend.w[w]).length) || Object.keys(pend.over).length > 0 || Object.keys(pend.body).length > 0 || 'custom' in pend; }
  function savePend(){ if (salido) return; try { if (hayPendiente()) localStorage.setItem(PKEY, JSON.stringify(pend)); else localStorage.removeItem(PKEY); } catch(e){} }
  function programar(ms){ clearTimeout(timer); timer = setTimeout(flush, ms); }
  function marcar(){ avisoVivo = false; if (pend.gen === null) pend.gen = gen; savePend(); setSave('Guardando…', false); programar(600); }
  function planActual(){ return { custom: CUSTOM, over: S.over, body: S.body }; }

  // Nombre del ejercicio de un hueco: se anota junto al cambio para poder recuperarlo sin mezclar ejercicios
  function nombreDe(w, k){
    const [d, i] = k.split('|').map(Number);
    if (i === 90) return 'Extra de la sesión';
    const dia = PLAN.find(x => x.n === d), x = dia && exFor(w, dia).find(y => y.i === i);
    return x ? x.name : '';
  }
  // De qué valor partió cada cambio: con eso el servidor distingue «combinar» de «chocan»
  function anotarBase(id, v){ if (!(id in pend.base)) pend.base[id] = v === undefined ? null : copy(v); }
  function persist(w){
    const actual = wk(w), base = synced.prog['w'+w] || {};
    if (pend.bloque === null) pend.bloque = blockNum();
    for (const k in actual) if (!igual(actual[k], base[k])) pend.nom[w+'|'+k] = nombreDe(w, k);
    if (pend.reset) pend.reset.semanas['w'+w] = copy(actual);
    else for (const k in actual) { const id = 's|'+w+'|'+k; if (!igual(actual[k], base[k])) { anotarBase(id, base[k]); (pend.w[w] = pend.w[w] || {})[k] = copy(actual[k]); } else { delete pend.base[id]; if (pend.w[w]) delete pend.w[w][k]; } }
    marcar();
  }
  // El plan sin las mediciones: viajan aparte, como cambios sueltos, y un reinicio no las toca
  function sinBody(){ const p = planActual(); delete p.body; return p; }
  function cambiosBody(){
    const hoy = porFecha(S.body);
    for (const d in hoy) if (!igual(hoy[d], synced.body[d])) pend.body[d] = copy(hoy[d]); else delete pend.body[d];
    for (const d in synced.body) if (!(d in hoy)) pend.body[d] = null;
    for (const d in pend.body) if (!(d in hoy) && !(d in synced.body)) delete pend.body[d];
    for (const d in pend.llenoBody) if (!(d in pend.body)) delete pend.llenoBody[d];
    for (const d in pend.body) anotarBase('b|'+d, synced.body[d]);
  }
  function persistPlan(){
    if (pend.reset) pend.reset.plan = copy(sinBody());
    else {
      for (const k in S.over) if (!igual(S.over[k], synced.over[k])) pend.over[k] = copy(S.over[k]); else delete pend.over[k];
      for (const k in synced.over) if (!(k in S.over)) pend.over[k] = null;
      for (const k in pend.over) if (fusionable(k)) anotarBase('o|'+k, synced.over[k]);
      if (!igual(CUSTOM, synced.custom)) pend.custom = copy(CUSTOM); else delete pend.custom;
    }
    cambiosBody();
    marcar();
  }
  // Historial por ejercicio: cambios sueltos (null = quitar). Sobrevive a reinicios de cualquier dispositivo.
  function persistHist(cambios){ for (const k in cambios) { pend.hist[k] = copy(cambios[k]); delete pend.lleno[k]; } marcar(); }
  function aplicarHist(){ for (const k in pend.hist) { if (pend.hist[k] === null) delete S.hist[k]; else S.hist[k] = copy(pend.hist[k]); } HC = null; }
  // Reemplazo completo (nuevo bloque, otra rutina, importar): el servidor guarda antes una copia de lo anterior.
  function persistAllClear(){
    if (!loaded) { setSave('Sin conexión: este cambio no se ha guardado. Recarga cuando tengas internet y repítelo.', false); return; }
    const rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    pend = Object.assign(vacio(), { hist: pend.hist, lleno: pend.lleno }); pend.gen = gen; pend.reset = { rid, salud: SALUD, recup: RECUP, semanas: copy(S.prog), plan: copy(sinBody()) };
    cambiosBody();   // importar un archivo puede cambiarlas: se envían después del reinicio
    pend.bloque = blockNum();
    for (const sem in S.prog) for (const k in S.prog[sem]) { const w = +sem.slice(1); pend.nom[w+'|'+k] = nombreDe(w, k); }
    savePend(); setSave('Guardando…', false); programar(0);
  }
  function persistAll(){ persistAllClear(); }
  function persistState(){ try { localStorage.setItem('forja-pos', JSON.stringify({week:S.week, day:S.day})); } catch(e){} }

  async function post(body, extra){
    return fetch('api/progreso.php', Object.assign({ method:'POST', headers:{'Content-Type':'application/json','X-CSRF':window.FORJA_CSRF}, body: JSON.stringify(body) }, extra || {}));
  }
  function descartar(motivo){
    const e = entradaDe(pend, motivo);
    if (e) guardarRec([e].concat(leerRec()).slice(0, 10));
    pend = Object.assign(vacio(), { hist: pend.hist, lleno: pend.lleno }); savePend(); setSave(motivo, false); avisoVivo = true; pintarRec();
    if (porEnviar()) programar(600);
  }

  // ---------- recuperar lo que no llegó a la cuenta ----------
  const DKEY = 'rir-descartado-' + UID;
  const conDatos = v => !!v && !!(v.kg || v.r || v.ok);
  function entradaDe(p, motivo){
    const series = {}, r = p.reset || {}, rp = r.plan || {};
    for (const sem in (r.semanas || {})) for (const k in r.semanas[sem]) series[+sem.slice(1)+'|'+k] = { w: +sem.slice(1), k, v: r.semanas[sem][k] };
    for (const w in (p.w || {})) for (const k in p.w[w]) series[w+'|'+k] = { w: +w, k, v: p.w[w][k] };
    const over = Object.assign({}, rp.over, p.over), body = Object.assign(porFecha(rp.body), p.body);
    const e = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: motivo === null ? '' : new Date().toISOString(), motivo: motivo || '', bloque: p.bloque || null,
      series: Object.keys(series).filter(x => conDatos(series[x].v)).map(x => Object.assign(series[x], { nombre: (p.nom || {})[x] || '' })),
      notas: Object.keys(over).filter(k => k.startsWith('nota|') && over[k] && over[k].t).map(k => ({ k, v: over[k] })),
      medidas: Object.values(body).filter(Boolean)
    };
    return e.series.length || e.notas.length || e.medidas.length ? e : null;
  }
  function leerRec(){
    try {
      const v = JSON.parse(localStorage.getItem(DKEY) || 'null');
      if (!v) return [];
      if (Array.isArray(v)) return v;
      const antiguo = entradaDe(v, null); return antiguo ? [antiguo] : [];   // formato anterior: un solo objeto
    } catch(e){ return []; }
  }
  function guardarRec(l){ try { if (l.length) localStorage.setItem(DKEY, JSON.stringify(l)); else localStorage.removeItem(DKEY); } catch(e){} }
  const otroBloque = e => e.bloque !== null && e.bloque !== blockNum();
  const sePuedeAnadir = e => loaded && !otroBloque(e) && (e.series.some(x => x.nombre) || e.notas.length || (SALUD && e.medidas.length));

  function anadirRec(id){
    const l = leerRec(), e = l.find(x => x.id === id); if (!e || !sePuedeAnadir(e)) return;
    const semanas = new Set(); let hechas = 0, plan = false;
    e.series = e.series.filter(x => {
      if (!x.nombre || x.nombre !== nombreDe(x.w, x.k) || conDatos(wk(x.w)[x.k])) return true;   // nunca se pisa ni se cambia de ejercicio
      wk(x.w)[x.k] = copy(x.v); semanas.add(x.w); hechas++; return false;
    });
    e.notas = e.notas.filter(x => { if (S.over[x.k] && S.over[x.k].t) return true; S.over[x.k] = copy(x.v); plan = true; hechas++; return false; });
    if (SALUD) {
      const hoy = porFecha(S.body);
      e.medidas = e.medidas.filter(m => { if (hoy[m.d]) return true; hoy[m.d] = m; plan = true; hechas++; return false; });
      S.body = Object.keys(hoy).sort().map(d => hoy[d]);
    }
    const quedan = e.series.length + e.notas.length + e.medidas.length;
    guardarRec(quedan ? l : l.filter(x => x.id !== id));
    semanas.forEach(persist); if (plan) persistPlan();
    renderAll(); pintarRec({ id, texto: 'Añadidos: ' + hechas + '. Lo que queda no se pudo añadir porque ese hueco ya tiene datos o ahora es otro ejercicio.' });
  }

  function lineas(e){
    const out = e.series.slice().sort((a, b) => a.w - b.w || a.k.localeCompare(b.k)).map(x => {
      const [d, , j] = x.k.split('|');
      return 'Semana ' + x.w + ' · Día ' + d + ' · ' + (x.nombre || 'ejercicio sin nombre') + ' · S' + (+j + 1) + ': ' + (x.v.kg || '—') + ' kg × ' + (x.v.r || '—') + (x.v.ok ? ' ✓' : '');
    });
    e.notas.forEach(x => out.push('Nota de la semana ' + x.k.split('|')[1] + ', día ' + x.k.split('|')[2] + ': ' + x.v.t));
    e.medidas.forEach(m => out.push('Medición del ' + m.d));
    return out;
  }
  function pintarRec(aviso){
    let box = $('#recuperar');
    if (!box) { box = el('section','wrap'); box.id = 'recuperar'; box.setAttribute('aria-label','Cambios sin sincronizar'); const antes = $('#hoy'); if (!antes) return; antes.before(box); }
    const l = leerRec(); box.hidden = !l.length; box.replaceChildren();
    l.forEach(e => {
      const c = el('div','panel'); c.style.cssText = 'padding:20px;margin-top:16px;display:flex;flex-direction:column;gap:12px';
      c.append(el('b',null,'Cambios que no llegaron a tu cuenta'), el('p','tnote', (e.fecha ? new Date(e.fecha).toLocaleString('es') + '. ' : '') + 'Se anotaron en este dispositivo y siguen guardados aquí.'));
      const ul = el('ul','tnote'), t = lineas(e); ul.style.cssText = 'margin:0;padding-left:18px;max-height:180px;overflow:auto';
      t.forEach(x => ul.append(el('li',null,x))); c.append(ul);
      if (otroBloque(e)) c.append(el('p','tnote','Son del bloque ' + e.bloque + ' y ahora estás en el ' + blockNum() + ': no se mezclan. Descárgalos si quieres conservarlos.'));
      if (aviso && aviso.id === e.id) { const p = el('p','tnote', aviso.texto); p.setAttribute('role','status'); c.append(p); }
      const fila = el('div'); fila.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
      const boton = (txt, cls, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', () => fn(b)); fila.append(b); };
      if (sePuedeAnadir(e)) boton('Añadir a mi registro', 'btn gold', () => anadirRec(e.id));
      boton('Descargar', 'btn', () => {
        const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(e, null, 2)], { type: 'application/json' }));
        a.download = 'rir-sin-sincronizar-' + (e.fecha || '').slice(0, 10) + '.json'; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      });
      boton('Descartar', 'btn', b => {
        if (b.dataset.seguro) { guardarRec(leerRec().filter(x => x.id !== e.id)); pintarRec(); return; }
        b.dataset.seguro = '1'; b.textContent = 'Toca otra vez para borrar';
        setTimeout(() => { delete b.dataset.seguro; b.textContent = 'Descartar'; }, 4000);
      });
      c.append(fila); box.append(c);
    });
  }
  // ---------- dos dispositivos ----------
  // Lo que la cuenta tiene tras combinar se refleja aquí (salvo lo que aún no se ha enviado)
  // La misma limpieza que hace el servidor: distingue «lo recortó» de «otro dispositivo lo cambió»
  function comoServidor(v){ const n = (x, re, largo) => { const t = String(x == null ? '' : x); return /^\s*-/.test(t) ? '' : t.replace(re, '').slice(0, largo); };
    return Object.assign({}, v, { kg: n(v.kg, /[^0-9.,]/g, 7), r: n(v.r, /[^0-9]/g, 3), rir: /^(10|\d)$/.test(v.rir || '') ? v.rir : undefined, ok: !!v.ok }); }
  const mismaSerie = (a, b) => ['kg','r','rir','ok','f','ej'].every(c => (a[c] || '') === (b[c] || ''));
  function adoptar(w, actual, enviado){
    const propias = {};
    const viejas = new Set(), nuevas = new Set(), clave = (k, v) => v && v.ok && v.f && v.ej ? v.ej+'|'+v.f+'|'+k.split('|')[0] : null;
    let cambio = false;
    for (const k in actual) {
      if (pend.w[w] && k in pend.w[w]) continue;
      // Solo lo limpió el servidor: en pantalla sigue lo que escribió la persona
      if (enviado && k in enviado && mismaSerie(comoServidor(enviado[k]), actual[k])) { propias[k] = enviado[k]; const c = clave(k, enviado[k]); if (c) nuevas.add(c); continue; }
      const aqui = wk(w)[k], c = clave(k, actual[k]); if (c) nuevas.add(c);
      if (enviado && k in enviado) { const q = clave(k, enviado[k]); if (q) viejas.add(q); }
      if (igual(aqui, actual[k])) continue;
      const q = clave(k, aqui); if (q) viejas.add(q);
      wk(w)[k] = copy(actual[k]); cambio = true;
    }
    synced.prog['w'+w] = Object.assign(copy(actual), copy(propias));
    repasarHist(viejas, nuevas);
    if (cambio) renderAll();
  }
  // El historial de una sesión se rehace con las series de ambos dispositivos
  function repasarHist(viejas, nuevas){
    HC = null; const v = vivas(), cambios = {};
    new Set([...viejas, ...nuevas]).forEach(c => {
      if (v[c]) { if (!igual(S.hist[c], v[c])) { S.hist[c] = v[c]; cambios[c] = v[c]; } }
      else if (viejas.has(c) && !nuevas.has(c) && S.hist[c]) { delete S.hist[c]; cambios[c] = null; }
    });
    histPoner(cambios);
  }
  function adoptarPlan(res, sent){
    let cambio = false;
    for (const k in (res.conflictos_plan || {})) anotarChoque({ tipo: k.startsWith('nota|') ? 'n' : 'a', k, cuenta: res.conflictos_plan[k], mio: sent.over[k], nombre: huecoDe(k), bloque: blockNum() });
    for (const d in (res.conflictos_body || {})) anotarChoque({ tipo: 'm', d, cuenta: res.conflictos_body[d], mio: sent.body[d], bloque: blockNum() });
    for (const k in (res.notas_actuales || {})) {
      if (k in pend.over) continue;
      const v = res.notas_actuales[k];
      if (v) { if (!igual(S.over[k], v)) cambio = true; S.over[k] = copy(v); synced.over[k] = copy(v); } else { if (k in S.over) cambio = true; delete S.over[k]; delete synced.over[k]; }
    }
    const b = porFecha(S.body);
    for (const d in (res.body_actual || {})) { if (d in pend.body) continue; if (!igual(b[d], res.body_actual[d])) cambio = true; b[d] = res.body_actual[d]; synced.body[d] = copy(res.body_actual[d]); }
    S.body = Object.keys(b).sort().map(d => b[d]);
    if (cambio) renderAll();
  }
  // Ejercicio de la rutina al que pertenece un ajuste «día|hueco»
  function huecoDe(k){ const m = /^(\d+)\|(\d+)$/.exec(k); if (!m) return ''; const d = PLAN.find(x => x.n === +m[1]); return d && d.ex[+m[2]] ? d.ex[+m[2]][0] : ''; }
  const CAMPOS = { n: 'series', reps: 'repeticiones', swap: 'cambiado por la alternativa', tech: 'técnica', nombre: 'ejercicio', nivel: 'nivel', dias: 'días', equipo: 'equipo', a: 'decisión', kg: 'kg' };
  function textoAjuste(v){ return Object.keys(CAMPOS).filter(c => v[c] != null && v[c] !== '').map(c => c === 'swap' ? CAMPOS[c] : CAMPOS[c] + ': ' + (Array.isArray(v[c]) ? v[c].join(', ') : v[c])).join(' · ') || 'sin ajuste'; }
  function tituloChoque(c){
    if (c.tipo === 'm') return 'Medición del ' + c.d;
    if (c.tipo === 'n') return 'Nota de la semana ' + c.k.split('|')[1] + ', día ' + c.k.split('|')[2];
    if (c.tipo === 'a') return c.k === 'motor' ? 'Tu perfil de entrenamiento' : c.k === 'meta' ? 'Tu meta semanal' : c.k === 'aviso' ? 'Tus recordatorios' : c.k.startsWith('metaf|') ? 'Una meta de peso' : c.k.startsWith('dec|') ? 'Tu decisión sobre una sugerencia' : 'Ajuste de rutina: Día ' + c.k.split('|')[0] + ' · ' + (c.nombre || 'ejercicio');
    const [d, , j] = c.k.split('|'); return 'Semana ' + c.w + ' · Día ' + d + ' · ' + (c.nombre || 'ejercicio') + ' · S' + (+j + 1);
  }
  // Choques sin resolver: quedan en el dispositivo hasta que se elija
  const CKEY = 'rir-conflictos-' + UID;
  function leerChoques(){ try { const v = JSON.parse(localStorage.getItem(CKEY) || '[]'); return Array.isArray(v) ? v : []; } catch(e){ return []; } }
  function guardarChoques(l){ if (salido) return; try { if (l.length) localStorage.setItem(CKEY, JSON.stringify(l)); else localStorage.removeItem(CKEY); } catch(e){} }
  function serieEnChoque(w, k){ return leerChoques().some(c => c.tipo === 's' && c.w === w && c.k === k && c.bloque === blockNum()); }
  const idChoque = c => c.tipo + '|' + (c.w || '') + '|' + (c.k || c.d) + '|' + c.bloque;
  function anotarChoque(c){ const l = leerChoques().filter(x => idChoque(x) !== idChoque(c)); l.push(c); guardarChoques(l.slice(-50)); pintarChoques(); if (c.tipo === 's') renderSession(); }
  function textoChoque(c, v){
    if (!v) return c.tipo === 'a' ? 'sin ajuste' : 'sin nada';
    if (c.tipo === 'a') return textoAjuste(v);
    if (c.tipo === 's') return (v.kg || '—') + ' kg × ' + (v.r || '—') + (v.rir ? ' · RIR ' + v.rir : '') + (v.ok ? ' ✓' : '');
    if (c.tipo === 'n') return '«' + (v.t || '') + '»';
    return [['kg','kg'],['c','cintura'],['p','pecho'],['b','brazo'],['m','muslo']].filter(x => v[x[0]] != null).map(x => x[1] + ' ' + v[x[0]]).join(' · ');
  }
  // La versión local solo se puede aplicar si el hueco sigue siendo el mismo ejercicio del mismo bloque
  const aplicable = c => loaded && c.bloque === blockNum() && (c.tipo !== 's' || (c.nombre && c.nombre === nombreDe(c.w, c.k))) && (c.tipo !== 'm' || SALUD) && (c.tipo !== 'a' || !c.nombre || c.nombre === huecoDe(c.k));
  function resolver(id, mia){
    const l = leerChoques(), c = l.find(x => idChoque(x) === id); if (!c) return;
    guardarChoques(l.filter(x => idChoque(x) !== id));
    if (mia && aplicable(c)) {
      if (c.tipo === 's') {
        const d = c.k.split('|')[0], de = v => v && v.ok && v.f && v.ej ? v.ej+'|'+v.f+'|'+d : null, antes = de(wk(c.w)[c.k]);
        wk(c.w)[c.k] = copy(c.mio); persist(c.w); repasarHist(new Set(antes ? [antes] : []), new Set(de(c.mio) ? [de(c.mio)] : []));
      } else if (c.tipo === 'n' || c.tipo === 'a') { if (c.mio) S.over[c.k] = copy(c.mio); else delete S.over[c.k]; persistPlan(); }
      else { const b = porFecha(S.body); if (c.mio) b[c.d] = copy(c.mio); else delete b[c.d]; S.body = Object.keys(b).sort().map(d => b[d]); persistPlan(); }
    }
    pintarChoques(); renderAll(); if (!porEnviar()) estadoFinal();
  }
  function pintarChoques(){
    let box = $('#conflictos');
    if (!box) { box = el('section','wrap'); box.id = 'conflictos'; box.setAttribute('aria-label','Versiones distintas en dos dispositivos'); const antes = $('#hoy'); if (!antes) return; antes.before(box); }
    const l = leerChoques(); box.hidden = !l.length; box.replaceChildren();
    l.forEach(c => {
      const card = el('div','panel'); card.style.cssText = 'padding:20px;margin-top:16px;display:flex;flex-direction:column;gap:10px';
      card.append(el('b',null,'Dos versiones distintas'), el('p','tnote', tituloChoque(c) + '. Otro dispositivo guardó algo diferente; elige cuál se queda.'),
        el('p','tnote','En tu cuenta: ' + textoChoque(c, c.cuenta)), el('p','tnote','En este dispositivo: ' + textoChoque(c, c.mio)));
      const fila = el('div'); fila.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
      const boton = (txt, cls, mia) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', () => resolver(idChoque(c), mia)); fila.append(b); };
      boton('Dejar la de la cuenta', 'btn gold', false);
      if (aplicable(c)) boton('Usar la de este dispositivo', 'btn', true);
      card.append(fila); box.append(card);
    });
  }

  // Tope de la cuenta: se avisa antes de llegar, y lo que no cabe se queda aquí y se puede descargar
  let cupo = null;   // {total, max}
  function pintarCupo(){
    let box = $('#histLleno');
    if (!box) { box = el('section','wrap'); box.id = 'histLleno'; box.setAttribute('aria-label','Espacio del historial'); box.setAttribute('role','status'); const antes = $('#hoy'); if (!antes) return; antes.before(box); }
    const fuera = sinSitio(), cerca = cupo && cupo.total >= cupo.max * 0.9;
    box.hidden = !fuera.length && !cerca; box.replaceChildren(); if (box.hidden) return;
    const c = el('div','panel'); c.style.cssText = 'padding:20px;margin-top:16px;display:flex;flex-direction:column;gap:12px';
    if (fuera.length) {
      c.append(el('b',null,'Tu historial llegó al límite de la cuenta'),
        el('p','tnote', fuera.length + (fuera.length === 1 ? ' sesión está guardada' : ' sesiones están guardadas') + ' solo en este dispositivo. No se ha borrado nada: descárgalas o quita registros antiguos en Progreso.'));
      const b = el('button','btn','Descargar esas sesiones'); b.type = 'button'; b.style.alignSelf = 'flex-start';
      b.addEventListener('click', () => {
        const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ sesiones: fuera.map(k => Object.assign({ clave: k }, pend.hist[k])) }, null, 2)], { type: 'application/json' }));
        a.download = 'rir-sesiones-sin-guardar.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      });
      c.append(b);
    } else c.append(el('b',null,'Tu historial está casi lleno'), el('p','tnote', cupo.total + ' de ' + cupo.max + ' sesiones. Descarga tus datos desde Cuenta y quita registros antiguos si quieres seguir guardando.'));
    box.append(c);
  }
  function pintarMedidasFuera(){
    let box = $('#medLleno');
    if (!box) { box = el('section','wrap'); box.id = 'medLleno'; box.setAttribute('aria-label','Espacio de mediciones'); box.setAttribute('role','status'); const antes = $('#hoy'); if (!antes) return; antes.before(box); }
    const n = Object.keys(pend.llenoBody).length; box.hidden = !n; box.replaceChildren(); if (!n) return;
    const c = el('div','panel'); c.style.cssText = 'padding:20px;margin-top:16px;display:flex;flex-direction:column;gap:8px';
    c.append(el('b',null,'Tus mediciones llegaron al tope de la cuenta'), el('p','tnote', n + (n === 1 ? ' medición no cabe' : ' mediciones no caben') + (pend.maxBody ? ' (tope de ' + pend.maxBody + ')' : '') + '. No se ha borrado nada: sigue en este dispositivo. Borra alguna antigua en Herramientas y se enviará sola.'));
    box.append(c);
  }
  // Tandas pequeñas en número y en peso: el servidor rechaza envíos grandes, no los recorta
  function tanda(claves){
    const sent = {}; let peso = 0;
    for (const k of claves.slice(0, 200)) { peso += JSON.stringify(pend.hist[k]).length + k.length + 8; if (peso > 90000 && Object.keys(sent).length) break; sent[k] = copy(pend.hist[k]); }
    return sent;
  }
  async function enviar(body){
    const r = await post(body);
    if (r.ok) return r.json();
    const err = new Error(r.status); err.status = r.status; throw err;
  }
  async function flush(){
    if (busy) { again = true; return; }
    if (!loaded) { load(); return; }
    if (!porEnviar()) { if (!avisoVivo) estadoFinal(); return; }
    busy = true; clearTimeout(timer);
    try {
      for (let claves = enviables(); claves.length; claves = enviables()) {
        const sent = tanda(claves); let res = null, rechazo = false;
        try { res = await enviar({ hist: sent, recup_marca: marcaRecup }); }
        catch(e) { if (e.status !== 413 && e.status !== 422) throw e; rechazo = true; }   // formato rechazado: se conserva aquí, sin reintentar sin fin
        const fuera = new Set(rechazo ? Object.keys(sent) : res.rechazadas || []);
        for (const k in sent) if (igual(pend.hist[k], sent[k])) { if (fuera.has(k)) pend.lleno[k] = 1; else delete pend.hist[k]; }
        if (res && res.hist_max) cupo = { total: res.hist_total, max: res.hist_max };
        savePend(); pintarCupo();
      }
      if (pend.reset) {
        const sent = copy(pend.reset);
        const res = await enviar({ reset:true, rid: sent.rid, salud: !!sent.salud, recup: !!sent.recup, gen, semanas: sent.semanas, plan: sent.plan });
        gen = res.gen; pend.gen = gen;
        const ahora = pend.reset; pend.reset = null;
        // "ya": el servidor aplicó un envío anterior (se perdió la respuesta), quizá sin lo último:
        // se reenvía todo como cambios, que solo añaden o actualizan
        synced = res.ya ? { prog: {}, over: {}, body: sent.plan.body ? {} : synced.body, custom: sent.plan.custom }
          : copy({ prog: sent.semanas, over: sent.plan.over || {}, body: sent.plan.body ? porFecha(sent.plan.body) : synced.body, custom: sent.plan.custom });
        if (res.ya || !igual(ahora, sent)) restoAPatches(ahora);
        savePend();
      }
      for (const w of Object.keys(pend.w)) {
        const sent = copy(pend.w[w]); if (!Object.keys(sent).length) { delete pend.w[w]; continue; }
        const base = {}; for (const k in sent) { const id = 's|'+w+'|'+k; if (id in pend.base) base[k] = pend.base[id]; }
        const res = await enviar({ semana: +w, gen, sets: sent, base });
        const choques = res.conflictos || {};
        for (const k in sent) {
          const id = 's|'+w+'|'+k, ahora = (pend.w[w] || {})[k];
          if (choques[k]) { anotarChoque({ tipo: 's', w: +w, k, cuenta: choques[k], mio: ahora || sent[k], nombre: nombreDe(+w, k), bloque: blockNum() }); delete pend.w[w][k]; delete pend.base[id]; }
          else if (igual(ahora, sent[k])) { delete pend.w[w][k]; delete pend.base[id]; }
          else pend.base[id] = sent[k];   // cambió mientras se enviaba: ahora parte de lo enviado
        }
        if (pend.w[w] && !Object.keys(pend.w[w]).length) delete pend.w[w];
        adoptar(+w, res.semana_actual || Object.assign({}, synced.prog['w'+w], sent), sent);
        savePend();
      }
      if (Object.keys(pend.over).length || bodyEnviables().length || 'custom' in pend) {
        const sent = copy({ over: pend.over, body: {} }); if ('custom' in pend) sent.custom = copy(pend.custom);
        for (const d of bodyEnviables().slice(0, 500)) sent.body[d] = copy(pend.body[d]);   // en tandas, sin recortar
        const plan = { over_set: {}, over_del: [], body_set: [], body_del: [] };
        for (const k in sent.over) if (sent.over[k] === null) plan.over_del.push(k); else plan.over_set[k] = sent.over[k];
        for (const d in sent.body) if (sent.body[d] === null) plan.body_del.push(d); else plan.body_set.push(sent.body[d]);
        if ('custom' in sent) plan.custom = sent.custom;
        plan.base_over = {}; plan.base_body = {};
        for (const k in sent.over) if (('o|'+k) in pend.base) plan.base_over[k] = pend.base['o|'+k];
        for (const d in sent.body) if (('b|'+d) in pend.base) plan.base_body[d] = pend.base['b|'+d];
        const res0 = await enviar({ semana: 0, gen, plan });
        if (res0.sin_consentimiento) { SALUD = false; S.body = []; synced.body = {}; pend.body = {}; renderAll(); }
        if (res0.sin_permiso_recup) { RECUP = false; [S.over, synced.over, pend.over].forEach(quitarRecup); renderAll(); }
        for (const k in sent.over) { if (sent.over[k] === null) delete synced.over[k]; else synced.over[k] = sent.over[k]; if (igual(pend.over[k], sent.over[k])) { delete pend.over[k]; delete pend.base['o|'+k]; } else if (('o|'+k) in pend.base) pend.base['o|'+k] = sent.over[k]; }
        const fuera = new Set(res0.mediciones_rechazadas || []);
        if (res0.mediciones_max) pend.maxBody = res0.mediciones_max;
        for (const d of fuera) if (d in sent.body) { pend.llenoBody[d] = 1; delete sent.body[d]; }   // se conserva aquí
        if (plan.body_del.length) pend.llenoBody = {};   // hay sitio de nuevo: se reintenta
        for (const d in sent.body) { if (sent.body[d] === null) delete synced.body[d]; else synced.body[d] = sent.body[d]; if (igual(pend.body[d], sent.body[d])) { delete pend.body[d]; delete pend.base['b|'+d]; } else if (('b|'+d) in pend.base) pend.base['b|'+d] = sent.body[d]; }
        adoptarPlan(res0, sent);
        if ('custom' in sent) { synced.custom = sent.custom; if (igual(pend.custom, sent.custom)) delete pend.custom; }
        savePend();
      }
      fallos = 0;
      if (!porEnviar()) { if (!avisoVivo) estadoFinal(); } else again = true;
    } catch(e) {
      if (e.status === 409) { descartar('Tu registro se reinició en otro dispositivo. Cargando la versión actual…'); loaded = false; busy = false; await load(); return; }
      else if (e.status === 401) setSave('Tu sesión venció. Vuelve a entrar: lo anotado queda en este dispositivo y se enviará.', false);
      else if (e.status === 400) setSave('Recarga la página para seguir guardando. Lo anotado queda en este dispositivo.', false);
      else if (e.status === 413 || e.status === 422) descartar('El servidor rechazó un cambio por formato no válido.');
      else { fallos++; setSave('Sin conexión: guardado en este dispositivo, se enviará solo.', false); programar(Math.min(60000, 2000 * 2 ** Math.min(fallos, 5))); }
    } finally { busy = false; if (again) { again = false; programar(300); } }
  }
  function estadoFinal(){ const n = sinSitio().length + Object.keys(pend.llenoBody).length, c = leerChoques().length; setSave(n ? 'Límite de la cuenta: ' + n + ' sin guardar en tu cuenta (siguen en este dispositivo).' : 'Guardado en tu cuenta' + (c ? ' · ' + c + ' por revisar' : ''), !n); pintarCupo(); pintarMedidasFuera(); }
  // Un reinicio ya aplicado en el servidor: lo que cambió después se envía como cambios normales
  function restoAPatches(r){
    for (const sem in r.semanas) { const n = +sem.slice(1), base = synced.prog[sem] || {}; for (const k in r.semanas[sem]) if (!igual(r.semanas[sem][k], base[k])) (pend.w[n] = pend.w[n] || {})[k] = copy(r.semanas[sem][k]); }
    const p = r.plan || {}, over = p.over || {}, body = porFecha(p.body);
    for (const k in over) if (!igual(over[k], synced.over[k])) pend.over[k] = copy(over[k]);
    for (const k in synced.over) if (!(k in over)) pend.over[k] = null;
    if (p.body) {   // solo un reinicio pendiente de una versión anterior las lleva dentro
      for (const d in body) if (!igual(body[d], synced.body[d])) pend.body[d] = copy(body[d]);
      for (const d in synced.body) if (!(d in body)) pend.body[d] = null;
    }
    if (!igual(p.custom, synced.custom)) pend.custom = copy(p.custom);
  }
  function porFecha(body){ const o = {}; (body || []).forEach(m => { o[m.d] = m; }); return o; }
  // Aplica encima de lo que llegó del servidor lo que aún no se ha enviado
  function aplicarPendiente(){
    if (pend.reset) { S.prog = copy(pend.reset.semanas) || {}; const p = pend.reset.plan || {}; S.over = copy(p.over) || {}; if (p.body) S.body = copy(p.body); setPlan(copy(p.custom)); }
    else {
      for (const w in pend.w) Object.assign(wk(+w), copy(pend.w[w]));
      for (const k in pend.over) { if (pend.over[k] === null) delete S.over[k]; else S.over[k] = copy(pend.over[k]); }
    }
    const b = porFecha(S.body); for (const d in pend.body) { if (pend.body[d] === null) delete b[d]; else b[d] = copy(pend.body[d]); }
    S.body = Object.keys(b).sort().map(d => b[d]);
    if (!pend.reset && 'custom' in pend) setPlan(copy(pend.custom));
  }
  // En otro dispositivo se borraron los datos de salud: tampoco pueden quedar aquí pendientes de enviar o recuperar.
  const SKEY = 'rir-salud-borrada-' + UID;
  const esDeSalud = k => /^(rec|dolor|ready)\|/.test(k);
  let marcaRecup = 0;   // último borrado de recuperación que este dispositivo ha visto
  const sinCansancio = m => { for (const k in (m || {})) if (m[k]) m[k].c = 0; };
  function quitarRecup(o){ for (const k in (o || {})) if (esDeSalud(k)) delete o[k]; }
  function purgarRecup(marca){
    const K = 'rir-recup-borrada-' + UID;
    try { const antes = localStorage.getItem(K); localStorage.setItem(K, String(marca || 0)); if (!marca || antes === String(marca)) return; } catch(e){ return; }
    quitarRecup(pend.over); if (pend.reset && pend.reset.plan) quitarRecup(pend.reset.plan.over);
    sinCansancio(pend.hist);
    savePend();
  }
  function limpiarPlanPendiente(c){ if (c && c.salud) { delete c.salud; (c.dias || []).forEach(d => { d.k = []; (d.ex || []).forEach(x => { x[7] = ''; }); }); } }
  function purgarSalud(marca){
    try {
      const antes = localStorage.getItem(SKEY); localStorage.setItem(SKEY, String(marca || 0));
      if (!marca || antes === String(marca)) return;
    } catch(e){ return; }
    pend.body = {}; for (const k in pend.over) if (esDeSalud(k)) delete pend.over[k];
    sinCansancio(pend.hist);
    limpiarPlanPendiente(pend.custom);
    if (pend.reset && pend.reset.plan) { const p = pend.reset.plan; delete p.body; limpiarPlanPendiente(p.custom); for (const k in (p.over || {})) if (esDeSalud(k)) delete p.over[k]; }
    savePend();
    guardarRec(leerRec().map(e => Object.assign(e, { medidas: [] })).filter(e => e.series.length || e.notas.length));
    guardarChoques(leerChoques().filter(c => c.tipo !== 'm'));
    for (const k in pend.base) if (k.startsWith('b|')) delete pend.base[k];
  }
  async function load(){
    if (loading) return; loading = true;
    try {
      const r = await fetch('api/progreso.php', { headers:{'Accept':'application/json'}, cache: 'no-store' });
      if (r.status === 401) { location.href = 'entrar.php'; return; }
      if (!r.ok) throw new Error(r.status);
      const d = await r.json(); const prog = d.progreso || {};
      const p0 = prog.w0 || {}; delete prog.w0;
      purgarSalud(d.salud_borrada); purgarRecup(d.recup_borrada);
      marcaRecup = d.recup_borrada || 0;
      RECUP = d.recup !== false;
      gen = d.gen || 0; SALUD = d.salud !== false; if (!SALUD) window.FORJA_MEDIDAS = d.body_guardadas || 0;
      S.prog = prog; S.over = copy(p0.over) || {}; if (Array.isArray(S.over)) S.over = {}; S.body = Array.isArray(p0.body) ? p0.body : []; setPlan(p0.custom);
      for (let antes = d.body_antes; antes;) {   // mediciones antiguas: también enteras antes de calcular
        const r3 = await fetch('api/progreso.php?body_antes=' + encodeURIComponent(antes), { headers:{'Accept':'application/json'}, cache: 'no-store' });
        if (!r3.ok) throw new Error(r3.status);
        const p = await r3.json(); S.body = p.body.concat(S.body); antes = p.body_antes;
      }
      S.hist = d.hist && !Array.isArray(d.hist) ? d.hist : {};
      for (let mas = d.hist_mas; mas; ) {   // historial largo: se junta entero antes de calcular nada
        const r2 = await fetch('api/progreso.php?hist_desde=' + encodeURIComponent(mas), { headers:{'Accept':'application/json'}, cache: 'no-store' });
        if (!r2.ok) throw new Error(r2.status);
        const p = await r2.json(); Object.assign(S.hist, p.hist); mas = p.hist_mas;
      }
      if (d.hist_max) cupo = { total: d.hist_total, max: d.hist_max };
      pend.lleno = {}; pend.llenoBody = {};   // se vuelve a intentar lo que no cupo: puede que ya haya sitio
      aplicarHist();
      synced = { prog: copy(prog), over: copy(S.over), body: porFecha(copy(S.body)), custom: copy(CUSTOM) };
      if (pend.reset && p0.rid === pend.reset.rid) { const r = pend.reset; pend.reset = null; pend.gen = gen; restoAPatches(r); savePend(); }
      if (S.day > PLAN.length) S.day = 1;
      loaded = true; fallos = 0;
      if (hayOtros() && pend.gen !== null && pend.gen !== gen) descartar('Tu registro se reinició en otro dispositivo; se cargó la versión actual.');
      else { if (hayPendiente()) { pend.gen = gen; aplicarPendiente(); } setSave('Guardado en tu cuenta', true); }
      renderAll(); pintarRec(); pintarCupo(); pintarChoques();
      if (!hayPendiente() && leerChoques().length) estadoFinal();
      if (hayPendiente()) programar(0);
    } catch(e) {
      fallos++; setSave('Sin conexión: lo que anotes se guarda en este dispositivo y se enviará solo.', false);
      programar(Math.min(60000, 2000 * 2 ** Math.min(fallos, 5)));
    } finally { loading = false; }
  }
  async function initStore(){
    try { const v = JSON.parse(localStorage.getItem('forja-pos') || 'null'); if (v) { S.week = v.week || 1; S.day = v.day || 1; } } catch(e){}
    aplicarHist(); if (hayPendiente()) aplicarPendiente();
    renderAll(); pintarRec();
    window.addEventListener('online', () => programar(0));
    // La sesión se cerró en otra pestaña: no se vuelve a escribir nada de esa cuenta en el dispositivo
    window.addEventListener('storage', e => {
      if (e.key !== 'rir-salio' || !String(e.newValue).startsWith(UID + ':')) return;
      salido = true; clearTimeout(timer); pend = vacio();
      try { localStorage.removeItem(PKEY); localStorage.removeItem('rir-descartado-' + UID); localStorage.removeItem(CKEY); } catch(x){}
      location.replace('entrar.php');
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && hayPendiente()) flush(); });
    // Si se cierra la pestaña antes de enviar: último intento (lo pendiente sigue guardado igualmente)
    window.addEventListener('pagehide', () => {
      if (!loaded) return;
      const h = tanda(enviables()); if (Object.keys(h).length) post({ hist: h, recup_marca: marcaRecup }, { keepalive: true }).catch(() => {});
      if (pend.reset) return;
      for (const w in pend.w) { const base = {}; for (const k in pend.w[w]) if (('s|'+w+'|'+k) in pend.base) base[k] = pend.base['s|'+w+'|'+k]; post({ semana: +w, gen, sets: pend.w[w], base }, { keepalive: true }).catch(() => {}); }
    });
    await load();
  }
  // ---------- metrics ----------
  function dayStats(w, d){
    const day = PLAN[d-1]; let tot = 0, done = 0, vol = 0;
    exFor(w, day).forEach(x => { for (let j = 0; j < x.n; j++) { tot++; const v = dato(w, d, x, j); if (v.ok) { done++; vol += (parseFloat(v.kg)||0) * (parseInt(v.r)||0); } } });
    return { tot, done, vol };
  }
  function weekStats(w){ let tot=0,done=0,vol=0,days=0; for (let d=1; d<=PLAN.length; d++){ const s = dayStats(w,d); tot+=s.tot; done+=s.done; vol+=s.vol; if (s.tot && s.done===s.tot) days++; } return {tot,done,vol,days}; }
  const fmt = n => Math.round(n).toLocaleString('es-ES');
  // ---------- registro: e1RM, récords y series por músculo ----------
  const kgNum = v => { const n = parseFloat(String(v == null ? '' : v).replace(',','.')); return isFinite(n) ? n : 0; };
  const fmtKg = n => String(Math.round(n*10)/10).replace('.',',');
  function nextDay(w){ for (const d of PLAN) { const s = dayStats(w, d.n); if (s.tot && s.done < s.tot) return d; } return null; }
  // Mejor serie (por e1RM) de cada ejercicio en todo el historial, en el orden del plan
  function bestSets(){
    const por = {}; Object.values(histTodo()).forEach(e => (por[e.ej] = por[e.ej] || []).push(e));
    const orden = {}; let n = 0; PLAN.forEach(d => exFor(S.week, d).forEach(x => { if (!(x.id in orden)) orden[x.id] = n++; }));
    return Object.keys(por).map(id => { const rec = MOTOR.records(por[id]); if (!rec.length) return null;
      const m = rec.reduce((a, x) => x.e1rm > a.e1rm ? x : a, rec[0]); if (!m.e1rm) return null;
      const u = por[id][por[id].length-1];
      return { id, name: nombreEj(id, por[id]), mus: u.m || (MOTOR.porId(id) || {}).musculo || '', first: rec[0].e1rm, e: m.e1rm, kg: m.kg, r: m.r, w: m.w, f: m.f, inicial: rec.length === 1 };
    }).filter(Boolean).sort((a, b) => (a.id in orden ? orden[a.id] : 999) - (b.id in orden ? orden[b.id] : 999) || a.name.localeCompare(b.name));
  }
  // Récords conseguidos en una semana (y opcionalmente en un día): e1RM por encima de todo lo anterior
  function prsIn(w, dn){
    const actual = MOTOR.entradas(huecos(w)), despues = new Set(Object.keys(actual)), out = [], todo = histTodo();
    for (let q = w+1; q <= 6; q++) Object.keys(MOTOR.entradas(huecos(q))).forEach(k => despues.add(k));
    const mejor = e => e.s.reduce((a, x) => e1rm(x[0], x[1]) > a.e ? { kg: x[0], r: x[1], e: e1rm(x[0], x[1]) } : a, { e: 0 });
    Object.values(actual).forEach(x => { if (dn && x.d !== dn) return;
      let antes = 0; Object.keys(todo).forEach(k => { if (!despues.has(k) && todo[k].ej === x.ej) antes = Math.max(antes, mejor(todo[k]).e); });
      const t = mejor(x); if (antes && t.e > antes + 0.05) out.push({ name: x.n, kg: t.kg, r: t.r, e: t.e, gain: t.e - antes }); });
    return out;
  }
  // Series planeadas y hechas por grupo muscular en una semana (las indirectas, aparte)
  function muscleSets(w){
    const lista = [];
    PLAN.forEach(d => exFor(w, d).forEach(x => { let h = 0; for (let j = 0; j < x.n; j++) if (dato(w, d.n, x, j).ok) h++; lista.push({ nombre: x.name, musculo: x.mus, n: x.n, hechas: h }); }));
    return MOTOR.volumen(lista).filter(v => v.directas).map(v => ({ k: v.k, label: v.label, plan: v.directas, done: v.hechas, ind: v.indirectas }));
  }

  // ---------- render: hero ----------
  function renderHero(){
    const s = weekStats(S.week), p = s.tot ? s.done/s.tot : 0, c = 2*Math.PI*48;
    $('#ringArc').setAttribute('stroke-dasharray', (p*c).toFixed(1)+' '+c.toFixed(1));
    $('#ringPct').textContent = Math.round(p*100)+'%';
    $('#ringWk').textContent = 'Semana ' + S.week;
    $('#ringSvg').setAttribute('aria-label', 'Semana ' + S.week + ': ' + Math.round(p*100) + '% completado');
    $('#heroPhase').textContent = SEM[S.week-1][1];
    $('#heroPhaseTxt').textContent = SEM[S.week-1][2];
    $('#kSets').textContent = s.done; $('#kVol').textContent = fmt(s.vol); $('#kDays').textContent = s.days+'/'+PLAN.length;
    const hn = $('#heroNext'), nd = nextDay(S.week);
    if (hn) { hn.replaceChildren(); if (nd) { const ds = dayStats(S.week, nd.n); hn.append(el('span',null,ds.done ? 'Sesión a medias' : 'Hoy toca'), el('b',null,'Día '+nd.n+' · '+nd.t), el('span',null,(ds.tot-ds.done)+' series · '+nd.dur)); } else hn.append(el('span',null,'Semana '+S.week), el('b',null,'Semana completa'), el('span',null, S.week < 6 ? 'Pasa a la semana '+(S.week+1)+' cuando quieras' : 'Terminaste las 6 semanas')); }
    const ct = $('#ctaToday'); if (ct) ct.textContent = nd ? (dayStats(S.week, nd.n).done ? 'Seguir con el día '+nd.n : 'Entrenar hoy: día '+nd.n) : 'Ver el plan';
  }
  { const ct = $('#ctaToday'); if (ct) ct.addEventListener('click', () => { const nd = nextDay(S.week); if (nd && nd.n !== S.day) { S.day = nd.n; persistState(); renderDays(); renderSession(); } }); }

  // ---------- render: plan ----------
  const WEEK_GUIDE = [
    ['Usa esta semana para encontrar el peso de cada ejercicio: termina cada serie sabiendo que te quedaban 2–3.','Anota peso y repeticiones de todo: es la marca que vas a superar.','Si un ejercicio te molesta, cámbialo ahora por su alternativa y mantenlo todo el bloque.'],
    ['Mismo peso que la semana 1 con una repetición más, o el mismo número de reps con un poco más de peso.','Entran los finishers: hazlos con 30–45 s de descanso, sin llegar al fallo.','Cuida el sueño: a partir de aquí la fatiga se acumula.'],
    ['Doble progresión: cuando llegues al tope del rango en todas las series, sube 2,5–5 %.','Las técnicas de intensidad van solo en la última serie del ejercicio marcado.','Si una marca baja dos semanas seguidas, revisa sueño y comida antes de forzar.'],
    ['Una serie más en el primer ejercicio de cada músculo: es la semana de más trabajo útil.','Los accesorios cambian por su variante para dar un estímulo nuevo.','Come en ligero superávit; si el rendimiento cae mucho, quita la serie extra.'],
    ['Pico de esfuerzo: aislamientos al fallo técnico; compuestos siguen a RIR 1–2.','Los días prioritarios suman un ejercicio extra; la última serie del día lleva drop set.','Es normal terminar la semana cansado: la descarga viene justo después.'],
    ['La mitad de las series y RIR 3–4: el músculo crece mientras se recupera.','Mantén el peso o bájalo un 10 %; nada de técnicas ni finishers.','Al terminar, empieza el bloque siguiente: cambia el rango de repeticiones y te propone el peso de cada ejercicio a partir de tus mejores series.']
  ];
  function renderWeeks(){
    const box = $('#weeks'); box.replaceChildren();
    SEM.forEach(([n, fase]) => {
      const b = el('button','wk'); b.type='button'; b.setAttribute('aria-pressed', String(n===S.week));
      if (isDeload(n)) b.classList.add('deload');
      b.append(el('b',null,'S'+n), el('small',null,fase));
      const s = weekStats(n), bar = el('span','bar'); bar.style.width = (s.tot? s.done/s.tot*100:0)+'%'; b.append(bar);
      b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); });
      box.append(b);
    });
    const ph = $('#phase'); ph.replaceChildren();
    const [n, fase, det] = SEM[S.week-1];
    const t = el('span','tag','Semana '+n+': '+fase); const p = el('p',null,det); p.style.fontSize='14px';
    const bk = el('div','blk-line'); bk.append(el('b',null,'Bloque '+blockNum()+' · '+blockDef().name), el('span',null,blockDef().txt));
    ph.append(bk, t, p);
    { // cifras de la semana y curva del bloque
      const tots = SEM.map(([k]) => weekStats(k).tot), cur = tots[n-1], prev = n > 1 ? tots[n-2] : null, dl = isDeload(n);
      const facts = el('dl','wk-facts');
      const fact = (k, v, sub) => { const d = el('div'); d.append(el('dt',null,k), el('dd',null,v)); if (sub) d.append(el('dd','sub',sub)); facts.append(d); };
      fact('Series de la semana', String(cur), prev === null ? 'Punto de partida' : (cur - prev === 0 ? 'Igual que la semana '+(n-1) : (cur > prev ? '+' : '−')+Math.abs(cur - prev)+' frente a la semana '+(n-1)));
      fact('RIR en compuestos', rirFor(n, '1–2', true), dl ? 'Muy lejos del fallo' : n < 3 ? 'Con margen' : 'Cerca, nunca al fallo');
      fact('RIR en aislamientos', rirFor(n, '0–1', false), n === 5 ? 'Al fallo técnico' : '');
      fact('Repeticiones', REPS_OFF[n-1] > 0 ? '+'+REPS_OFF[n-1]+' sobre el rango' : REPS_OFF[n-1] < 0 ? REPS_OFF[n-1]+' (más carga)' : 'Rango base', REPS_OFF[n-1] < 0 ? 'Sube 2,5–5 % el peso' : '');
      fact('Técnicas y finishers', n === 1 || dl ? 'No' : 'Sí', n === 1 || dl ? 'Solo series rectas' : 'Técnica en la última serie');
      const curve = el('div','wk-curve'); curve.setAttribute('role','img'); curve.setAttribute('aria-label','Series por semana: '+tots.map((v, i) => 'semana '+(i+1)+' '+v).join(', '));
      const mx = Math.max(...tots, 1);
      tots.forEach((v, i) => { const c = el('div','wc'); if (i === n-1) c.classList.add('on'); if (isDeload(i+1)) c.classList.add('dl'); const bar = el('i'); bar.style.height = Math.round(Math.max(6, v/mx*80))+'px'; c.append(el('b',null,String(v)), bar, el('span',null,'S'+(i+1))); curve.append(c); });
      const g = el('ul','wk-guide'); (WEEK_GUIDE[n-1] || []).forEach(x => g.append(el('li',null,x)));
      ph.append(facts, curve, g);
      if (isDeload(n)) {
        const nb = BLOQUES[blockNum() % BLOQUES.length], box = el('div','blk-next');
        box.append(el('b',null,'Siguiente: bloque '+(blockNum()+1)+' · '+nb.name), el('p',null,nb.txt+' Guardamos tu mejor serie de cada ejercicio para proponerte el peso de la semana 1; el registro de este bloque se vacía.'));
        const go = el('button','btn gold','Empezar el bloque '+(blockNum()+1)); go.type = 'button';
        go.addEventListener('click', () => { if (go.dataset.sure !== '1') { go.dataset.sure = '1'; go.textContent = 'Pulsa otra vez para confirmar'; return; } startBlock(); });
        box.append(go); ph.append(box);
      }
    }
    if (CUSTOM) { const bar = el('div','mine'); bar.append(el('b',null,'Tu rutina: '+CUSTOM.nombre)); const rb = el('button','link','Volver al plan original'); rb.type='button'; rb.addEventListener('click', () => { histArchivar(); setPlan(null); S.over = conservar(S.over); S.prog = {}; persistAllClear(); renderAll(); }); bar.append(rb); ph.append(bar); }
    if (isDeload(S.week)) { const q = el('p','mut','Las series ya están reducidas a la mitad en esta semana.'); q.style.fontSize='13px'; ph.append(q); }
  }


  function renderDays(){
    const box = $('#days'); box.replaceChildren(); const nd = nextDay(S.week);
    PLAN.forEach(d => {
      const b = el('button','day'); b.type='button'; b.setAttribute('aria-pressed', String(d.n===S.day));
      const s = dayStats(S.week, d.n), full = s.tot && s.done===s.tot; if (full) b.classList.add('done');
      b.append(el('b',null,'D'+d.n+(full?' ✓':'')), el('small',null,d.t.charAt(0)+d.t.slice(1).toLowerCase()));
      if (nd && nd.n === d.n) { b.classList.add('is-next'); b.append(el('span','day-now', s.done ? 'A medias' : 'Toca hoy')); }
      else if (!full && s.done) b.append(el('span','day-now part', s.done+'/'+s.tot));
      b.addEventListener('click', () => { S.day = d.n; persistState(); renderSession(); renderDays(); });
      box.append(b);
    });
  }

  const checkSvg = () => { const ns='http://www.w3.org/2000/svg', s=document.createElementNS(ns,'svg'); s.setAttribute('width','20'); s.setAttribute('height','20'); s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('fill','none'); s.setAttribute('stroke','currentColor'); s.setAttribute('stroke-width','2.6'); s.setAttribute('stroke-linecap','round'); s.setAttribute('stroke-linejoin','round'); s.setAttribute('aria-hidden','true'); const p=document.createElementNS(ns,'path'); p.setAttribute('d','M5 12l5 5 9-10'); s.append(p); return s; };

  // ---------- mapa muscular ----------
  const SIL = [['circle',{cx:50,cy:19,r:12}],['rect',{x:44,y:30,width:12,height:12,rx:4}],['rect',{x:33,y:42,width:34,height:70,rx:14}],['rect',{x:13,y:46,width:14,height:72,rx:7}],['rect',{x:73,y:46,width:14,height:72,rx:7}],['rect',{x:35,y:108,width:14.5,height:128,rx:7}],['rect',{x:50.5,y:108,width:14.5,height:128,rx:7}]];
  const FRONT = [['hombro','ellipse',{cx:29,cy:52,rx:9,ry:8}],['hombro','ellipse',{cx:71,cy:52,rx:9,ry:8}],
    ['pecho','path',{d:'M38 49 Q50 45 50 51 L50 73 Q41 77 36 69 Q34 58 38 49Z'}],['pecho','path',{d:'M62 49 Q50 45 50 51 L50 73 Q59 77 64 69 Q66 58 62 49Z'}],
    ['biceps','ellipse',{cx:20,cy:71,rx:5.5,ry:13}],['biceps','ellipse',{cx:80,cy:71,rx:5.5,ry:13}],
    ['abs','rect',{x:42,y:77,width:16,height:31,rx:6}],
    ['cuadriceps','path',{d:'M36 114 Q33 152 40 184 L48 184 Q51 148 49 114Z'}],['cuadriceps','path',{d:'M64 114 Q67 152 60 184 L52 184 Q49 148 51 114Z'}],
    ['pantorrilla','ellipse',{cx:42,cy:210,rx:6,ry:19}],['pantorrilla','ellipse',{cx:58,cy:210,rx:6,ry:19}]];
  const BACK = [['trapecio','path',{d:'M50 36 L36 48 Q50 64 64 48Z'}],
    ['hombro','ellipse',{cx:29,cy:52,rx:9,ry:8}],['hombro','ellipse',{cx:71,cy:52,rx:9,ry:8}],
    ['dorsal','path',{d:'M37 60 Q49 66 49 100 L42 103 Q33 82 37 60Z'}],['dorsal','path',{d:'M63 60 Q51 66 51 100 L58 103 Q67 82 63 60Z'}],
    ['triceps','ellipse',{cx:20,cy:71,rx:5.5,ry:13}],['triceps','ellipse',{cx:80,cy:71,rx:5.5,ry:13}],
    ['gluteo','ellipse',{cx:42,cy:118,rx:8.5,ry:8}],['gluteo','ellipse',{cx:58,cy:118,rx:8.5,ry:8}],
    ['femoral','path',{d:'M36 128 Q33 158 40 184 L48 184 Q51 156 49 128Z'}],['femoral','path',{d:'M64 128 Q67 158 60 184 L52 184 Q49 156 51 128Z'}],
    ['pantorrilla','ellipse',{cx:42,cy:210,rx:6,ry:19}],['pantorrilla','ellipse',{cx:58,cy:210,rx:6,ry:19}]];
  function bodyMap(list){
    const on = new Set();
    list.forEach(x => { const m = x.mus.toLowerCase(); MUS_KEYS.forEach(([k,g]) => { if (m.includes(k)) on.add(g); }); });
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 210 240'); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Mapa muscular: '+[...on].map(g => MUS_LABEL[g]).join(', '));
    const draw = (parent, shapes, cls) => shapes.forEach(([g, tag, a]) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); n.setAttribute('class', cls + (g && on.has(g) ? ' on' : '')); parent.append(n); });
    const f = document.createElementNS(ns,'g'), b = document.createElementNS(ns,'g'); b.setAttribute('transform','translate(110,0)'); f.setAttribute('transform','translate(0,0)');
    [f,b].forEach(g => draw(g, SIL.map(s => [null, s[0], s[1]]), 'sil'));
    draw(f, FRONT.map(([g,tag,a]) => [g,tag,a]), 'mz'); draw(b, BACK.map(([g,tag,a]) => [g,tag,a]), 'mz');
    svg.append(f, b);
    const wrap = el('div','sh-fig'); wrap.append(svg);
    const cap = el('div','sh-cap'); cap.append(el('span',null,'Frente'), el('span',null,'Espalda')); wrap.append(cap);
    const tags = el('div','sh-tags'); [...on].forEach(g => tags.append(el('span',null,MUS_LABEL[g]))); wrap.append(tags);
    return wrap;
  }
  function updateHead(){
    const d = PLAN[S.day-1], st = dayStats(S.week, d.n);
    const a = document.querySelector('#sessHead .shS'), v = document.querySelector('#sessHead .shV'), bar = document.querySelector('#sessHead .sh-bar i');
    if (a) a.textContent = st.done+'/'+st.tot; if (v) v.textContent = fmt(st.vol); if (bar) bar.style.width = (st.tot ? st.done/st.tot*100 : 0)+'%';
  }

  function renderSession(){
    HC = null;
    const d = PLAN[S.day-1], w = S.week, st = dayStats(w, d.n);
    const head = $('#sessHead'); head.replaceChildren();
    const ey = el('div','eyebrow','Semana '+w+' · Día '+d.n);
    const h = el('h3',null,d.t); h.style.fontSize='30px';
    const sub = el('div',null,d.s); sub.style.cssText='color:var(--gold);font-weight:600';
    const chips = el('div','chips');
    chips.append(el('span','chip',SEM[w-1][1])); if (d.p) chips.append(el('span','chip gold','Prioridad'));
    const obj = el('p',null,d.obj); obj.style.cssText='font-size:14px;color:var(--fg2)';
    const ghost = el('div','sh-ghost','D'+d.n); ghost.setAttribute('aria-hidden','true');
    const main = el('div','sh-main');
    const stats = el('div','sh-stats');
    [['Duración', d.dur, ''],['Ejercicios', String(exFor(w,d).length), ''],['Series', st.done+'/'+st.tot, 'shS'],['Kilos movidos', fmt(st.vol), 'shV']].forEach(([k,val,c]) => { const s = el('div','sh-stat'); s.append(el('b', c, val), el('span',null,k)); stats.append(s); });
    const bar = el('div','sh-bar'); const bi = el('i'); bi.style.width = (st.tot ? st.done/st.tot*100 : 0)+'%'; bar.append(bi);
    const rd = el('div','ready'); rd.setAttribute('role','group'); rd.setAttribute('aria-label','¿Cómo llegas hoy?');
    rd.append(el('span',null,'¿Cómo llegas hoy?'));
    [['bien','Con energía'],['normal','Normal'],['mal','Cansado o con agujetas']].forEach(([v, l]) => { const b = el('button','chip',l); b.type = 'button'; b.setAttribute('aria-pressed', String(readyOf(w, d.n) === v));
      b.addEventListener('click', () => { const k = 'ready|'+w+'|'+d.n, o = RECUP ? S.over : memReady; if (o[k] === v) delete o[k]; else o[k] = v; if (RECUP) persistPlan(); renderAll(); }); rd.append(b); });
    const rv = readyOf(w, d.n), rt = { bien:'Buen día para superar tus marcas: intenta una repetición más en la primera serie de cada ejercicio.', normal:'Sigue el plan tal cual.', mal:'Hoy quitamos una serie a cada ejercicio y dejamos una repetición más en reserva. Mejor una sesión corta y limpia que forzar.' }[rv];
    if (rt && !isDeload(w)) rd.append(el('p','ready-msg',rt));
    if (rv && !RECUP) rd.append(avisoCuenta('Cuenta para la sesión de hoy, pero no se guarda sin tu autorización.'));
    rd.append(bloqueRecup());
    main.append(ey,h,sub,chips,obj,rd,stats,bar);
    head.append(ghost, main, bodyMap(exFor(w,d)));

    const list = $('#exList'); list.replaceChildren();
    // Calentamiento primero
    const wuCard = el('article','panel wu'); wuCard.append(el('div','eyebrow','Primero: calentamiento'));
    const wuList = el('div','wu-list');
    d.wu.forEach((t, idx) => {
      const k = key(d.n, 90, idx), on = !!(wk(w)[k]||{}).ok;
      const b = el('button','wu-item'); b.type='button'; b.setAttribute('aria-pressed', String(on));
      b.append(el('span','wu-n', String(idx+1)), el('span','wu-t', t), (()=>{ const c = el('span','wu-c'); c.append(checkSvg()); return c; })());
      b.addEventListener('click', () => { const ok = !(wk(w)[k]||{}).ok; wk(w)[k] = {ok}; persist(w); b.setAttribute('aria-pressed', String(ok)); });
      wuList.append(b);
    });
    wuCard.append(wuList); list.append(wuCard);
    const ch = exFor(w, d).filter(x => x.tag || x.note);
    if (ch.length) { const cw = el('div','chg'); cw.append(el('b',null,'Cambia esta semana')); ch.forEach(x => cw.append(el('span',null,x.name + (x.vr ? ' (antes: ' + x.vr.from + ')' : (x.tag ? ' · ' + x.tag.toLowerCase() : ''))))); list.append(cw); }
    exFor(w, d).forEach(X => {
      const { i, name, mus, n, reps, rir, tempo, rest, tec, alt } = X;
      const card = el('article','panel ex');
      const top = el('div','ex-top'); const num = el('div','ex-n', String(i+1).padStart(2,'0'));
      const info = el('div'); info.style.minWidth='0';
      info.append(el('div','ex-name',name), el('span','mtag',mus)); if (X.tag) info.append(el('span','chip gold vtag',X.tag));
      top.append(num, info);
      const rx = el('div','rx'); rx.append(el('span','big',n+' × '+reps), rirBadge(rir), el('span',null,'Tempo '+tempo), el('span',null,'Descanso '+rest));
      const tcx = el('p','ex-tec',tec); const al = el('p','ex-alt','Alternativa: '+alt+' · '); const vl = el('a','vid','Ver técnica en video ↗'); vl.href = 'https://www.youtube.com/results?search_query='+encodeURIComponent(name+' técnica correcta ejecución'); vl.target = '_blank'; vl.rel = 'noopener noreferrer'; al.append(vl);
      const sets = el('div','sets'); let allOk = true; const coach = el('div','set-coach'); coach.setAttribute('aria-live','polite');
      const drawCoach = () => { let p = -1; for (let q = 0; q < n; q++) if (!dato(w, d.n, X, q).ok) { p = q; break; } coach.replaceChildren(); if (p < 0) { coach.classList.add('done'); coach.append(el('b',null,'Ejercicio terminado'), el('span',null,'Buen trabajo. Pasa al siguiente con el descanso indicado.')); return; } coach.classList.remove('done'); coach.append(el('b',null,'Serie '+(p+1)+' de '+n), el('span',null,setCue(X, p, w, tkey))); };
      const sug = sugerencia(d, w, X);
      for (let j = 0; j < n; j++) {
        const v = dato(w, d.n, X, j), pv = w > 1 ? (S.prog['w'+(w-1)]||{})[key(d.n,i,j)] : null, prev = pv && mia(pv, X) ? pv : null;
        if (!v.ok) allOk = false;
        const row = el('div','set');
        const idb = 's-'+w+'-'+d.n+'-'+i+'-'+j;
        const lb = el('label',null,'S'+(j+1)); lb.htmlFor = idb+'-kg';
        const kg = el('input'); kg.id = idb+'-kg'; kg.inputMode='decimal'; kg.placeholder = sug.placeholder || (prev && prev.kg ? 'antes '+prev.kg : 'kg'); if (sug.ayuda) kg.title = sug.ayuda; kg.value = v.kg || ''; kg.setAttribute('aria-label', name+', serie '+(j+1)+', kilos');
        const rp = el('input'); rp.id = idb+'-r'; rp.inputMode='numeric'; rp.placeholder = prev && prev.r ? 'antes '+prev.r : reps; rp.value = v.r || ''; rp.setAttribute('aria-label', name+', serie '+(j+1)+', repeticiones');
        const ri = el('input','rir-in'); ri.id = idb+'-rir'; ri.inputMode='numeric'; ri.maxLength = 2; ri.placeholder = 'RIR'; ri.value = v.rir || ''; ri.title = 'Repeticiones que te quedaban (opcional)'; ri.setAttribute('aria-label', name+', serie '+(j+1)+', RIR');
        const tk = el('button','tick'); tk.type='button'; tk.setAttribute('aria-pressed', String(!!v.ok)); tk.setAttribute('aria-label','Marcar serie '+(j+1)+' de '+name+' como hecha'); tk.append(checkSvg());
        const upd = (patch) => registrar(w, d.n, X, j, patch);
        kg.addEventListener('input', () => upd({kg: kg.value.trim()}));
        rp.addEventListener('input', () => upd({r: rp.value.trim()}));
        ri.addEventListener('input', () => { const t = ri.value.trim(); upd({rir: /^(10|\d)$/.test(t) ? t : ''}); });
        tk.addEventListener('click', () => { const ok = !dato(w, d.n, X, j).ok; upd({ok}); tk.setAttribute('aria-pressed', String(ok)); refreshCounts(); drawCoach(); if (ok) celebrar(w, X, dato(w, d.n, X, j)); if (ok) startRest(parseRest(rest), name, j+1, n); });
        row.append(lb, kg, rp, ri, tk); sets.append(row);
        // Con dos versiones sin resolver la serie se bloquea: escribir encima confundiría cuál se queda
        if (typeof serieEnChoque === 'function' && serieEnChoque(w, key(d.n, i, j))) {
          [kg, rp, ri, tk].forEach(x => { x.disabled = true; });
          sets.append(el('p','tnote','S'+(j+1)+': otro dispositivo guardó algo distinto. Elige arriba cuál se queda.'));
        }
      }
      if (allOk) card.classList.add('complete');
      card.append(top, rx);
      if (X.vr) { const vb = el('div','variant'); [['Antes',X.vr.from],['Ahora',X.vr.to],['Por qué',X.vr.why]].forEach(([k,v]) => { const r = el('div','vrow'); r.append(el('b',null,k), el('span',null,v)); vb.append(r); }); card.append(vb); }
      const setOv = (patch) => ajustarEj(d, i, patch);
      const ed = el('div','edit'); ed.append(el('span',null,'Ajustar'));
      const bs = d.ex[i] || [], ovr = S.over[d.n+'|'+i] || {}; const conTec = !!bs[10] && S.week > 1 && !isDeload(S.week);
      const tkey = ovr.tech ? (ovr.tech === 'none' ? '' : ovr.tech) : (conTec ? bs[10] : '');
      const mkF = (lab, ph, val, cb, w) => { const l = el('label'); l.append(el('span',null,lab)); const inp = el('input'); inp.value = val || ''; inp.placeholder = ph; inp.inputMode = w; inp.setAttribute('aria-label', name+': '+lab); inp.addEventListener('change', () => cb(inp.value.trim())); l.append(inp); return l; };
      if (i < d.ex.length) {
        ed.append(mkF('Series', String(bs[2]), ovr.n, v => { const n = parseInt(v,10); setOv({ n: n >= 1 && n <= 10 ? n : 0 }); }, 'numeric'),
                  mkF('Reps', String(bs[3]), ovr.reps, v => setOv({ reps: v.slice(0,12) }), 'text'));
        const sel = el('select'); sel.setAttribute('aria-label', name+': técnica de intensidad'); const o0 = el('option',null,'Sin técnica'); o0.value=''; if (ovr.tech === 'none') o0.selected = true; sel.append(o0);
        TECH_ORDER.forEach(k => { const o = el('option',null,TECH[k][0]); o.value = k; if ((ovr.tech || (conTec ? bs[10] : '')) === k) o.selected = true; sel.append(o); });
        sel.addEventListener('change', () => setOv({ tech: sel.value || 'none' }));
        const tl = el('label'); tl.append(el('span',null,'Técnica'), sel); ed.append(tl);
        if (bs[8] && bs[8] !== '—') { const sb = el('button','link', ovr.swap ? 'Volver al ejercicio original' : 'Cambiar por la alternativa'); sb.type='button'; sb.addEventListener('click', () => setOv({ swap: !ovr.swap })); ed.append(sb); }
        if (ovr.n || ovr.reps || ovr.swap || ovr.tech || ovr.nombre) { const rb = el('button','link','Restaurar todo'); rb.type='button'; rb.addEventListener('click', () => { delete S.over[d.n+'|'+i]; persistPlan(); renderAll(); }); ed.append(rb); }
        card.append(ed);
      }
      if (tkey && TECH[tkey]) { const tb = el('div','tech'); tb.append(el('b',null,'Técnica: '+TECH[tkey][0]+(ovr.tech ? '' : ' (sugerida)')), el('span',null,TECH[tkey][2])); card.append(tb); }
      { const sp = exSpark(d.n, X); if (sp) card.append(sp); }
      drawCoach(); const cz = el('details','cues'); cz.append(el('summary',null,'Claves de ejecución')); const cl = el('ul'); cuesFor(name).forEach(c => cl.append(el('li',null,c))); cz.append(cl);
      card.append(tcx, cz); if (X.note) card.append(el('p','ex-note',X.note)); card.append(al);
      { const eq = bloqueEquipo(d, X, setOv); if (eq) card.append(eq); }
      card.append(sug.nodo, coach, sets);
      list.append(card);
    });
    if (d.fin) { const f = el('div','fin'); f.append(el('b',null,'Finisher FST-7'), document.createTextNode(isDeload(w) ? 'Semana de descarga: hoy no hay finisher.' : (w===1 ? 'Semana 1: sin finisher. Empieza en la semana 2. · ' + d.fin : d.fin))); list.append(f); }

    const sum = el('div','panel sess-sum'); sum.id = 'sessSum'; sum.setAttribute('aria-live','polite'); list.append(sum); drawSessSum();

    const side = $('#side'); side.replaceChildren();
    const ks = el('ul'); d.k.forEach(t => ks.append(el('li',null,t)));
    side.append(el('div','eyebrow','Claves de la sesión'), ks, el('p','quote','“'+d.fr+'”'));
    // nota de la sesión (se guarda con tus ajustes del plan)
    const nk = 'nota|'+w+'|'+d.n, nw = el('div','sess-note'), lab = el('label',null,'Notas de esta sesión'); lab.htmlFor = 'sessNote';
    const ta = el('textarea'); ta.id = 'sessNote'; ta.rows = 4; ta.maxLength = 500; ta.placeholder = 'Cómo te fue y qué peso probar la próxima vez…'; ta.value = (S.over[nk] || {}).t || '';
    const nst = el('span','sn-state'); nst.setAttribute('aria-live','polite'); let nT = null;
    ta.addEventListener('input', () => { clearTimeout(nT); nT = setTimeout(() => { const v = ta.value.trim().slice(0, 500); if (v) S.over[nk] = { t: v }; else delete S.over[nk]; persistPlan(); nst.textContent = v ? 'Nota guardada' : ''; }, 500); });
    nw.append(lab, ta, nst);
    const pn = w > 1 ? (S.over['nota|'+(w-1)+'|'+d.n] || {}).t : '';
    if (pn) { const q = el('p','sn-prev'); q.append(el('b',null,'La semana pasada anotaste'), el('span',null,pn)); nw.append(q); }
    side.append(nw);
    pintarEnfoque();
  }
  function drawSessSum(){
    const box = $('#sessSum'); if (!box) return; const d = PLAN[S.day-1], w = S.week, st = dayStats(w, d.n);
    box.replaceChildren(); box.hidden = !(st.tot && st.done === st.tot); if (box.hidden) return;
    const prev = w > 1 ? dayStats(w-1, d.n) : null, prs = prsIn(w, d.n);
    box.append(el('div','eyebrow','Sesión completada · semana '+w+', día '+d.n), el('h3',null, prs.length ? (prs.length === 1 ? 'Hoy batiste un récord' : 'Hoy batiste '+prs.length+' récords') : 'Día '+d.n+' terminado'));
    const k = el('div','ss-kpis'), dv = prev && prev.vol ? Math.round((st.vol/prev.vol - 1)*100) : null;
    [[String(st.done), 'Series hechas'], [fmt(st.vol)+' kg', 'Kilos movidos'], [dv == null ? '—' : (dv > 0 ? '+' : dv < 0 ? '−' : '')+Math.abs(dv)+' %', w > 1 ? 'Frente a la semana '+(w-1) : 'Primera semana: tu base']].forEach(([v, l]) => { const b = el('div'); b.append(el('b',null,v), el('span',null,l)); k.append(b); });
    box.append(k);
    if (prs.length) { prs.sort((a, b) => b.gain/b.e - a.gain/a.e); const ul = el('ul','ss-prs'); prs.slice(0, 3).forEach(p => { const li = el('li'); li.append(el('b',null,p.name), el('span',null,fmtKg(p.kg)+' kg × '+p.r+' · 1RM estimado '+fmtKg(p.e)+' kg (+'+fmtKg(p.gain)+' kg)')); ul.append(li); }); box.append(ul); if (prs.length > 3) box.append(el('p','mut','Y '+(prs.length-3)+' más. Los tienes todos en Progreso.')); }
    else box.append(el('p','mut', w === 1 ? 'Estas marcas son tu punto de partida. La semana que viene intenta sumar una repetición o el salto de peso más pequeño.' : dv != null && dv < 0 ? 'Moviste menos que la semana pasada. Si dormiste o comiste peor, es normal; si se repite, revisa la recuperación.' : 'Sin récords hoy, pero cada serie cuenta. Revisa tus cargas sugeridas para la próxima semana.'));
    const nd = nextDay(w), act = el('div','cta');
    if (nd) { const b = el('button','btn gold','Siguiente: día '+nd.n+' · '+nd.t); b.type = 'button'; b.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); }); act.append(b); }
    else if (w < 6) { const b = el('button','btn gold','Semana completa: ir a la semana '+(w+1)); b.type = 'button'; b.addEventListener('click', () => { S.week = w+1; S.day = 1; persistState(); renderAll(); }); act.append(b); }
    const pg = el('a','btn','Ver mi progreso'); pg.href = '#progreso'; act.append(pg);
    box.append(act);
  }

  const TECH = {
    fst7:['FST-7','7 series de 8–12 reps con 30–45 s de descanso','Úsala al final del último ejercicio de un músculo. Haz 7 series de 8–12 repeticiones con carga moderada, descansando solo 30–45 s y buscando bombeo y estiramiento en cada una. No es para ir al fallo.','Semana 2 en adelante · nivel intermedio o avanzado'],
    drop:['Drop set','Baja el peso y sigue sin descansar','Haz la serie hasta el fallo técnico, baja 20–30 % del peso sin descansar y continúa hasta el fallo otra vez. Repite 1–3 caídas. Solo en la última serie del ejercicio.','Mejor en máquinas y poleas, donde cambiar el peso es rápido'],
    rp:['Rest-pause','Serie al fallo, pausa corta y más reps','Llega al fallo, descansa 15–20 s con el mismo peso y haz 3–5 repeticiones más. Repite 2–3 veces. Cuenta como una sola serie.','Para compuestos y aislamiento con buen control; evita en ejercicios con riesgo si fallas'],
    ss:['Superserie','Dos ejercicios seguidos sin descanso','Haz el ejercicio A y pasa directo al B. Descansa 60–90 s al terminar el par. Funciona con músculos opuestos (bíceps y tríceps) o con dos ejercicios del mismo músculo.','Ahorra tiempo y sube el volumen; baja un poco el peso respecto a hacerlos por separado'],
    parc:['Series cortitas (parciales)','Repeticiones parciales tras el fallo','Después del fallo con rango completo, sigue con 5–8 repeticiones cortas en el tramo más difícil, normalmente el estirado. Mantén la tensión, sin rebotar.','Ideal en aislamiento: curl, laterales, extensiones, aperturas'],
    comp:['Series completas','Rango completo y controlado','Recorrido entero del movimiento, 3 s bajando, 1 s de pausa en el estiramiento y 1 s subiendo. Es la forma base: úsala siempre que no elijas otra técnica.','Base de todo el plan'],
    neg:['Negativas (excéntricas)','Baja muy lento, sube con ayuda o más fácil','Baja el peso en 4–5 s con una carga algo mayor a la que subes normalmente, y sube con ayuda de un compañero, de la otra mano o de la máquina. Haz 3–5 repeticiones y para antes del fallo total.','Requiere compañero o máquina; deja 48–72 h de recuperación del músculo'],
    pos:['Positivas (concéntricas)','Enfócate en subir con fuerza máxima','Baja controlado en 2 s y sube con toda la fuerza sin rebotar ni usar impulso. Con peso exigente, de 4 a 8 repeticiones. Aprieta el músculo 1 s arriba.','Para ganar fuerza en los compuestos'],
    exp:['Explosivas','Sube lo más rápido posible','Baja controlado y sube con la intención de mover la carga lo más rápido posible, sin soltarla. Usa 60–75 % de tu máximo, 4–6 repeticiones y descansos largos de 2–3 min.','Recluta fibras rápidas; no uses cargas que te obliguen a sacrificar la técnica']
  };
  const TECH_ORDER = ['fst7','drop','rp','ss','parc','comp','neg','pos','exp'];
  // Ejemplo concreto y cuándo no usar cada técnica
  const TECH_MORE = {
    fst7:['Último ejercicio de hombro: laterales en polea, 7 × 12 con 35 s de descanso y 10 s de estiramiento del deltoides entre series.','En compuestos pesados, en semana 1 o de descarga, o si ese músculo ya lleva más de 20 series esa semana.'],
    drop:['Curl en máquina: 30 kg × 10 al fallo, bajas a 22,5 kg × 6, luego a 15 kg × 5. Todo cuenta como una serie.','En sentadilla, peso muerto o press con barra: cambiar discos lleva demasiado y fallar con barra es peligroso.'],
    rp:['Prensa: 160 kg × 12 al fallo, 15 s de pausa, 4 reps más, otros 15 s y 3 más.','Si la técnica ya se rompió en la serie principal, o en ejercicios donde fallar te deja atrapado bajo la barra.'],
    ss:['Curl con barra Z 3 × 10 y, sin descanso, pushdown con cuerda 3 × 12; descansa 75 s al acabar el par.','En dos compuestos pesados seguidos (por ejemplo, sentadilla y peso muerto): la fatiga cae en la zona lumbar.'],
    parc:['Laterales con mancuerna: 12 completas al fallo y 6 parciales en la mitad baja, sin balanceo.','Como sustituto del rango completo, o en ejercicios donde la parte corta carga la articulación (fondos profundos).'],
    comp:['Press inclinado 3 × 8 a tempo 3-1-1 con 2 min de descanso: la serie base del plan.','Nunca hay que evitarla: si dudas, elige esta.'],
    neg:['Dominada: subes con un salto desde el banco y bajas en 5 s. 4 repeticiones por serie.','Más de una vez por semana por músculo, con tendones irritados o sin compañero que te ayude a subir.'],
    pos:['Remo con barra: 5 × 6 con 2 min de descanso, subiendo lo más fuerte posible y aguantando 1 s arriba.','En aislamiento ligero o si notas dolor en la articulación al acelerar.'],
    exp:['Press plano con 60 % del 1RM: 5 × 5 subiendo rápido; si la barra se frena, termina la serie.','Si eres principiante o con lesión reciente: primero domina la técnica a velocidad controlada.']
  };
  (function(){ const box = $('#techList'); TECH_ORDER.forEach(k => { const [n, s, h, u] = TECH[k], [ex, no] = TECH_MORE[k] || []; const c = el('article','panel tch'); c.append(el('div','eyebrow',s), el('h3',null,n), el('p',null,h));
    if (ex) { const dl = el('dl','tch-more'); [['Ejemplo', ex], ['Evítala', no]].forEach(([a, b]) => { const d = el('div'); d.append(el('dt',null,a), el('dd',null,b)); dl.append(d); }); c.append(dl); }
    c.append(el('small',null,'Cuándo: '+u)); box.append(c); }); })();
  function parseRest(s){ const m = String(s).match(/(\d+(?:[,.]\d+)?)\s*(?:[–-]\s*\d+(?:[,.]\d+)?\s*)?(min|s)/i); if (!m) return 90; const v = parseFloat(m[1].replace(',','.')); return Math.round(/min/i.test(m[2]) ? v*60 : v); }
  let restEnd = 0, restTotal = 0, restTick = null, restCtx = {}, wakeLock = null, silentEl = null, lockOn = false;
  try { lockOn = localStorage.getItem('forja-lock') === '1'; } catch(e){}
  const ICON = 'assets/icons/icon-192.png';
  function notifyRest(t, o){ if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(r => r.showNotification(t, o)).catch(() => { try { new Notification(t, o); } catch(e){} }); else { try { new Notification(t, o); } catch(e){} } }
  function startBlock(){
    histArchivar();
    const hist = {};
    for (let w = 2; w <= 5; w++) { const o = S.prog['w'+w] || {}; for (const k in o) { const m = k.match(/^(\d+)\|(\d+)\|\d+$/), v = o[k]; if (!m || !v || !v.ok || +m[2] >= 90) continue; const kg = parseFloat(String(v.kg).replace(',','.')), r = parseInt(v.r, 10); if (!(kg > 0) || !(r > 0)) continue; const id = m[1]+'|'+m[2], e = kg*(1+r/30); if (!hist[id] || e > hist[id].e) hist[id] = { kg, r, e }; } }
    const nb = blockNum() + 1, keep = {};
    for (const k in S.over) if (!/^(hist|ready|nota)\|/.test(k)) keep[k] = S.over[k];
    for (const id in hist) keep['hist|'+id] = { kg: hist[id].kg, r: hist[id].r };
    keep['bloque'] = nb; S.over = keep; S.prog = {}; S.week = 1; S.day = 1;
    persistAllClear(); persistState(); renderAll();
    irA('plan'); $('#plan').scrollIntoView({behavior:'smooth', block:'start'});
  }
  const fmtT = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  const restLeft = () => Math.max(0, Math.ceil((restEnd - Date.now())/1000));
  function drawRest(){ $('#restT').textContent = fmtT(restLeft()); }
  function silentAudio(){
    if (silentEl) return silentEl;
    const n = 8000, buf = new Uint8Array(44 + n), dv = new DataView(buf.buffer), w4 = (o, s) => { for (let i = 0; i < 4; i++) buf[o+i] = s.charCodeAt(i); };
    w4(0,'RIFF'); dv.setUint32(4, 36+n, true); w4(8,'WAVE'); w4(12,'fmt '); dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true); dv.setUint32(24,8000,true); dv.setUint32(28,8000,true); dv.setUint16(32,1,true); dv.setUint16(34,8,true); w4(36,'data'); dv.setUint32(40,n,true); buf.fill(128,44);
    silentEl = new Audio(URL.createObjectURL(new Blob([buf], {type:'audio/wav'}))); silentEl.loop = true; silentEl.volume = 0.02; return silentEl;
  }
  const MS = () => ('mediaSession' in navigator) ? navigator.mediaSession : null;
  function mediaUpdate(){
    const m = MS(); if (!m || !lockOn) return; const left = restLeft();
    try {
      m.metadata = new MediaMetadata({ title: left > 0 ? 'Descanso · '+fmtT(left) : '¡Descanso terminado!', artist: restCtx.name || 'RIR Hipertrofia', album: restCtx.set ? 'Serie '+restCtx.set+(restCtx.n ? ' de '+restCtx.n : '')+' hecha' : 'RIR' });
      m.playbackState = 'playing';
      if (m.setPositionState && restTotal > 0) m.setPositionState({ duration: restTotal, position: Math.min(restTotal, Math.max(0, restTotal-left)), playbackRate: 1 });
    } catch(e){}
  }
  function mediaActions(){
    const m = MS(); if (!m) return; const on = (a, f) => { try { m.setActionHandler(a, f); } catch(e){} };
    on('nexttrack', () => markNextSet()); on('previoustrack', () => addRest(30)); on('pause', () => skipRest()); on('stop', () => skipRest()); on('play', () => addRest(30));
  }
  async function keepAwake(){ try { if (lockOn && navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch(e){} }
  function releaseAwake(){ try { if (wakeLock) wakeLock.release(); } catch(e){} wakeLock = null; }
  function finishRest(){
    clearInterval(restTick); restTick = null; $('#restT').textContent = '¡Listo!';
    try { navigator.vibrate && navigator.vibrate([200,100,200]); } catch(e){}
    mediaUpdate();
    if (lockOn) { try { if ('Notification' in window && Notification.permission === 'granted') notifyRest('Descanso terminado', { body: restCtx.name ? 'A la siguiente serie de '+restCtx.name : 'A la siguiente serie', tag:'forja-rest', icon:ICON, vibrate:[200,100,200] }); } catch(e){} }
    setTimeout(() => { if (restLeft() <= 0 && !restTick) { $('#restBar').hidden = true; try { silentEl && silentEl.pause(); } catch(e){} releaseAwake(); } }, 5000);
  }
  function startRest(sec, name, set, n){
    restCtx = { name, set, n }; restTotal = sec; restEnd = Date.now() + sec*1000; $('#restBar').hidden = false; drawRest(); clearInterval(restTick);
    if (lockOn) { try { silentAudio().play().catch(() => {}); } catch(e){} mediaActions(); keepAwake(); }
    mediaUpdate();
    restTick = setInterval(() => { if (restLeft() <= 0) finishRest(); else { drawRest(); mediaUpdate(); } }, 500);
  }
  function addRest(sec){ if ($('#restBar').hidden) return; if (!restTick) { startRest(sec, restCtx.name, restCtx.set, restCtx.n); return; } restEnd += sec*1000; restTotal += sec; drawRest(); mediaUpdate(); }
  function skipRest(){ clearInterval(restTick); restTick = null; restEnd = 0; $('#restBar').hidden = true; try { silentEl && silentEl.pause(); } catch(e){} releaseAwake(); try { const m = MS(); if (m) m.playbackState = 'none'; } catch(e){} }
  function markNextSet(){
    const w = S.week, d = PLAN[S.day-1]; if (!d) return;
    for (const x of exFor(w, d)) for (let j = 0; j < x.n; j++) {
      const v = dato(w, d.n, x, j);
      if (!v.ok && !(typeof serieEnChoque === 'function' && serieEnChoque(w, key(d.n, x.i, j)))) {
        const prev = j > 0 ? dato(w, d.n, x, j-1) : {};
        registrar(w, d.n, x, j, { ok:true, kg: v.kg || prev.kg || '', r: v.r || prev.r || '' });
        renderSession(); refreshCounts(); startRest(parseRest(x.rest), x.name, j+1, x.n); return;
      }
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (restTick) drawRest(); if (lockOn && restTick) keepAwake(); } });
  $('#restSkip').addEventListener('click', skipRest);
  $('#restAdd').addEventListener('click', () => addRest(30));
  function drawLockBtn(){ const b = $('#btnLock'); if (!b) return; b.setAttribute('aria-pressed', String(lockOn)); b.textContent = 'Pantalla de bloqueo: ' + (lockOn ? 'activada' : 'apagada'); }
  $('#btnLock').addEventListener('click', async () => {
    lockOn = !lockOn; try { localStorage.setItem('forja-lock', lockOn ? '1' : '0'); } catch(e){}
    drawLockBtn();
    if (lockOn) { try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch(e){} try { const a = silentAudio(); await a.play(); a.pause(); } catch(e){} mediaActions(); }
    else { try { silentEl && silentEl.pause(); } catch(e){} releaseAwake(); }
    drawLockBtn();
  });
  drawLockBtn();
  $('#btnPrint').addEventListener('click', () => { try { window.print(); } catch(e){} });
  function exSpark(dn, X){
    const pts = []; let best = null;
    for (let w = 1; w <= 6; w++) { let mx = 0; Object.keys(wk(w)).forEach(k => { const p = k.split('|'); if (+p[0]===dn && +p[1]===X.i) { const v = wk(w)[k]; if (v && v.ok && mia(v, X)) { const kg = parseFloat(String(v.kg).replace(',','.'))||0; if (kg > mx) mx = kg; if (kg && (!best || kg > best.kg)) best = { kg, r: v.r, w }; } } }); pts.push(mx); }
    if (!best) return null;
    const box = el('div','spark'); box.append(el('span',null,'Tu mejor serie: '+fmtKg(best.kg)+' kg × '+(best.r||'?')+' · semana '+best.w));
    const mxv = Math.max(...pts), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 120 28'); svg.setAttribute('width','120'); svg.setAttribute('height','28'); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Kilos máximos por semana: '+pts.map((v,k)=>'S'+(k+1)+' '+v).join(', '));
    pts.forEach((v,k) => { const h = mxv ? Math.max(2, v/mxv*24) : 2, r = document.createElementNS(ns,'rect'); r.setAttribute('x', k*20+3); r.setAttribute('y', 26-h); r.setAttribute('width', 14); r.setAttribute('height', h); r.setAttribute('rx', 2); r.setAttribute('fill', v ? 'var(--done)' : 'var(--line)'); svg.append(r); });
    box.append(svg); return box;
  }
  function refreshCounts(){ HC = null; renderNext(); renderHero(); renderWeeks(); renderDays(); renderProgress();
    const d = PLAN[S.day-1]; const cards = document.querySelectorAll('#exList .ex');
    exFor(S.week, d).forEach((x,idx) => { let ok = true; for (let j=0;j<x.n;j++){ if (!dato(S.week, d.n, x, j).ok) ok=false; } if (cards[idx]) cards[idx].classList.toggle('complete', ok); });
    updateHead(); drawSessSum(); renderApp();
  }

  // ---------- entrenador: interfaz del motor (tools/motor-ui.js, la inserta build.py en la plantilla) ----------
  const prefs = () => S.over['motor'] || {};
  const nivelAct = () => prefs().nivel || (CUSTOM && CUSTOM.nivel) || 'intermedio';
  const memDolor = new Set();   // molestias marcadas sin autorización para guardarlas: solo duran esta visita
  const conDolor = id => memDolor.has(id) || (RECUP && !!S.over['dolor|'+id]);
  const respuestasRec = () => Object.keys(S.over).filter(k => k.startsWith('rec|')).reduce((o, k) => { o[k.slice(4)] = S.over[k]; return o; }, {});
  const nombreEj = (id, entradasDeEj) => entradasDeEj.map(e => e.n).find(Boolean) || (MOTOR.porId(id) || {}).nombre || 'Ejercicio';
  const cansadoHoy = () => { const r = RECUP && S.over['rec|'+hoyISO()]; return !!r && MOTOR.recuperacion({ hoy: hoyISO(), checkins: { [hoyISO()]: r }, historial: {} }).nivel === 'baja'; };
  window.forjaInforme = () => MOTOR.informe({ hoy: hoyISO(), historial: histTodo(), nivel: nivelAct(), dias: prefs().dias || PLAN.length, checkins: respuestasRec(), conSalud: RECUP });

  // Lo que necesita el coach (app PHP): la rutina en pantalla y aplicar un cambio ya confirmado
  const forjaEj = c => { const d = PLAN.find(x => x.n === c.d), x = d && c.i < d.ex.length && exFor(S.week, d).find(y => y.i === c.i); return x && x.id === c.ej ? d : null; };
  window.forjaRutina = () => ({ semana: S.week, dias: PLAN.map(d => ({ d: d.n, nombre: d.t, ej: exFor(S.week, d).filter(x => x.i < d.ex.length).map(x => { const o = S.over[d.n+'|'+x.i] || {};
    return { i: x.i, id: x.id, nombre: x.name, series: parseInt(o.n || d.ex[x.i][2], 10) || 1, reps: String(o.reps || d.ex[x.i][3]), rir: String(x.rir), alt: x.alt || '—', cambiado: !!o.swap }; }) })) });
  window.forjaPuede = c => !!forjaEj(c);
  window.forjaAplicar = c => { const d = forjaEj(c); if (!d) return false; ajustarEj(d, c.i, c.patch); return true; };

  function boton(texto, cls, fn){ const b = el('button', cls, texto); b.type = 'button'; b.addEventListener('click', () => fn(b)); return b; }
  function avisoCuenta(texto){ const p = el('p','tnote', texto+' '); const a = el('a',null,'Autorizar en mi cuenta'); a.href = 'cuenta.php#recuperacion'; p.append(a); return p; }

  // Sugerencia de carga de un ejercicio: se calcula con sesiones anteriores, se explica y la persona decide
  function calculoSugerencia(d, w, X){
    const hoy = MOTOR.entradas(huecos(w).filter(h => h.d === d.n));
    const pasadas = porEj(X.id).filter(e => !Object.keys(hoy).some(k => hoy[k] === e || (hoy[k].ej === e.ej && hoy[k].f === e.f && hoy[k].d === e.d && hoy[k].w === e.w && hoy[k].b === e.b)));
    const dolor = conDolor(X.id), cansado = readyOf(w, d.n) === 'mal' || cansadoHoy();
    const R = MOTOR.recomendar({ nombre: X.name, entradas: pasadas, reps: X.reps, rir: X.rir, series: X.n, nivel: nivelAct(), bloque: blockNum(), anterior: S.over['hist|'+d.n+'|'+X.i] || null, dolor, cansado, descarga: isDeload(w) });
    return { R, pasadas, dolor };
  }
  function sugerencia(d, w, X){
    const { R, pasadas, dolor } = calculoSugerencia(d, w, X);
    const orden = pasadas.slice().sort((a, b) => String(a.f||'').localeCompare(String(b.f||'')) || a.b - b.b || a.w - b.w), ult = orden[orden.length-1];
    const base = ult ? (ult.f || 'A'+ult.b+'.'+ult.w)+'#'+ult.d+'#'+ult.s.length : 'sin';
    let dec = S.over['dec|'+X.id]; if (!dec || dec.base !== base || dec.b !== blockNum()) dec = null;
    const asistida = MOTOR.ejercicio(X.name).carga === 'asistida', kg = R.kg > 0 ? kgTxt(R.kg)+' kg' : '';
    const titulos = { subir: asistida ? 'Menos ayuda: '+kg : 'Sube a '+kg, mantener: kg ? 'Mantén '+kg : 'Suma repeticiones', bajar: asistida ? 'Más ayuda: '+kg : 'Baja a '+kg,
      estimar: 'Prueba con '+kg, descarga: kg ? 'Descarga: '+kg : 'Descarga', sin_datos: 'Todavía sin sugerencia', sin_carga: 'Sin carga sugerida', parar: 'No hagas este ejercicio hoy' };
    const nodo = el('div','sug'); nodo.dataset.accion = R.accion; nodo.setAttribute('role','group'); nodo.setAttribute('aria-label','Sugerencia para '+X.name);
    nodo.append(el('b',null,titulos[R.accion]), el('p',null,R.motivo));
    const est = R.accion === 'parar' ? null : MOTOR.estancamiento(pasadas);
    if (est && est.estado === 'estancado') nodo.append(el('p','sug-est', est.consejo));
    if (R.detalle.length) { const det = el('details'); det.append(el('summary',null,'Cómo se calculó')); const ul = el('ul'); R.detalle.forEach(t => ul.append(el('li',null,t)));
      ul.append(el('li',null,'Confianza '+R.confianza+': depende de cuántas sesiones hay y de que estén bien anotadas.')); det.append(ul); nodo.append(det); }

    const decidible = R.kg > 0 && ['subir','mantener','bajar','estimar','descarga'].includes(R.accion);
    if (decidible) {
      const guardar = (a, v) => { S.over['dec|'+X.id] = { a, kg: v, base, b: blockNum() }; persistPlan(); renderSession(); };
      if (dec) nodo.append(el('p','sug-dec', dec.a === 'si' ? 'Aceptaste '+kgTxt(dec.kg)+' kg.' : dec.a === 'no' ? 'Rechazada: el peso lo decides tú.' : 'Elegiste '+kgTxt(dec.kg)+' kg.'));
      const fila = el('div','sug-act');
      if (!dec || dec.a === 'no') fila.append(boton('Aceptar '+kg, 'btn gold', () => guardar('si', R.kg)));
      fila.append(boton('Cambiar', 'btn', () => { fila.replaceChildren(); const l = el('label'); l.append(el('span',null,'Tu peso (kg)')); const inp = el('input'); inp.inputMode = 'decimal'; inp.value = kgTxt(dec && dec.kg ? dec.kg : R.kg); l.append(inp);
        const msg = el('p','tnote'); msg.setAttribute('role','status');
        fila.append(l, boton('Guardar', 'btn gold', () => { const v = MOTOR.serie({ kg: inp.value, r: 1 }, 'externa'); if (!v) { msg.textContent = 'Escribe un peso entre 0 y 500 kg.'; return; } guardar('mod', v[0]); }), msg); inp.focus(); }));
      if (!dec) fila.append(boton('Rechazar', 'link', () => guardar('no', null)));
      nodo.append(fila);
    }
    // molestia: aviso y parada, nunca un diagnóstico
    if (dolor && !RECUP) nodo.append(avisoCuenta('Este aviso no se guarda al salir sin tu autorización.'));
    const molestia = boton(dolor ? 'Ya no me molesta' : 'Me molesta este ejercicio', 'link sug-dolor', () => {
      if (dolor) { memDolor.delete(X.id); delete S.over['dolor|'+X.id]; if (RECUP) persistPlan(); }
      else { memDolor.add(X.id); if (RECUP) { S.over['dolor|'+X.id] = hoyISO(); persistPlan(); } }
      renderSession(); });
    nodo.append(molestia);
    if (window.FORJA_COACH && X.i < d.ex.length && !['parar','sin_carga'].includes(R.accion)) nodo.append(boton('Que el coach me lo explique', 'link', () => { if (window.forjaCoach) window.forjaCoach.explicar(d.n, X.i, R); }));

    // Lo que se ve en los campos (nunca se escribe solo): una subida solo aparece si la aceptas
    let placeholder = '', ayuda = '';
    if (!dolor) {
      if (dec && dec.kg > 0) { placeholder = 'meta '+kgTxt(dec.kg); ayuda = 'El peso que decidiste para esta sesión.'; }
      else if (!dec && R.kg > 0 && ['mantener','estimar','descarga','bajar'].includes(R.accion)) { placeholder = 'prueba '+kgTxt(R.kg); ayuda = R.motivo; }
    }
    return { nodo, placeholder, ayuda };
  }

  // Sueño, agujetas y cansancio: opcional; solo informa y frena subidas
  let recAbierto = false;
  function bloqueRecup(){
    const det = el('details','rec'); det.open = recAbierto; det.addEventListener('toggle', () => { recAbierto = det.open; });
    det.append(el('summary',null,'Sueño, agujetas y cansancio (opcional)'));
    if (!RECUP) { det.append(avisoCuenta('Para guardar estas respuestas necesitamos tu autorización.')); return det; }
    const hoy = S.over['rec|'+hoyISO()] || {};
    [['s','Sueño',[['bien','Dormí bien'],['regular','Regular'],['mal','Dormí mal']]], ['g','Agujetas',[['no','Ninguna'],['algo','Algunas'],['mucho','Muchas']]], ['c','Cansancio',[['bajo','Bajo'],['medio','Medio'],['alto','Alto']]]].forEach(([k, titulo, ops]) => {
      const g = el('div','rec-g'); g.setAttribute('role','group'); g.setAttribute('aria-label', titulo); g.append(el('span',null,titulo));
      ops.forEach(([v, l]) => { const b = boton(l, 'chip', () => { const n = Object.assign({}, S.over['rec|'+hoyISO()] || {}); if (n[k] === v) delete n[k]; else n[k] = v;
          if (Object.keys(n).length) S.over['rec|'+hoyISO()] = n; else delete S.over['rec|'+hoyISO()];
          const viejas = Object.keys(S.over).filter(x => x.startsWith('rec|')).sort().slice(0, -30); viejas.forEach(x => delete S.over[x]);
          recAbierto = true; persistPlan(); renderSession(); renderMotor(); });
        b.setAttribute('aria-pressed', String(hoy[k] === v)); g.append(b); });
      det.append(g);
    });
    det.append(el('p','tnote', MOTOR.AVISO_RECUPERACION));
    return det;
  }

  // Equipo disponible: avisa y ofrece otro ejercicio del mismo músculo
  function bloqueEquipo(d, X, setOv){
    const equipo = prefs().equipo, puesto = (S.over[d.n+'|'+X.i] || {}).nombre;
    if (puesto) { const b = el('div','sug-eq'); b.append(el('span',null,'Cambiaste este ejercicio por tu equipo disponible.'), boton('Volver al del plan', 'link', () => setOv({ nombre: '' }))); return b; }
    if (!equipo || MOTOR.disponible(X.name, equipo)) return null;
    const falta = MOTOR.EQUIPOS[MOTOR.ejercicio(X.name).equipo], otro = MOTOR.sustituto(X.name, X.mus, equipo, d.ex.map(x => x[0]));
    const box = el('div','sug-eq'); box.append(el('span',null,'No marcaste «'+falta+'» entre tu equipo.'));
    if (otro) box.append(boton('Usar '+otro, 'btn', () => setOv({ nombre: otro }))); else box.append(el('span',null,'No hay un sustituto claro en el catálogo: sáltalo o revisa tu equipo.'));
    return box;
  }
  function adaptarEquipo(r){
    const equipo = prefs().equipo; if (!equipo || !r || !r.dias) return;
    r.dias.forEach(d => (d.ejercicios || []).forEach(x => { if (MOTOR.disponible(x.nombre, equipo)) return; const usados = d.ejercicios.map(y => y.nombre), otro = MOTOR.sustituto(x.nombre, x.musculo, equipo, usados);
      if (otro) { x.alternativa = MOTOR.sustituto(x.nombre, x.musculo, equipo, usados.concat(otro)) || x.nombre; x.nombre = otro; } }));
  }

  // Panel de progreso: descarga, constancia, recuperación, estancamiento, historial y ajustes
  let mtSel = '', mtAjustes = false;
  const fechaCorta = f => f ? f.slice(8,10)+'/'+f.slice(5,7) : '';
  function panel(id, titulo){ const p = el('div','panel mt-p'); if (id) p.id = id; p.append(el('h3',null,titulo)); return p; }
  function renderMotor(){
    usarAjustes();
    const box = $('#motorPanel'); if (!box) return; box.replaceChildren();
    const todo = histTodo(), hoy = hoyISO(), pr = prefs(), nivel = nivelAct(), lista = Object.values(todo);

    const rech = S.over['dec|descarga'];
    const ds = MOTOR.descarga({ hoy, historial: todo, checkins: RECUP ? respuestasRec() : {}, nivel, yaEnDescarga: isDeload(S.week), rechazada: rech && rech.f });
    if (ds.recomendar) {
      const p = panel('mtDescarga', 'Quizá te convenga descargar'); const ul = el('ul'); ds.motivos.forEach(m => ul.append(el('li',null,m)));
      const fila = el('div','sug-act');
      fila.append(boton('Ir a la semana de descarga', 'btn gold', () => { const s = SEM.find(x => isDeload(x[0])); if (!s) return; S.week = s[0]; persistState(); renderAll(); irA('plan'); $('#plan').scrollIntoView({behavior:'smooth', block:'start'}); }),
        boton('Ahora no', 'btn', () => { S.over['dec|descarga'] = { f: hoy }; persistPlan(); renderMotor(); }));
      p.append(el('p',null,ds.texto), ul, fila); box.append(p);
    }

    const dias = pr.dias || PLAN.length, ad = MOTOR.adherencia(todo, { hoy, dias }), c = panel('mtConstancia', 'Tu constancia');
    const sem = el('div','mt-sem'); ad.semanas.forEach(x => { const s = el('div'); s.append(el('b',null,x.dias+'/'+dias), el('span',null,'sem. del '+fechaCorta(x.desde))); sem.append(s); });
    c.append(sem, el('p',null, ad.porcentaje === null ? 'Cuando marques series aparecerá aquí cuántos días entrenas.' : 'Has hecho el '+ad.porcentaje+' % de los días previstos y llevas '+ad.racha+(ad.racha === 1 ? ' semana seguida' : ' semanas seguidas')+' entrenando.'),
      el('p','tnote','Cuenta los días con al menos una serie marcada en las últimas 4 semanas.'));
    box.append(c);

    const rec = MOTOR.recuperacion({ hoy, historial: todo, checkins: RECUP ? respuestasRec() : {} }), r = panel('mtRecup', 'Recuperación estimada');
    r.append(el('p','mt-nivel', { buena:'Buena', media:'Media', baja:'Baja', sin_datos:'Sin datos suficientes' }[rec.nivel]));
    if (rec.senales.length) { const ul = el('ul'); rec.senales.forEach(t => ul.append(el('li',null,t))); r.append(ul); }
    r.append(el('p','tnote', rec.aviso)); box.append(r);

    const por = {}; lista.forEach(e => (por[e.ej] = por[e.ej] || []).push(e));
    const nombres = {}; Object.keys(por).forEach(id => { nombres[id] = nombreEj(id, por[id]); });
    const ids = Object.keys(por).sort((a, b) => nombres[a].localeCompare(nombres[b]));
    const est = panel('mtEstanca', 'Estancamiento'), parados = ids.map(id => [nombres[id], MOTOR.estancamiento(por[id])]).filter(([, x]) => x.estado === 'estancado');
    if (parados.length) { const ul = el('ul'); parados.forEach(([n, x]) => { const li = el('li'); li.append(el('b',null,n+': '), document.createTextNode(x.consejo)); ul.append(li); }); est.append(ul); }
    else est.append(el('p',null,'Ningún ejercicio estancado. Se revisa cuando hay al menos 4 sesiones con el mismo rango de repeticiones.'));
    box.append(est);

    if (ids.length) {
      if (!por[mtSel]) mtSel = ids[0];
      const h = panel('mtHist', 'Historial por ejercicio'), l = el('label','mt-sel'); l.append(el('span',null,'Ejercicio'));
      const s = el('select'); s.id = 'mtEj'; ids.forEach(id => { const o = el('option',null,nombres[id]); o.value = id; if (id === mtSel) o.selected = true; s.append(o); });
      s.addEventListener('change', () => { mtSel = s.value; renderMotor(); $('#mtEj').focus(); }); l.append(s); h.append(l);
      const ses = por[mtSel].slice().sort((a, b) => String(b.f||'').localeCompare(String(a.f||'')) || b.b - a.b || b.w - a.w), recs = MOTOR.records(por[mtSel]), actuales = vivas();
      const ul = el('ul','mt-ses'); ul.id = 'mtSesiones';
      ses.slice(0, 30).forEach(e => {
        const clave = Object.keys(todo).find(k => todo[k] === e), li = el('li'), mejor = Math.max(...e.s.map(x => e1rm(x[0], x[1])));
        li.append(el('b',null, e.f ? e.f.slice(8,10)+'/'+e.f.slice(5,7)+'/'+e.f.slice(0,4) : 'Sin fecha · semana '+e.w), el('span',null, e.s.map(x => (x[0] ? kgTxt(x[0])+' kg × ' : '')+x[1]+(x[2] === null || x[2] === undefined ? '' : ' (RIR '+x[2]+')')).join(' · ')));
        li.append(el('small',null, (mejor ? '1RM estimado '+fmtKg(mejor)+' kg' : 'Sin peso')+(recs.some(x => x.f === e.f && x.w === e.w && x.b === e.b) ? ' · récord' : '')+(e.dl ? ' · descarga' : '')));
        if (!actuales[clave]) li.append(boton('Quitar', 'link', b => { if (b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez para confirmar'; return; } delete S.hist[clave]; histPoner({ [clave]: null }); renderProgress(); }));
        ul.append(li);
      });
      h.append(ul, el('p','tnote', MOTOR.AVISO_E1RM)); box.append(h);
    }

    const a = panel('mtPrefs', 'Ajustes del entrenador'), det = el('details'); det.open = mtAjustes; det.addEventListener('toggle', () => { mtAjustes = det.open; });
    det.append(el('summary',null,'Experiencia, días disponibles y equipo'));
    const sel = (etiqueta, ops, v) => { const l = el('label','mt-sel'); l.append(el('span',null,etiqueta)); const s = el('select'); ops.forEach(([val, t]) => { const o = el('option',null,t); o.value = val; if (String(v) === String(val)) o.selected = true; s.append(o); }); l.append(s); det.append(l); return s; };
    const sn = sel('Experiencia', [['principiante','Principiante'],['intermedio','Intermedio'],['avanzado','Avanzado']], nivel);
    const sd = sel('Días que puedes entrenar', [2,3,4,5,6].map(n => [n, n+' días']), dias);
    const fs = el('fieldset','mt-eq'); fs.append(el('legend',null,'Equipo disponible (el peso corporal siempre cuenta)'));
    const checks = Object.entries(MOTOR.EQUIPOS).map(([k, t]) => { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.value = k; i.checked = !pr.equipo || pr.equipo.includes(k); l.append(i, document.createTextNode(' '+t)); fs.append(l); return i; });
    det.append(fs, boton('Guardar ajustes', 'btn gold', () => { const eq = checks.filter(i => i.checked).map(i => i.value);
      S.over['motor'] = { nivel: sn.value, dias: +sd.value }; if (eq.length < checks.length) S.over['motor'].equipo = eq; persistPlan(); renderAll(); }));
    a.append(det);
    if (PLAN.length > dias) { const p = el('p',null,'Tu plan tiene '+PLAN.length+' días y puedes entrenar '+dias+'. '); const g = el('a',null,'Genera una rutina de menos días'); g.href = '#generador'; p.append(g); a.append(p); }
    box.append(a);
  }
  // Los ajustes preseleccionan el generador una vez al cargarlos o cambiarlos; después manda lo que elijas allí
  let ajustesPuestos = '';
  function usarAjustes(){
    const p = prefs(), firma = JSON.stringify(p); if (!p.nivel || firma === ajustesPuestos) return;
    ajustesPuestos = firma;
    G.nivel = p.nivel; if (p.dias >= 3 && p.dias <= 6) G.dias = p.dias;
    document.querySelectorAll('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(G[seg.dataset.k]) === b.dataset.v))));
  }

  // ---------- aplicación (tools/app-ui.js, la inserta build.py en la plantilla): vistas, inicio, modo enfocado, biblioteca, calendario y recomendaciones ----------
  const pref = k => { try { return localStorage.getItem(k); } catch(e) { return null; } };
  const ponPref = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch(e) {} };
  const nodo = (tag, cls, ...hijos) => { const n = el(tag, cls); n.append(...hijos.filter(x => x != null && x !== false)); return n; };
  const enlace = (texto, href, cls) => { const a = el('a', cls, texto); a.href = href; return a; };
  const insignia = (t, cls) => el('span', 'insignia' + (cls ? ' ' + cls : ''), t);
  const vacio_ = (titulo, texto, ...acciones) => nodo('div', 'estado vacio', el('b', null, titulo), el('p', null, texto), ...acciones);
  const fechaLarga = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day:'numeric', month:'long' });
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  const seriesTxt = e => e.s.map(x => fmtKg(x[0]) + ' × ' + x[1] + (x[2] != null ? ' (RIR ' + x[2] + ')' : '')).join(' · ');

  // ----- vistas -----
  const VISTAS = { hoy:['hoy'], plan:['plan'], progreso:['progreso','metas','calendario','recomendaciones'], coach:['coach','generador'], biblioteca:['biblioteca'],
    herramientas:['herramientas'], perfil:['perfil'], aprender:['inicio','rir','tecnicas','metodo','tips'], mas:['mas'] };
  // En la barra inferior, lo que no tiene botón propio cuelga de «Más»
  const EN_BARRA = { hoy:'hoy', plan:'plan', progreso:'progreso', coach:'coach' };
  const unaPagina = () => pref('ui-vista-completa') === '1';
  const idBloque = e => e.id || (e.classList.contains('hero-bg') ? 'inicio' : e.classList.contains('rirg') ? 'rir' : e.classList.contains('strip') ? 'inicio' : '');
  const vistaDe = id => { if (!id) return 'hoy'; for (const v in VISTAS) if (v === id || VISTAS[v].includes(id)) return v;
    const e = document.getElementById(id), sec = e && e.closest('main > *'); return sec ? vistaDe(idBloque(sec)) : 'hoy'; };
  let vista = 'hoy';
  const DE_VISTA = new Set(Object.values(VISTAS).flat());
  function aplicarVista(id){
    vista = vistaDe(id);
    const todo = unaPagina();
    document.body.classList.toggle('con-vistas', !todo); document.body.dataset.vista = vista;
    [...($('main') || document.body).children].forEach(e => { const b = idBloque(e); if (b) e.classList.toggle('fuera', !todo && DE_VISTA.has(b) && !VISTAS[vista].includes(b)); });
    const marcado = EN_BARRA[vista] || 'mas';
    document.querySelectorAll('.barra-inf a').forEach(a => { if (a.dataset.v === marcado) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.querySelectorAll('.nav ul a[href^="#"]').forEach(a => { if (vistaDe(a.getAttribute('href').slice(1)) === vista && !todo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (vista === 'biblioteca') pintarBiblioteca();
  }
  function mostrar(id, conFoco){
    if (enfoqueActivo() && vistaDe(id) !== 'plan') salirEnfoque(false);
    aplicarVista(id);
    const e = document.getElementById(id), primero = VISTAS[vista][0];
    if (unaPagina()) { if (e) e.scrollIntoView(); return; }
    if (e && id !== primero) e.scrollIntoView(); else window.scrollTo(0, 0);
    if (conFoco && e) { const h = e.querySelector('h2, h1') || e; h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  /** Cambia de vista desde el código (antes de hacer scroll dentro de ella). */
  function irA(id){ if (location.hash !== '#' + id) { try { history.pushState(null, '', '#' + id); } catch(e) {} } aplicarVista(id); }
  window.forjaIrA = irA;
  const ICONOS = { hoy:'M4 11 12 4l8 7v9h-5v-6H9v6H4z', plan:'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12', progreso:'M4 20V11M10 20V4M16 20v-7M22 20H2',
    coach:'M4 5h16v11H10l-5 4v-4H4z', mas:'M5 12h.01M12 12h.01M19 12h.01' };
  function montarBarra(){
    const nav = el('nav', 'barra-inf'); nav.setAttribute('aria-label', 'Navegación inferior');
    const coach = () => window.FORJA_COACH ? 'coach' : 'generador';
    [['hoy','Hoy','hoy'],['plan','Entrenar','plan'],['progreso','Progreso','progreso'],['coach','Coach',coach()],['mas','Más','mas']].forEach(([v, t, id]) => {
      const a = enlace('', '#' + id); a.dataset.v = v;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONOS[v]); svg.append(p);
      a.append(svg, el('span', null, t)); nav.append(a);
    });
    document.body.append(nav);
  }
  function montarSinRed(){
    const b = el('p'); b.id = 'sinRed'; b.setAttribute('role', 'status'); b.hidden = true;
    const poner = () => { b.hidden = navigator.onLine !== false; b.textContent = window.FORJA_CSRF ? 'Sin conexión. Puedes seguir anotando: se guarda en este dispositivo y se enviará al volver.' : 'Sin conexión. La app sigue funcionando en este dispositivo.'; };
    window.addEventListener('online', poner); window.addEventListener('offline', poner); document.body.append(b); poner();
  }

  // ----- hoy -----
  const hayMarcas = () => Object.keys(histTodo()).length > 0 || Object.values(S.prog).some(w => Object.values(w || {}).some(v => v && v.ok));
  function pasosInicio(){
    return [['Responde el cuestionario', !!CUSTOM || pref('ui-quiz') === '1', '#perfil', 'Calcula tu nivel y arma tu rutina.'],
      ['Revisa tu plan', pref('ui-plan') === '1', '#plan', 'Seis semanas; cada día empieza con calentamiento.'],
      ['Marca tu primera serie', hayMarcas(), '#plan', 'Anota kilos y repeticiones y pulsa el círculo.']];
  }
  function tarjetaInicio(){
    const pasos = pasosInicio();
    if (pref('ui-onb') === 'no' || pasos.every(p => p[1])) return null;
    const ol = el('ol');
    pasos.forEach(([t, hecho, href, d]) => { const li = el('li', hecho ? 'hecho' : ''); li.append(enlace(t, href), el('span', null, hecho ? 'Hecho' : d)); ol.append(li); });
    return nodo('article', 'tarjeta onb', el('h3', null, 'Primeros pasos'), ol, boton('Ocultar', 'link', () => { ponPref('ui-onb', 'no'); renderHoy(); }));
  }
  const BLOQUES_HOY = [];   // otras piezas de la app (constancia, metas…) añaden aquí sus tarjetas
  function renderHoy(){
    const box = $('#hoyBody'); if (!box) return;
    const w = S.week, hoy = hoyISO();
    $('#hoyFecha').textContent = new Date(hoy + 'T12:00:00').toLocaleDateString('es-ES', { weekday:'long', day:'numeric', month:'long' }) + ' · Semana ' + w + ' de 6 · ' + SEM[w-1][1];
    box.replaceChildren();
    const d = nextDay(w), card = el('article', 'tarjeta hoy-card');
    if (d) {
      const s = dayStats(w, d.n), ex = exFor(w, d);
      card.append(el('p', 'eyebrow', s.done ? 'Entrenamiento en curso' : 'Tu entrenamiento de hoy'), el('h3', null, 'Día ' + d.n + ' · ' + d.t), ...(d.s ? [el('p', 'hoy-sub', d.s)] : []),
        el('p', 'hoy-meta', [plural(ex.length, 'ejercicio', 'ejercicios'), s.done + ' de ' + s.tot + ' series', d.dur].filter(Boolean).join(' · ')));
      const barra = el('div', 'barra'); const i = el('i'); i.style.width = (s.tot ? s.done / s.tot * 100 : 0) + '%'; barra.append(i); barra.setAttribute('aria-hidden', 'true');
      const ul = el('ol', 'hoy-ej'); ex.forEach(x => ul.append(nodo('li', null, el('span', null, x.name), el('b', 'cifra', x.n + ' × ' + x.reps))));
      card.append(barra, ul, nodo('div', 'acciones', boton(s.done ? 'Continuar entrenamiento' : 'Empezar entrenamiento', 'btn gold', b => abrirEnfoque(d.n, b)), boton('Ver la sesión completa', 'btn', () => { S.day = d.n; persistState(); renderDays(); renderSession(); mostrarId('plan'); })));
    } else {
      card.append(el('p', 'eyebrow', 'Semana ' + w), el('h3', null, 'Semana completada'), el('p', null, 'Ya hiciste todas las sesiones. Hoy toca descansar: el músculo crece entre entrenamientos.'));
      if (w < 6) card.append(nodo('div', 'acciones', boton('Ir a la semana ' + (w + 1), 'btn gold', () => { S.week = w + 1; S.day = 1; persistState(); renderAll(); })));
    }
    box.append(card);
    const bienvenida = tarjetaInicio(); if (bienvenida) box.append(bienvenida);
    BLOQUES_HOY.forEach(f => { const n = f(); if (n) box.append(n); });
    const n = recomendaciones().filter(r => r.R.accion !== 'mantener').length;
    box.append(nodo('nav', 'atajos', enlace(n ? plural(n, 'recomendación', 'recomendaciones') : 'Recomendaciones', '#recomendaciones'), enlace('Calendario', '#calendario'), enlace('Ejercicios', '#biblioteca')));
  }
  const mostrarId = id => { irA(id); mostrar(id, true); };

  // ----- modo enfocado: las mismas tarjetas de la sesión, de una en una -----
  let enfK = 0, enfOrigen = null;
  function enfoqueActivo(){ return document.body.classList.contains('enfoque'); }
  const tarjetas = () => [...document.querySelectorAll('#exList > .wu, #exList > .ex')];
  function abrirEnfoque(dia, origen){
    if (dia) S.day = dia; persistState(); renderDays(); renderSession(); irA('plan'); enfOrigen = origen;
    const c = tarjetas(), pendiente = c.findIndex((x, i) => i > 0 && !x.classList.contains('complete'));
    const s = dayStats(S.week, PLAN[S.day-1].n); enfK = s.done && pendiente > 0 ? pendiente : 0;
    document.body.classList.add('enfoque'); pintarEnfoque(); window.scrollTo(0, 0); $('#enfTitulo').focus();
  }
  function salirEnfoque(devolverFoco){
    document.body.classList.remove('enfoque'); $('#enfBarra').hidden = true; $('#enfRapido').hidden = true; renderHoy();
    if (devolverFoco !== false) { const o = enfOrigen && enfOrigen.isConnected ? enfOrigen : document.querySelector('#sessHead'); if (o) { if (!o.matches('button, a')) o.setAttribute('tabindex', '-1'); mostrar(o.closest('#hoy') ? 'hoy' : 'plan'); irA(o.closest('#hoy') ? 'hoy' : 'plan'); o.focus(); } }
  }
  function moverEnfoque(n){ const c = tarjetas(); enfK = Math.max(0, Math.min(c.length - 1, enfK + n)); pintarEnfoque(); window.scrollTo(0, 0); }
  function filaActiva(){ const c = tarjetas()[enfK], t = c && c.querySelector('.set .tick[aria-pressed="false"]'); return t ? t.closest('.set') : null; }
  const campos = fila => { const i = [...fila.querySelectorAll('input')]; return { kg: i[0], r: i[1] }; };
  const escribir = (inp, v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
  const delHueco = inp => { const m = String(inp.placeholder || '').match(/(?:antes|meta|prueba)\s*(\d+(?:[.,]\d+)?)/); return m ? m[1] : ''; };
  /** Lo de la serie anterior de este ejercicio; si es la primera, lo de la semana pasada o el peso que aceptaste. */
  function anterior(fila){
    for (let p = fila.previousElementSibling; p; p = p.previousElementSibling) if (p.classList.contains('set')) { const c = campos(p); if (c.kg.value || c.r.value) return { kg: c.kg.value, r: c.r.value }; }
    const c = campos(fila); return { kg: delHueco(c.kg), r: delHueco(c.r) };
  }
  function ajustar(cual, paso){
    const f = filaActiva(); if (!f) return; const inp = campos(f)[cual];
    const base = kgNum(inp.value) || kgNum(anterior(f)[cual]) || 0, v = Math.max(0, base + paso);
    escribir(inp, cual === 'kg' ? kgTxt(v) : String(Math.round(v)));
  }
  function repetir(){ const f = filaActiva(); if (!f) return; const a = anterior(f), c = campos(f); if (a.kg) escribir(c.kg, a.kg); if (a.r) escribir(c.r, a.r); }
  function serieHecha(){ const f = filaActiva(); if (!f) return; const c = campos(f); if (!c.kg.value && !c.r.value) repetir(); f.querySelector('.tick').click(); pintarEnfoque(); }
  function montarEnfoque(){
    const conNombre = (texto, nombre, cls, fn) => { const b = boton(texto, cls, fn); b.setAttribute('aria-label', nombre); return b; };
    const arriba = el('div'); arriba.id = 'enfBarra'; arriba.hidden = true;
    const titulo = el('p'); titulo.id = 'enfTitulo'; titulo.tabIndex = -1; titulo.setAttribute('aria-live', 'polite');
    arriba.append(conNombre('Salir', 'Salir del modo enfocado', 'btn', () => salirEnfoque()), titulo,
      nodo('div', 'enf-nav', conNombre('‹', 'Anterior', 'btn', () => moverEnfoque(-1)), conNombre('›', 'Siguiente ejercicio', 'btn', () => moverEnfoque(1))));
    const abajo = el('div'); abajo.id = 'enfRapido'; abajo.hidden = true; abajo.setAttribute('role', 'group'); abajo.setAttribute('aria-label', 'Registro rápido');
    abajo.append(nodo('div', 'enf-pasos', conNombre('− 2,5 kg', 'Bajar 2,5 kilos', 'btn', () => ajustar('kg', -2.5)), conNombre('+ 2,5 kg', 'Subir 2,5 kilos', 'btn', () => ajustar('kg', 2.5)),
      conNombre('− 1 rep', 'Una repetición menos', 'btn', () => ajustar('r', -1)), conNombre('+ 1 rep', 'Una repetición más', 'btn', () => ajustar('r', 1))),
      nodo('div', 'enf-ok', boton('Como la anterior', 'btn', repetir), boton('Serie hecha', 'btn gold', serieHecha)));
    document.body.append(arriba, abajo);
    document.addEventListener('keydown', e => {
      if (!enfoqueActivo() || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') salirEnfoque(); else if (e.key === 'ArrowRight') moverEnfoque(1); else if (e.key === 'ArrowLeft') moverEnfoque(-1); else return;
      e.preventDefault();
    });
  }
  function pintarEnfoque(){
    if (!enfoqueActivo()) return;
    const c = tarjetas(); if (!c.length) return; enfK = Math.min(enfK, c.length - 1);
    c.forEach((x, i) => x.classList.toggle('enf-actual', i === enfK));
    const t = c[enfK], esEj = t.classList.contains('ex');
    const ultimo = enfK === c.length - 1, hecho = t.classList.contains('complete');
    $('#enfTitulo').textContent = esEj ? 'Ejercicio ' + enfK + ' de ' + (c.length - 1) : 'Calentamiento';
    $('#enfBarra').hidden = false; $('#enfRapido').hidden = !esEj;
    const f = filaActiva(); document.querySelectorAll('#enfRapido button').forEach(b => { b.disabled = !f; });
    $('#enfBarra [aria-label="Anterior"]').disabled = enfK === 0;
    const sig = $('#enfBarra [aria-label="Siguiente ejercicio"]'); sig.disabled = ultimo; sig.classList.toggle('gold', hecho && !ultimo);
    const sum = $('#sessSum'); if (sum) sum.classList.toggle('enf-fin', !sum.hidden);
  }

  // ----- gráfica de una sola serie (fuerza estimada) -----
  function grafica(puntos, titulo){
    const NS = 'http://www.w3.org/2000/svg', mk = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
    const W = 560, H = 200, pl = 46, pr = 14, pt = 18, pb = 26;
    const vs = puntos.map(p => p.v), min = Math.min(...vs), max = Math.max(...vs), margen = Math.max((max - min) * 0.15, max * 0.04, 1);
    const lo = Math.max(0, Math.floor(min - margen)), hi = Math.ceil(max + margen);
    const X = i => pl + (puntos.length === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (puntos.length - 1)), Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo || 1));
    const svg = mk('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': titulo + ': de ' + fmtKg(vs[0]) + ' a ' + fmtKg(vs[vs.length-1]) + ' kg en ' + plural(puntos.length, 'sesión', 'sesiones') });
    for (let g = 0; g <= 3; g++) { const v = lo + (hi - lo) * g / 3; svg.append(mk('line', { class: 'gr-guia', x1: pl, x2: W - pr, y1: Y(v), y2: Y(v) })); const t = mk('text', { class: 'gr-eje', x: pl - 8, y: Y(v) + 4, 'text-anchor': 'end' }); t.textContent = fmtKg(Math.round(v)); svg.append(t); }
    svg.append(mk('polyline', { class: 'gr-linea', points: puntos.map((p, i) => X(i) + ',' + Y(p.v)).join(' ') }));
    puntos.forEach((p, i) => { const c = mk('circle', { class: 'gr-punto', cx: X(i), cy: Y(p.v), r: 4.5 }); const tt = mk('title', {}); tt.textContent = fechaLarga(p.f) + ': ' + fmtKg(p.v) + ' kg'; c.append(tt); svg.append(c); });
    [[0, 'start'], [puntos.length - 1, 'end']].forEach(([i, a]) => { if (i === 0 && puntos.length === 1) return; const t = mk('text', { class: 'gr-eje', x: X(i), y: H - 6, 'text-anchor': a }); t.textContent = fechaCorta(puntos[i].f); svg.append(t); });
    const ult = mk('text', { class: 'gr-valor', x: X(puntos.length - 1), y: Y(vs[vs.length-1]) - 10, 'text-anchor': 'end' }); ult.textContent = fmtKg(vs[vs.length-1]) + ' kg'; svg.append(ult);
    const tip = el('div', 'gr-tip'); tip.hidden = true;
    const caja = nodo('figure', 'gr', el('figcaption', null, titulo), svg, tip);
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; let i = 0; puntos.forEach((p, k) => { if (Math.abs(X(k) - x) < Math.abs(X(i) - x)) i = k; });
      tip.textContent = fechaLarga(puntos[i].f) + ' · ' + fmtKg(puntos[i].v) + ' kg'; tip.hidden = false; tip.style.left = Math.min(Math.max(X(i) / W * 100, 14), 86) + '%'; });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    return caja;
  }
  /** Sesiones de un ejercicio, de la más antigua a la más reciente, y su 1RM estimado. */
  const sesionesDe = id => porEj(id).filter(e => e.f && e.s && e.s.length).sort((a, b) => a.f.localeCompare(b.f) || a.b - b.b || a.w - b.w);
  const puntosFuerza = lista => lista.map(e => ({ f: e.f, v: Math.round(Math.max(...e.s.map(x => e1rm(x[0], x[1]))) * 10) / 10 })).filter(p => p.v > 0);
  function bloqueFuerza(id, nombre){
    if ((MOTOR.porId(id) || {}).carga === 'asistida') return el('p', 'tnote', 'En ejercicios asistidos no se estima la fuerza máxima: menos ayuda es progreso.');
    const p = puntosFuerza(sesionesDe(id));
    if (p.length < 2) return el('p', 'tnote', 'La gráfica de fuerza aparece cuando haya al menos dos sesiones con peso.');
    return nodo('div', null, grafica(p, 'Fuerza estimada (1RM) · ' + nombre), el('p', 'tnote', MOTOR.AVISO_E1RM));
  }

  let fzSel = '';
  function renderFuerza(){
    const box = $('#fuerza'); if (!box) return; box.replaceChildren();
    const ids = [...new Set(Object.values(histTodo()).map(e => e.ej))].filter(id => puntosFuerza(sesionesDe(id)).length);
    if (!ids.length) return;
    if (!ids.includes(fzSel)) fzSel = ids.sort((a, b) => sesionesDe(b).length - sesionesDe(a).length)[0];
    const nombre = id => (sesionesDe(id).map(e => e.n).filter(Boolean).pop()) || (MOTOR.porId(id) || {}).nombre || 'Ejercicio';
    const s = el('select'); ids.forEach(id => { const o = el('option', null, nombre(id)); o.value = id; o.selected = id === fzSel; s.append(o); });
    s.addEventListener('change', () => { fzSel = s.value; renderFuerza(); });
    box.append(nodo('article', 'tarjeta fz', nodo('label', 'campo', el('span', null, 'Evolución de la fuerza'), s), bloqueFuerza(fzSel, nombre(fzSel))));
  }

  // ----- biblioteca -----
  const EQUIPO_TXT = Object.assign({ corporal: 'Peso corporal' }, MOTOR.EQUIPOS), TIPO_TXT = { c: 'Compuesto', a: 'Accesorio', i: 'Aislamiento' };
  const bib = { q: '', m: '', e: '', t: '', sel: '', n: 10, montada: false };
  const grupoEj = x => MOTOR.gruposDe(x.musculo)[0] || '';
  function pintarBiblioteca(){
    const box = $('#bibBody'); if (!box) return;
    if (!bib.montada) {
      bib.montada = true;
      const campo = (texto, control) => nodo('label', 'campo', el('span', null, texto), control);
      const q = el('input'); q.type = 'search'; q.placeholder = 'Nombre del ejercicio'; q.addEventListener('input', () => { bib.q = q.value; pintarLista(); });
      const sel = (opciones, clave) => { const s = el('select'); [['', 'Todos']].concat(opciones).forEach(([v, t]) => { const o = el('option', null, t); o.value = v; s.append(o); }); s.addEventListener('change', () => { bib[clave] = s.value; pintarLista(); }); return s; };
      const musculos = [...new Set(MOTOR.CATALOGO.map(grupoEj).filter(Boolean))].map(k => [k, MUS_LABEL[k]]).sort((a, b) => a[1].localeCompare(b[1], 'es'));
      const equipos = [...new Set(MOTOR.CATALOGO.map(x => x.equipo).filter(Boolean))].map(k => [k, EQUIPO_TXT[k] || k]);
      const cuenta = el('p', 'tnote'); cuenta.id = 'bibCuenta'; cuenta.setAttribute('role', 'status');
      const ficha = el('div'); ficha.id = 'bibFicha';
      const lista = el('ul'); lista.id = 'bibLista';
      const nada = vacio_('Sin resultados', 'Prueba con otra palabra o quita algún filtro.'); nada.id = 'bibNada';
      box.append(nodo('div', 'bib-filtros', campo('Buscar', q), campo('Músculo', sel(musculos, 'm')), campo('Equipo', sel(equipos, 'e')), campo('Tipo', sel(Object.entries(TIPO_TXT), 't'))), ficha, cuenta, lista, nada);
    }
    pintarLista(); pintarFicha();
  }
  function pintarLista(){
    const q = MOTOR.norm(bib.q);
    const res = MOTOR.CATALOGO.filter(x => (!bib.m || grupoEj(x) === bib.m) && (!bib.e || x.equipo === bib.e) && (!bib.t || x.tipo === bib.t) && (!q || MOTOR.norm([x.nombre].concat(x.alias || [], x.musculo).join(' ')).includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    $('#bibCuenta').textContent = plural(res.length, 'ejercicio', 'ejercicios'); $('#bibNada').hidden = !!res.length;
    const ul = $('#bibLista'); ul.replaceChildren();
    res.forEach(x => { const b = boton('', 'bib-ej', () => { bib.sel = x.id; bib.n = 10; pintarFicha(); $('#bibFicha').scrollIntoView({ block: 'start' }); const h = $('#bibFicha h3'); if (h) h.focus({ preventScroll: true }); });
      b.append(el('b', null, x.nombre), el('span', null, [x.musculo, EQUIPO_TXT[x.equipo]].filter(Boolean).join(' · '))); ul.append(nodo('li', null, b)); });
  }
  function pintarFicha(){
    const box = $('#bibFicha'); if (!box) return; box.replaceChildren();
    const x = bib.sel && MOTOR.porId(bib.sel); if (!x) return;
    const h = el('h3', null, x.nombre); h.tabIndex = -1;
    const card = el('article', 'tarjeta bib-ficha');
    card.append(nodo('div', 'bib-cab', h, boton('Cerrar ficha', 'link', () => { bib.sel = ''; pintarFicha(); })),
      nodo('div', 'chips', insignia(x.musculo), x.equipo && insignia(EQUIPO_TXT[x.equipo]), x.tipo && insignia(TIPO_TXT[x.tipo])));
    if ((x.indirectos || []).length) card.append(el('p', null, 'También trabaja: ' + x.indirectos.map(k => MUS_LABEL[k]).join(', ').toLowerCase() + '.'));
    const dias = PLAN.filter(d => exFor(S.week, d).some(y => y.id === x.id)).map(d => 'día ' + d.n);
    card.append(el('p', 'tnote', dias.length ? 'Está en tu plan: ' + dias.join(', ') + '.' : 'No está en tu plan de esta semana.'));
    const claves = el('ul', 'claves'); cuesFor(x.nombre).forEach(c => claves.append(el('li', null, c)));
    const v = enlace('Ver técnica en video ↗', 'https://www.youtube.com/results?search_query=' + encodeURIComponent(x.nombre + ' técnica correcta ejecución'), 'vid'); v.target = '_blank'; v.rel = 'noopener noreferrer';
    card.append(el('h4', null, 'Claves de ejecución'), claves, v);
    const ses = sesionesDe(x.id).reverse();
    card.append(el('h4', null, 'Tu historial'));
    if (!ses.length) card.append(vacio_('Aún no lo has registrado', 'Cuando marques series de este ejercicio verás aquí cada sesión y tu progreso.'));
    else {
      card.append(bloqueFuerza(x.id, x.nombre));
      const tabla = el('table'), tb = el('tbody'); tabla.innerHTML = '<thead><tr><th scope="col">Fecha</th><th scope="col">Series (kg × repeticiones)</th></tr></thead>';
      ses.slice(0, bib.n).forEach(e => tb.append(nodo('tr', null, el('td', null, fechaLarga(e.f) + (e.dl ? ' · descarga' : '')), el('td', 'num', seriesTxt(e))))); tabla.append(tb);
      card.append(nodo('div', 'tbl', tabla));
      if (ses.length > bib.n) card.append(boton('Ver más sesiones (' + (ses.length - bib.n) + ')', 'btn', () => { bib.n += 20; pintarFicha(); }));
    }
    box.append(card);
  }

  // ----- calendario -----
  let calMes = '', calDia = '';
  function entrenosPorFecha(){ const m = {}; Object.values(histTodo()).forEach(e => { if (e.f && e.s && e.s.length) (m[e.f] = m[e.f] || []).push(e); }); return m; }
  function renderCalendario(){
    const box = $('#calBody'); if (!box) return; box.replaceChildren();
    const hoy = hoyISO(), fechas = entrenosPorFecha();
    if (!calMes) calMes = hoy.slice(0, 7);
    const [y, mes] = calMes.split('-').map(Number), primero = new Date(Date.UTC(y, mes - 1, 1)), n = new Date(Date.UTC(y, mes, 0)).getUTCDate();
    const mover = k => { const d = new Date(Date.UTC(y, mes - 1 + k, 1)); calMes = d.toISOString().slice(0, 7); calDia = ''; renderCalendario(); };
    const ir = el('input'); ir.type = 'month'; ir.value = calMes; ir.setAttribute('aria-label', 'Ir al mes'); ir.addEventListener('change', () => { if (/^\d{4}-\d{2}$/.test(ir.value)) { calMes = ir.value; calDia = ''; renderCalendario(); } });
    const nombreMes = primero.toLocaleDateString('es-ES', { month:'long', year:'numeric', timeZone:'UTC' });
    const nav = (t, l, k) => { const b = boton(t, 'btn', () => mover(k)); b.setAttribute('aria-label', l); return b; };
    const h = el('h3', 'cal-mes', nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1)); h.setAttribute('aria-live', 'polite');
    const del = Object.keys(fechas).filter(f => f.startsWith(calMes));
    box.append(nodo('div', 'cal-cab', nav('‹', 'Mes anterior', -1), h, nav('›', 'Mes siguiente', 1), ir), el('p', 'tnote', del.length ? plural(del.length, 'día entrenado', 'días entrenados') + ' este mes.' : 'Ningún entrenamiento registrado este mes.'));
    const grid = el('div', 'cal-grid');
    ['lun','mar','mié','jue','vie','sáb','dom'].forEach(d => { const s = el('span', 'cal-sem', d); s.setAttribute('aria-hidden', 'true'); grid.append(s); });
    for (let i = 0; i < (primero.getUTCDay() + 6) % 7; i++) grid.append(el('span'));
    for (let d = 1; d <= n; d++) {
      const f = calMes + '-' + String(d).padStart(2, '0'), e = fechas[f];
      if (!e) { grid.append(el('span', 'cal-d' + (f === hoy ? ' hoy' : ''), String(d))); continue; }
      const total = e.reduce((a, x) => a + x.s.length, 0);
      const b = boton('', 'cal-d con n' + (total >= 18 ? 3 : total >= 9 ? 2 : 1) + (f === hoy ? ' hoy' : ''), () => { calDia = calDia === f ? '' : f; renderCalendario(); const s = document.querySelector('.cal-d[aria-pressed="true"]'); if (s) s.focus(); });
      b.append(el('span', null, String(d)), el('small', null, String(total)));
      b.setAttribute('aria-label', fechaLarga(f) + ': ' + plural(e.length, 'ejercicio', 'ejercicios') + ', ' + plural(total, 'serie', 'series')); b.setAttribute('aria-pressed', String(calDia === f)); grid.append(b);
    }
    box.append(grid);
    if (calDia && fechas[calDia]) {
      const ul = el('ul'); fechas[calDia].forEach(e => ul.append(nodo('li', null, el('b', null, e.n || (MOTOR.porId(e.ej) || {}).nombre || 'Ejercicio'), el('span', null, seriesTxt(e)))));
      box.append(nodo('div', 'tarjeta cal-det', el('h4', null, fechaLarga(calDia)), ul));
    }
  }

  // ----- recomendaciones -----
  const ORDEN_REC = { parar:0, bajar:1, subir:2, descarga:3, estimar:4, mantener:5 };
  const TITULO_REC = { subir:'Toca subir', bajar:'Toca bajar', mantener:'Mantén', estimar:'Peso de partida', descarga:'Descarga', parar:'No lo hagas hoy' };
  function recomendaciones(){
    const w = S.week, out = [], vistos = new Set();
    PLAN.forEach(d => exFor(w, d).forEach(X => {
      if (vistos.has(X.id) || !porEj(X.id).length) return; vistos.add(X.id);
      const c = calculoSugerencia(d, w, X);
      if (!(c.R.accion in ORDEN_REC)) return;
      out.push({ d, X, R: c.R, estancado: c.R.accion !== 'parar' && MOTOR.estancamiento(c.pasadas).estado === 'estancado' });
    }));
    return out.sort((a, b) => ORDEN_REC[a.R.accion] - ORDEN_REC[b.R.accion]);
  }
  function renderRecomendaciones(){
    const box = $('#recBody'); if (!box) return; box.replaceChildren();
    const lista = recomendaciones();
    if (!lista.length) { box.append(vacio_('Todavía no hay recomendaciones', 'Marca las series de una sesión con sus kilos y repeticiones. A partir de ahí la app te dirá cuándo subir, mantener o bajar, y por qué.', enlace('Ir al entrenamiento', '#plan', 'btn gold'))); return; }
    box.append(el('p', 'tnote', 'Son sugerencias calculadas con lo que anotaste en la semana ' + S.week + '. Ningún peso cambia sin que lo aceptes.'));
    lista.forEach(({ d, X, R, estancado }) => {
      const card = el('article', 'tarjeta rec-item');
      card.append(nodo('div', 'chips', insignia(TITULO_REC[R.accion] + (R.kg > 0 ? ' · ' + kgTxt(R.kg) + ' kg' : ''), R.accion === 'subir' ? 'activa' : ''), estancado && insignia('Estancado'), insignia('Día ' + d.n)),
        el('h3', null, X.name), el('p', null, R.motivo),
        boton('Ver en el entrenamiento', 'btn', () => { S.day = d.n; persistState(); renderDays(); renderSession(); irA('plan'); const c = document.querySelectorAll('#exList .ex')[exFor(S.week, d).findIndex(y => y.i === X.i)]; if (c) c.scrollIntoView(); }));
      box.append(card);
    });
  }

  // ----- más -----
  function renderMas(){
    const box = $('#masBody'); if (!box) return; box.replaceChildren();
    const item = (t, href, d) => { const a = enlace('', href, 'mas-item'); a.setAttribute('aria-label', t); a.append(el('b', null, t), el('span', null, d)); return nodo('li', null, a); };
    const ul = el('ul', 'mas-lista');
    ul.append(item('Cuestionario', '#perfil', 'Tu nivel, tu estrategia y tu rutina'), item('Ejercicios', '#biblioteca', 'Biblioteca con claves e historial'), item('Calendario', '#calendario', 'Los días que entrenaste'), item('Metas y logros', '#metas', 'Tu meta semanal, marcas y recordatorios'),
      item('Recomendaciones', '#recomendaciones', 'Qué cargar la próxima vez'), item('Herramientas', '#herramientas', 'Peso, calorías, 1RM y discos'), item('Técnicas y método', '#tecnicas', 'RIR, técnicas y consejos'));
    if (window.FORJA_CSRF) ul.append(item('Cuenta y suscripción', 'cuenta.php', 'Tus datos, plan y permisos'), item('Cerrar sesión', 'salir.php?c=' + encodeURIComponent(window.FORJA_CSRF), 'Borra los datos de este dispositivo'));
    const chk = el('input'); chk.type = 'checkbox'; chk.checked = unaPagina();
    chk.addEventListener('change', () => { ponPref('ui-vista-completa', chk.checked ? '1' : null); aplicarVista('mas'); });
    const tema = boton('Cambiar entre claro y oscuro', 'btn', () => { const b = $('#themeBtn'); if (b) b.click(); });
    box.append(ul, nodo('article', 'tarjeta mas-pref', el('h3', null, 'Preferencias'), nodo('label', 'mas-chk', chk, el('span', null, 'Ver todo en una sola página')), tema, el('p', 'tnote', 'Se guardan solo en este dispositivo.')));
  }

  function renderApp(){
    if (vista === 'plan' && !unaPagina()) ponPref('ui-plan', '1');
    renderCalendario(); renderRecomendaciones(); renderMetas(); renderHoy(); renderFuerza(); if (vista === 'biblioteca') pintarBiblioteca();
    pintarEnfoque();
  }
  function iniciarApp(){
    montarBarra(); montarSinRed(); montarEnfoque(); renderMas();
    window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (id === 'main') return; mostrar(id, true); if (vista === 'plan') ponPref('ui-plan', '1'); if (vista === 'hoy') renderHoy(); });
    window.addEventListener('popstate', () => { mostrar(location.hash.slice(1), false); });
    const id = location.hash.slice(1); aplicarVista(id); if (id && !unaPagina()) mostrar(id, false);
  }
  // Con los scripts ya ejecutados (coach.js añade su sección después de app.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarApp); else setTimeout(iniciarApp, 0);
  // ---------- constancia y metas (tools/retencion-ui.js). Las reglas viven en tools/motor.js ----------
  const METAS_FZ = 5;
  const metaSemanal = () => MOTOR.metaDias((S.over['meta'] || {}).d, prefs().dias || PLAN.length);
  const DIAS_SEM = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  const hoyIso = () => (new Date(hoyISO() + 'T12:00:00').getDay() + 6) % 7 + 1;
  function guardarAjuste(k, v){ if (v == null) delete S.over[k]; else S.over[k] = v; persistPlan(); }

  function tarjetaSemana(){
    const h = histTodo(), hoy = hoyISO(), meta = metaSemanal();
    const [antes, esta] = MOTOR.semanasNaturales(h, { hoy, n: 2 }), r = MOTOR.racha(h, { hoy, meta }), seguidos = MOTOR.diasSeguidos(h, hoy);
    const card = el('article', 'tarjeta semana');
    const puntos = el('div', 'puntos'); puntos.setAttribute('aria-hidden', 'true'); for (let i = 0; i < meta; i++) puntos.append(el('i', i < esta.dias ? 'hecho' : ''));
    card.append(el('h3', null, 'Tu semana'), el('p', 'cifra-semana', esta.dias + ' de ' + meta + ' entrenamientos'), puntos);
    if (esta.series) card.append(el('p', 'tnote', plural(esta.series, 'serie', 'series') + ' · ' + fmt(esta.kilos) + ' kg movidos'));
    card.append(el('p', 'tnote', 'Racha: ' + plural(r.actual, 'semana cumplida', 'semanas cumplidas') + (antes.dias ? ' · La semana pasada: ' + plural(antes.dias, 'entrenamiento', 'entrenamientos') : '')));
    const marcas = MOTOR.recordsNuevos(h).filter(x => x.f && x.f >= esta.desde).length;
    if (marcas) card.append(el('p', 'semana-pr', plural(marcas, 'récord', 'récords') + ' esta semana'));
    if (seguidos >= 6) card.append(el('p', 'semana-descanso', 'Llevas ' + seguidos + ' días seguidos. Un descanso ayuda a recuperar y no corta tu racha.'));
    else if (esta.dias >= meta) card.append(el('p', 'tnote', 'Meta de la semana cumplida. Descansar también cuenta.'));
    card.append(enlace('Metas y logros', '#metas', 'link'));
    return card;
  }
  function tarjetaAviso(){
    const a = S.over['aviso'], hoy = hoyISO();
    if (!a || !(a.d || []).includes(hoyIso()) || Object.values(histTodo()).some(e => e.f === hoy)) return null;
    return nodo('article', 'tarjeta aviso-hoy', el('p', null, 'Hoy te propusiste entrenar (' + a.h + '). Si tu cuerpo pide descanso, no pasa nada.'));
  }
  BLOQUES_HOY.push(tarjetaAviso, tarjetaSemana);

  // ----- aviso de récord: discreto, una vez por ejercicio y día -----
  const celebrados = new Set();
  function celebrar(w, X, serie){
    const kg = kgNum(serie.kg), r = parseInt(serie.r, 10), hoy = hoyISO();
    if (!(kg >= 0) || !(r > 0) || isDeload(w) || celebrados.has(hoy + '|' + X.id)) return;
    if (!MOTOR.nuevoRecord(porEj(X.id).filter(e => e.f !== hoy), X.id, X.name, kg, r)) return;
    celebrados.add(hoy + '|' + X.id);
    let box = $('#recordAviso');
    if (!box) { box = el('div'); box.id = 'recordAviso'; box.setAttribute('role', 'status'); document.body.append(box); }
    const cerrar = boton('✕', 'btn', () => { box.hidden = true; }); cerrar.setAttribute('aria-label', 'Cerrar aviso');
    box.replaceChildren(nodo('p', null, el('b', null, 'Nuevo récord'), el('span', null, X.name + ': ' + fmtKg(kg) + ' kg × ' + r)), cerrar); box.hidden = false;
    clearTimeout(box._t); box._t = setTimeout(() => { box.hidden = true; }, 8000);
  }

  // ----- metas y logros -----
  function renderMetas(){
    const box = $('#metasBody'); if (!box || box.contains(document.activeElement) && document.activeElement.matches('input')) return;
    box.replaceChildren();
    const h = histTodo(), hoy = hoyISO(), meta = metaSemanal();
    const campo = (texto, control) => nodo('label', 'campo', el('span', null, texto), control);

    const sel = el('select'); for (let i = 1; i <= 6; i++) { const o = el('option', null, plural(i, 'día', 'días')); o.value = i; o.selected = i === meta; sel.append(o); }
    sel.addEventListener('change', () => { guardarAjuste('meta', { d: +sel.value }); renderApp(); });
    const semanas = MOTOR.semanasNaturales(h, { hoy, n: 8 }), tope = Math.max(meta, ...semanas.map(s => s.dias), 1);
    const barras = el('ul', 'adh'); barras.style.setProperty('--meta', (meta / tope * 100) + '%');
    semanas.forEach(s => { const li = el('li'), i = el('i'); i.style.height = (s.dias / tope * 100) + '%';
      li.append(el('b', null, String(s.dias)), nodo('span', 'adh-col', i), el('small', null, fechaCorta(s.desde)));
      li.setAttribute('aria-label', 'Semana del ' + fechaLarga(s.desde) + ': ' + plural(s.dias, 'entrenamiento', 'entrenamientos')); barras.append(li); });
    box.append(nodo('article', 'tarjeta', el('h3', null, 'Meta semanal'), campo('Entrenamientos por semana', sel),
      el('p', 'tnote', 'Elige lo que puedas sostener y deja al menos un día libre. La línea marca tu meta.'), barras));

    const fuerza = el('article', 'tarjeta'); fuerza.append(el('h3', null, 'Metas de peso'));
    const metas = Object.keys(S.over).filter(k => k.startsWith('metaf|')).sort();
    const nombreDe = id => (porEj(id).map(e => e.n).filter(Boolean).pop()) || (MOTOR.porId(id) || {}).nombre || 'Ejercicio';
    metas.forEach(k => {
      const id = k.slice(6), objetivo = +S.over[k].kg, mejor = Math.max(0, ...porEj(id).filter(e => !e.dl).flatMap(e => (e.s || []).map(x => x[0])));
      const pct = Math.min(100, Math.round(mejor / objetivo * 100)), barra = el('div', 'barra'), i = el('i'); i.style.width = pct + '%'; barra.append(i);
      barra.setAttribute('role', 'progressbar'); barra.setAttribute('aria-valuemin', '0'); barra.setAttribute('aria-valuemax', '100'); barra.setAttribute('aria-valuenow', String(pct)); barra.setAttribute('aria-label', 'Avance en ' + nombreDe(id));
      const q = boton('Quitar', 'link', () => { guardarAjuste(k, null); renderApp(); }); q.setAttribute('aria-label', 'Quitar la meta de ' + nombreDe(id));
      fuerza.append(nodo('div', 'meta-item', el('b', null, nombreDe(id)), el('span', 'tnote', fmtKg(mejor) + ' de ' + fmtKg(objetivo) + ' kg' + (mejor >= objetivo ? ' · conseguida' : '')), barra, q));
    });
    if (metas.length < METAS_FZ) {
      const ids = [...new Set(PLAN.flatMap(d => exFor(S.week, d).map(x => x.id)).concat(Object.values(h).map(e => e.ej)))].filter(id => (MOTOR.porId(id) || {}).carga !== 'asistida' && !S.over['metaf|' + id] && id.length <= 32);
      const ej = el('select'); ids.map(id => [id, nombreDe(id)]).sort((a, b) => a[1].localeCompare(b[1], 'es')).forEach(([id, n]) => { const o = el('option', null, n); o.value = id; ej.append(o); });
      const kg = el('input'); kg.inputMode = 'decimal'; kg.autocomplete = 'off';
      const msg = el('p', 'tnote'); msg.setAttribute('role', 'status');
      const add = boton('Añadir meta', 'btn', () => { const v = kgNum(kg.value); if (!(v >= 1 && v <= 500)) { msg.textContent = 'Escribe un peso entre 1 y 500 kg.'; return; } kg.blur(); guardarAjuste('metaf|' + ej.value, { kg: v }); renderApp(); });
      fuerza.append(nodo('div', 'meta-nueva', campo('Ejercicio de la meta', ej), campo('Peso objetivo (kg)', kg), add), msg,
        el('p', 'tnote', 'Sube solo cuando completes las repeticiones con el RIR indicado. No hace falta probar tu máximo.'));
    }
    box.append(fuerza);

    const lista = el('ul', 'logros'); MOTOR.logros(h, { hoy, meta }).forEach(l => {
      lista.append(nodo('li', l.hecho ? 'hecho' : '', el('b', null, l.titulo), el('span', null, l.texto), el('small', null, l.hecho ? 'Conseguido' : l.avance[0] + ' de ' + l.avance[1]))); });
    box.append(nodo('article', 'tarjeta', el('h3', null, 'Logros'), lista));

    const a = S.over['aviso'] || { d: [], h: '18:00' };
    const hora = el('input'); hora.type = 'time'; hora.value = a.h || '18:00';
    const dias = el('div', 'aviso-dias'); dias.setAttribute('role', 'group'); dias.setAttribute('aria-label', 'Días del recordatorio');
    const checks = DIAS_SEM.map((n, i) => { const c = el('input'); c.type = 'checkbox'; c.value = i + 1; c.checked = (a.d || []).includes(i + 1); c.setAttribute('aria-label', n); dias.append(nodo('label', null, c, el('span', null, n.slice(0, 3)))); return c; });
    const elegidos = () => checks.filter(c => c.checked).map(c => +c.value);
    const msg = el('p', 'tnote'); msg.setAttribute('role', 'status');
    const guardar = () => { const d = elegidos(); guardarAjuste('aviso', d.length && /^\d{2}:\d{2}$/.test(hora.value) ? { d, h: hora.value } : null); renderHoy(); };
    checks.forEach(c => c.addEventListener('change', guardar)); hora.addEventListener('change', guardar);
    const bajar = boton('Añadir a mi calendario', 'btn', () => {
      const ics = MOTOR.calendarioIcs({ dias: elegidos(), hora: hora.value, hoy: hoyISO() });
      if (!ics) { msg.textContent = 'Elige al menos un día y una hora.'; return; }
      const link = el('a'); link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); link.download = 'forja-entrenamiento.ics'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      msg.textContent = 'Abre el archivo descargado para añadirlo al calendario de tu teléfono.';
    });
    box.append(nodo('article', 'tarjeta', el('h3', null, 'Recordatorios (opcionales)'), dias, campo('Hora', hora), bajar, msg,
      el('p', 'tnote', 'La app muestra un aviso esos días. Para que suene aunque esté cerrada, añade el archivo a tu calendario; no usamos servicios externos.')));
  }

  // ---------- render: progress ----------
  function renderProgress(){
    const vals = SEM.map(([n]) => weekStats(n).vol), max = Math.max(1, ...vals);
    const W = 600, H = 260, pl = 48, pb = 34, pt = 22, bw = (W-pl-16)/6;
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 '+W+' '+H); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Volumen por semana: '+vals.map((v,i)=>'S'+(i+1)+' '+fmt(v)+' kg').join(', '));
    const mk = (t, a) => { const n = document.createElementNS(ns,t); for (const k in a) n.setAttribute(k,a[k]); return n; };
    const nice = (() => { const raw = max/4, p = Math.pow(10, Math.floor(Math.log10(raw))); const m = raw/p; return (m<=1?1:m<=2?2:m<=5?5:10)*p; })();
    const top = nice*4, y = v => pt + (H-pt-pb) * (1 - v/top);
    for (let g = 0; g <= 4; g++) { const v = nice*g; svg.append(mk('line',{x1:pl,x2:W-8,y1:y(v),y2:y(v),stroke:'var(--line)','stroke-width':1})); const t = mk('text',{x:pl-8,y:y(v)+4,'text-anchor':'end','font-size':11,fill:'#A6A6AE','font-family':'Archivo RIR, sans-serif'}); t.textContent = max<=1 && g>0 ? '' : fmt(v); svg.append(t); }
    vals.forEach((v,i) => {
      const x = pl + 8 + i*bw, bh = Math.max(0, (H-pt-pb) - (y(v)-pt)), col = isDeload(i+1) ? 'var(--p1)' : (i+1===S.week ? 'var(--fg)' : 'var(--line-2)');
      svg.append(mk('rect',{x, y:y(v), width:bw-16, height:Math.max(bh, v>0?2:0), rx:5, fill:col}));
      const lab = mk('text',{x:x+(bw-16)/2,y:H-12,'text-anchor':'middle','font-size':12,fill:'var(--fg)','font-family':'Archivo RIR, sans-serif'}); lab.textContent = 'S'+(i+1); svg.append(lab);
      if (v>0){ const vt = mk('text',{x:x+(bw-16)/2,y:y(v)-6,'text-anchor':'middle','font-size':11,fill:'var(--fg)','font-family':'Archivo RIR, sans-serif'}); vt.textContent = fmt(v); svg.append(vt); }
    });
    $('#chart').replaceChildren(svg);
    if (max <= 1) { const p = el('p','mut','Aún no hay series marcadas. Marca tu primera serie en el plan y aquí aparecerá tu volumen.'); p.style.cssText='font-size:13px;margin-top:10px'; $('#chart').append(p); }

    const heat = $('#heat'); heat.replaceChildren(); heat.append(el('span'));
    PLAN.forEach(d => { const s = el('span',null,'D'+d.n); s.style.textAlign='center'; heat.append(s); });
    SEM.forEach(([n]) => {
      heat.append(el('span',null,'S'+n));
      PLAN.forEach(d => { const s = dayStats(n,d.n), c = el('div','cell'); const full = s.tot && s.done===s.tot; c.style.background = full ? 'var(--done)' : s.done ? 'var(--line-2)' : 'var(--surface-2)'; if (full) c.textContent='✓'; c.title = 'Semana '+n+', día '+d.n+': '+s.done+'/'+s.tot+' series'; heat.append(c); });
    });
    renderWeekSum(); renderPRs(); renderMotor();
  }
  const VOL_RANGE = { principiante:[8,12], intermedio:[12,18], avanzado:[16,22] };
  function renderWeekSum(){
    const box = $('#weekSum'), emp = $('#progEmpty'); if (!box) return; box.replaceChildren(); if (emp) emp.replaceChildren();
    const any = SEM.some(([n]) => weekStats(n).done > 0);
    if (!any && emp) {
      const e = el('div','panel prog-empty'); const tx = el('div');
      tx.append(el('h3',null,'Aquí verás tu progreso desde la primera serie'), el('p','mut','Anota kilos y repeticiones y marca cada serie como hecha. Con eso calculamos tus series por músculo, tu volumen semanal y tus récords de 1RM estimado.'));
      const nd = nextDay(S.week) || PLAN[0], b = el('button','btn gold','Empezar el día '+nd.n+' · '+nd.t); b.type = 'button';
      b.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); });
      e.append(tx, b); emp.append(e);
    }
    const w = S.week, s = weekStats(w), pv = w > 1 ? weekStats(w-1) : null, prs = any ? prsIn(w) : [];
    const head = el('div','ws-head'); const ht = el('div'); ht.append(el('div','eyebrow','Resumen de la semana '+w+' · '+SEM[w-1][1]), el('h3',null, s.done === 0 ? 'Semana sin empezar' : s.done >= s.tot ? 'Semana completa' : 'Llevas '+Math.round(s.done/s.tot*100)+' % de la semana'));
    const nav = el('div','ws-nav'); nav.setAttribute('role','group'); nav.setAttribute('aria-label','Semana del resumen');
    [['‹', w-1, 'Semana anterior'], ['›', w+1, 'Semana siguiente']].forEach(([s2, n, l]) => { const b = el('button','ws-btn',s2); b.type = 'button'; b.setAttribute('aria-label', l); b.disabled = n < 1 || n > 6; b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); const f = document.querySelector('.ws-btn[aria-label="'+l+'"]'); if (f && !f.disabled) f.focus(); }); nav.append(b); });
    head.append(ht, nav); box.append(head);
    const k = el('div','ws-kpis'), dv = pv && pv.vol && s.done >= s.tot ? Math.round((s.vol/pv.vol - 1)*100) : null;
    [[s.done+'/'+s.tot, 'Series hechas'], [s.days+'/'+PLAN.length, 'Días completos'], [fmt(s.vol)+' kg', dv == null ? 'Kilos movidos' : 'Kilos movidos ('+(dv >= 0 ? '+' : '−')+Math.abs(dv)+' % vs. S'+(w-1)+')'], [String(prs.length), prs.length === 1 ? 'Récord nuevo' : 'Récords nuevos']].forEach(([v, l]) => k.append(kbox(v, l)));
    if (any) box.append(k);
    const ms = muscleSets(w), lv = (CUSTOM && VOL_RANGE[CUSTOM.nivel]) ? CUSTOM.nivel : 'intermedio', [lo, hi] = VOL_RANGE[lv];
    const mw = el('div','ws-mus'); mw.append(el('h4',null, any ? 'Series por músculo' : 'Series planeadas por músculo'), el('p','mut','Barra verde: series hechas. Marca vertical: lo planeado. Zona rayada: '+lo+'–'+hi+' series directas por músculo y semana, una referencia orientativa. Las indirectas (músculo que ayuda en el ejercicio) se muestran aparte y no se suman.'));
    const ul = el('ul','mbars');
    ms.forEach(m => { const li = el('li'), top = Math.max(m.plan, hi, 1); const lab = el('span','mb-l',m.label), val = el('span','mb-v',m.done+' de '+m.plan);
      const bar = el('span','mb-bar'); bar.setAttribute('aria-hidden','true'); const f = el('i'); f.style.width = (m.done/top*100)+'%'; const pl = el('em'); pl.style.left = (m.plan/top*100)+'%'; const rg = el('b'); rg.style.left = (lo/top*100)+'%'; rg.style.width = ((hi-lo)/top*100)+'%'; bar.append(rg, f, pl);
      li.append(lab, val, bar); const notas = [m.ind ? '+'+m.ind+' indirectas' : '', m.plan < lo && !isDeload(w) ? 'por debajo de '+lo+' directas: mantenimiento' : ''].filter(Boolean).join(' · '); if (notas) li.append(el('small',null,notas));
      ul.append(li); });
    mw.append(ul); box.append(mw);
    if (prs.length) { const pw = el('div','ws-prs'); pw.append(el('h4',null,'Récords de esta semana')); const u = el('ul'); prs.sort((a, b) => b.gain/b.e - a.gain/a.e); if (prs.length > 4) pw.append(el('p','mut','Los 4 con más mejora de '+prs.length+'.')); prs.slice(0, 4).forEach(p => { const li = el('li'); li.append(el('b',null,p.name), el('span',null,fmtKg(p.kg)+' kg × '+p.r+' · +'+fmtKg(p.gain)+' kg de 1RM estimado')); u.append(li); }); pw.append(u); box.append(pw); }
  }
  function renderPRs(){
    const box = $('#prList'); if (!box) return; box.replaceChildren();
    const list = bestSets(); box.hidden = !list.length; if (!list.length) return;
    box.append(el('div','eyebrow','Récords personales'), el('h3',null,'Tu mejor serie en cada ejercicio'), el('p','mut','De todo tu historial, ordenados por el plan. '+MOTOR.AVISO_E1RM));
    const wrap = el('div','twrap'); wrap.tabIndex = 0; wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Récords personales');
    const tb = el('table','mtbl'), hr = el('tr'); ['Ejercicio','Mejor serie','1RM estimado','Desde tu primera marca'].forEach(h => { const th = el('th',null,h); th.scope = 'col'; hr.append(th); }); tb.append(hr);
    const SHOW = 8; let shown = list.length <= SHOW + 2 ? list.length : SHOW;
    list.forEach((b, n) => { const tr = el('tr'), gain = b.e - b.first; if (n >= shown) { tr.hidden = true; tr.className = 'pr-more'; } const c = el('td'); c.append(el('b',null,b.name), el('small',null,b.mus)); tr.append(c, el('td','num',fmtKg(b.kg)+' kg × '+b.r+' · '+(b.f ? b.f.slice(8,10)+'/'+b.f.slice(5,7) : 'S'+b.w)), el('td','num',fmtKg(b.e)+' kg'), el('td','num'+(gain > 0.05 ? ' up' : ''), gain > 0.05 ? '+'+fmtKg(gain)+' kg ('+Math.round(gain/b.first*100)+' %)' : b.inicial ? 'Primera marca' : '='));
      tb.append(tr); });
    wrap.append(tb); box.append(wrap);
    if (shown < list.length) { const mb = el('button','btn','Ver los '+(list.length - shown)+' ejercicios restantes'); mb.type = 'button'; mb.setAttribute('aria-expanded','false'); mb.style.alignSelf = 'flex-start';
      mb.addEventListener('click', () => { const open = mb.getAttribute('aria-expanded') !== 'true'; tb.querySelectorAll('.pr-more').forEach(r => { r.hidden = !open; }); mb.setAttribute('aria-expanded', String(open)); mb.textContent = open ? 'Ver menos' : 'Ver los '+(list.length - shown)+' ejercicios restantes'; }); box.append(mb); }
  }

  function updTotals(){ let e = 0, s = 0; PLAN.forEach(d => { e += d.ex.length; d.ex.forEach(x => s += (S.over[d.n+'|'+d.ex.indexOf(x)]||{}).n || x[2]); }); const E = document.getElementById('stE'), S2 = document.getElementById('stS'); if (E) E.textContent = e; if (S2) S2.textContent = s; }
  let toolsKey = null;
  // Migra registros guardados con la rutina v1 (claves por posición) a la v2, emparejando por nombre.
  const PLAN_V1 = [["Press inclinado con barra a 30°", "Press plano con mancuernas", "Máquina de press convergente", "Elevaciones laterales en polea", "Press francés con barra Z", "Extensión de tríceps sobre la cabeza en polea"], ["Extensión de cuádriceps (pre-activación)", "Sentadilla libre o hack", "Prensa de piernas, pies bajos", "Sentadilla búlgara", "Curl femoral sentado", "Pantorrilla de pie"], ["Dominadas lastradas", "Remo con barra", "Remo en máquina con apoyo en el pecho", "Pullover en polea", "Face pull", "Curl inclinado con mancuernas", "Curl martillo"], ["Press inclinado con mancuernas a 30°", "Fondos con lastre, torso inclinado", "Cruces en polea de abajo hacia arriba", "Press militar en máquina", "Elevaciones laterales con mancuernas", "Pushdown de tríceps con cuerda"], ["Peso muerto rumano", "Curl femoral acostado", "Hip thrust", "Prensa a una pierna", "Sentadilla en Smith con talones elevados", "Pantorrilla sentado"], ["Remo en T", "Jalón al pecho con agarre neutro", "Remo con mancuerna a una mano", "Pájaros en máquina (reverse peck deck)", "Curl con barra", "Superserie: curl en polea + extensión de tríceps en polea"]];
  const RENAME_V1 = { 'Sentadilla libre o hack':'Sentadilla libre profunda', 'Prensa de piernas, pies bajos':'Prensa de piernas a 45°' };
  // Solo en el guardado local: es el único sitio donde pueden quedar datos del plan antiguo sin marca.
  // En una cuenta (servidor o artifact) no se reasigna nada: hacerlo podía borrar series válidas.
  let origenLocal = false;
  function migratePlan(){
    if (!origenLocal || CUSTOM || S.over['plan|v'] === 2) return;
    const hasData = Object.keys(S.over).some(k => /^\d+\|\d+$/.test(k)) || Object.values(S.prog).some(o => o && Object.keys(o).length);
    S.over['plan|v'] = 2; if (!hasData) { persistPlan(); return; }
    try { localStorage.setItem('rir-antes-migracion', JSON.stringify({ prog: S.prog, over: S.over })); } catch(e){}
    const map = {};
    PLAN_V1.forEach((names, di) => { const day = BASE_PLAN[di]; if (!day) return; names.forEach((nm, i) => { const j = day.ex.findIndex(x => x[0] === (RENAME_V1[nm] || nm)); if (j >= 0) map[(di+1)+'|'+i] = (di+1)+'|'+j; }); });
    for (const w in S.prog) { const o = S.prog[w], n = {}; for (const k in o) { const m = k.match(/^(\d+\|\d+)\|(\d+)$/); if (!m) { n[k] = o[k]; continue; } if (map[m[1]]) n[map[m[1]]+'|'+m[2]] = o[k]; } S.prog[w] = n; }
    const ov = {}; for (const k in S.over) { if (/^\d+\|\d+$/.test(k)) { if (map[k]) ov[map[k]] = S.over[k]; } else ov[k] = S.over[k]; } S.over = ov;
    persistAll();
  }
  function renderAll(){ HC = null; migratePlan(); const tk = SALUD + '|' + S.body.length + '|' + ((S.body[S.body.length-1]||{}).d || '') + (toolTab === 'rm' ? '|' + bestSets().length : ''); if (tk !== toolsKey) { toolsKey = tk; renderTools(); } updTotals(); renderNext(); renderHero(); renderWeeks(); renderDays(); renderSession(); renderProgress(); renderApp(); }

  // ---------- generator ----------
  const POOL = {
    pecho:[['Press inclinado con barra a 30°','Pecho superior','c','Escápulas retraídas; baja la barra a la clavícula con los codos a ~60°.','Smith inclinado'],
           ['Press plano con mancuernas','Pecho medio','c','Pausa de 1 s abajo con el pecho estirado; no choques las mancuernas arriba.','Press plano en máquina'],
           ['Fondos con torso inclinado','Pecho inferior','a','Torso adelante y codos algo abiertos; baja hasta sentir el estiramiento.','Press declinado en máquina'],
           ['Cruces en polea de abajo hacia arriba','Pecho superior','i','Poleas bajas, sube hacia el mentón y aprieta 1 s.','Aperturas inclinadas con mancuerna'],
           ['Aperturas en peck deck','Pecho','i','Codos ligeramente flexionados; abre hasta estirar y junta sin chocar.','Cruces en polea alta'],
           ['Press inclinado con mancuernas a 30°','Pecho superior','a','Baja hasta notar el pecho estirado; codos a 45–60°.','Press inclinado en máquina']],
    espalda:[['Dominadas lastradas','Dorsal ancho','c','Baja con los brazos extendidos; lleva el pecho a la barra deprimiendo escápulas.','Jalón al pecho pesado'],
           ['Remo con barra','Espalda media','c','Torso a ~45°, espalda neutra; tira al ombligo y aprieta 1 s.','Remo en T con apoyo'],
           ['Remo con apoyo en el pecho','Dorsal · romboides','a','Lleva el codo hacia la cadera y deja estirar las escápulas adelante.','Remo sentado en polea'],
           ['Jalón al pecho, agarre neutro','Dorsal ancho','a','Inclínate apenas atrás; codos a las costillas, estira completo arriba.','Dominadas neutras asistidas'],
           ['Pullover en polea','Dorsal (aislado)','i','Brazos casi rectos, cadera atrás; estira arriba y lleva la cuerda a los muslos.','Pullover con mancuerna'],
           ['Remo con mancuerna a una mano','Dorsal · espalda baja del dorsal','a','Deja que el hombro baje para estirar y lleva el codo a la cadera.','Remo unilateral en máquina'],
           ['Jalón unilateral en polea','Dorsal ancho','i','Estira completo arriba y tira con el codo hacia el bolsillo.','Jalón con agarre neutro']],
    hombro:[['Press militar sentado con mancuernas','Deltoides anterior y lateral','c','Respaldo a 80°, antebrazos verticales; baja a la altura de las orejas.','Press de hombro en máquina'],
           ['Elevación lateral en polea a una mano','Deltoides lateral','i','Cable por detrás del cuerpo; sube con el codo hasta la altura del hombro.','Laterales con mancuerna'],
           ['Pájaros en máquina','Deltoides posterior','i','Brazos casi rectos; empuja hacia afuera sin juntar escápulas.','Pájaros con mancuernas'],
           ['Elevaciones laterales con mancuernas','Deltoides lateral','i','Inclínate un poco adelante y lidera con el codo; rest-pause en la última serie.','Laterales en máquina'],
           ['Elevaciones laterales en máquina','Deltoides lateral','i','Hombro pegado al pad; sube con el codo y baja en 3 s.','Laterales en polea']],
    cuadriceps:[['Sentadilla libre profunda','Cuádriceps · glúteo','c','Pirámide: sube el peso en cada serie. Por debajo del paralelo, rodillas siguiendo los pies, abdomen firme.','Sentadilla hack'],
           ['Prensa de piernas a 45°','Cuádriceps','c','Pies bajos a la anchura de la cadera; baja sin despegar la pelvis y para 1 s abajo.','Prensa horizontal'],
           ['Sentadilla hack o péndulo','Cuádriceps (vasto lateral)','a','Pies juntos y bajos para el vasto lateral; espalda pegada al respaldo.','Sentadilla perfecta inversa'],
           ['Sentadilla búlgara','Cuádriceps · glúteo','a','Torso erguido, paso corto; baja vertical con la rodilla por delante del pie.','Zancadas caminando'],
           ['Extensión de cuádriceps','Cuádriceps','i','Aprieta 1 s arriba y baja en 3 s; sin balancear la cadera.','Sissy squat asistida'],
           ['Sentadilla en Smith con talones elevados','Cuádriceps (vasto medial)','a','Talones sobre un disco, torso vertical; baja profundo.','Sentadilla perfecta inversa']],
    femoral:[['Peso muerto rumano','Femoral · glúteo','c','Cadera atrás, barra pegada a las piernas, espalda neutra.','Rumano con mancuernas'],
           ['Curl femoral sentado','Femoral','i','Inclínate adelante para estirar más el femoral; baja en 3 s.','Curl femoral acostado'],
           ['Curl femoral acostado','Femoral','i','Cadera pegada al banco; bajada de 3 s y contracción completa.','Curl femoral sentado'],
           ['Hip thrust','Glúteo mayor','a','Barbilla al pecho, tibias verticales arriba; pausa de 1 s.','Hip thrust en máquina'],
           ['Sentadilla búlgara con torso inclinado','Glúteo · femoral','a','Inclina el torso 30° y baja hasta estirar el glúteo.','Zancada atrás en Smith']],
    biceps:[['Curl inclinado con mancuernas','Bíceps (cabeza larga)','i','Banco a 45–60°, brazos colgando atrás; sin balanceo.','Curl bayesiano en polea'],
           ['Curl bayesiano en polea','Bíceps (cabeza larga)','i','Polea detrás del cuerpo; el brazo empieza estirado atrás.','Curl inclinado con mancuernas'],
           ['Curl con barra Z','Bíceps','i','Codos fijos a los costados; bajada controlada.','Curl en máquina predicador'],
           ['Curl martillo','Braquial · antebrazo','i','Agarre neutro, codos pegados.','Curl martillo en polea']],
    triceps:[['Press francés con barra Z','Tríceps (cabeza larga)','i','Baja la barra por detrás de la cabeza; codos al techo.','Press francés en polea'],
           ['Extensión sobre la cabeza en polea','Tríceps (cabeza larga)','i','Codos junto a las orejas; estiramiento completo atrás.','Extensión con mancuerna'],
           ['Pushdown con cuerda','Tríceps (cabeza lateral)','i','Abre la cuerda abajo y bloquea 1 s; codos fijos.','Pushdown con barra V'],
           ['Fondos en máquina','Tríceps','a','Torso vertical para cargar el tríceps; bloquea arriba.','Press cerrado en Smith']],
    pantorrilla:[['Pantorrilla de pie','Gastrocnemio','i','Pausa de 2 s abajo en estiramiento total; sin rebote.','Pantorrilla en prensa'],
           ['Pantorrilla sentado','Sóleo','i','Rodilla a 90°; pausa de 2 s abajo.','Pantorrilla en prensa']]
  };
  const SPLITS = {
    3:[['Full body A',['cuadriceps','pecho','espalda','hombro','femoral','biceps','triceps']],['Full body B',['femoral','espalda','pecho','cuadriceps','hombro','triceps','pantorrilla']],['Full body C',['cuadriceps','pecho','espalda','hombro','femoral','biceps','pantorrilla']]],
    4:[['Torso A',['pecho','espalda','hombro','biceps','triceps']],['Pierna A',['cuadriceps','femoral','pantorrilla']],['Torso B',['espalda','pecho','hombro','triceps','biceps']],['Pierna B',['femoral','cuadriceps','pantorrilla']]],
    5:[['Empuje',['pecho','hombro','triceps']],['Tirón',['espalda','biceps','hombro']],['Pierna',['cuadriceps','femoral','pantorrilla']],['Torso',['pecho','espalda','hombro','biceps','triceps']],['Pierna y brazos',['femoral','cuadriceps','biceps','triceps']]],
    6:[['Empuje A',['pecho','hombro','triceps']],['Tirón A',['espalda','biceps','hombro']],['Pierna A',['cuadriceps','femoral','pantorrilla']],['Empuje B',['pecho','hombro','triceps']],['Tirón B',['espalda','biceps','hombro']],['Pierna B',['femoral','cuadriceps','pantorrilla']]]
  };
  const SWAP = {
    rodilla:{'Sentadilla libre profunda':['Prensa 45° con rango limitado (hasta 90°)','Cuádriceps','c','Para a 90° de flexión, sin rebote; empuja con todo el pie.','Prensa horizontal'],'Sentadilla búlgara':['Puente de glúteo a una pierna','Glúteo','a','Tibia vertical arriba y pelvis nivelada; pausa de 1 s.','Hip thrust ligero'],'Extensión de cuádriceps':['Extensión de cuádriceps en rango corto','Cuádriceps','i','Solo en el tramo sin dolor (90°→45°), carga ligera, sin bloqueo.','Isométrico en prensa 3×30 s']},
    hombro:{'Press militar sentado con mancuernas':['Press en máquina con agarre neutro','Deltoides anterior','c','Recorrido hasta la barbilla; sin dolor en la parte de adelante del hombro.','Elevación frontal con disco ligera'],'Fondos con torso inclinado':['Press declinado en máquina','Pecho inferior','a','Recorrido controlado, escápulas atrás.','Cruces en polea alta'],'Press inclinado con barra a 30°':['Press inclinado con mancuernas, agarre neutro','Pecho superior','c','Codos a 45°, baja solo hasta donde no moleste.','Press inclinado en máquina']},
    lumbar:{'Remo con barra':['Remo con apoyo en el pecho','Espalda media','c','Pecho apoyado; tira al abdomen sin cargar la zona lumbar.','Remo sentado en polea'],'Peso muerto rumano':['Curl femoral nórdico asistido','Femoral','c','Cadera extendida, baja lento con ayuda de banda.','Curl femoral acostado'],'Sentadilla libre profunda':['Prensa de piernas, pies bajos','Cuádriceps','c','Pelvis pegada al respaldo; no redondees abajo.','Hack en máquina']}
  };
  const PRIO_MAP = { brazos:['biceps','triceps'] };
  const G = { dias:5, nivel:'intermedio' };

  POOL.abs=[['Elevación de piernas colgado','Abdomen','i','Cuelga sin balancear; sube las rodillas curvando la pelvis, no solo las piernas.','Elevación de rodillas en banco'],
    ['Crunch en polea alta','Abdomen','i','Arrodillado, redondea la columna llevando los codos hacia las rodillas; no tires con los brazos.','Crunch en máquina'],
    ['Rueda abdominal','Abdomen','i','Costillas hacia la pelvis y cadera bajo control; llega hasta donde no se hunda la zona lumbar.','Plancha larga']];
  const LEGS = ['cuadriceps','femoral','pantorrilla'];
  const WEAK_MAP = { brazos:['biceps','triceps'] };
  const META = {
    masa:{ label:'Ganar masa', t:'Volumen limpio: superávit pequeño y progresión de cargas cada semana.',
      notas:['Superávit de 250–400 kcal y 2 g de proteína por kilo; sube 0,25–0,5 % de tu peso por semana.'] },
    bajar:{ label:'Bajar de peso', t:'Pierdes grasa sin perder músculo: cargas altas, descansos cortos y cardio suave.',
      notas:['Déficit de 300–500 kcal (más es perder músculo) y proteína de 2–2,2 g por kilo.','Mantén las cargas: si bajan mucho, el déficit es demasiado agresivo.','Camina 8–10 mil pasos y suma 2–3 sesiones de 25 min de cardio suave, lejos de los días de pierna pesada.','Meta realista: perder 0,5–0,75 % de tu peso corporal por semana.'] },
    classic:{ label:'Classic Physique', t:'Proporción estética: hombros anchos, cintura estrecha y piernas completas hasta la pantorrilla.',
      notas:['Classic Physique premia la simetría: hombros anchos, dorsal en V, cintura pequeña y piernas completas hasta las pantorrillas.','Abdomen con crunch y elevación de piernas, sin cargar oblicuos; practica el vacío abdominal en ayunas.','Controla el peso corporal respecto a tu estatura: busca masa limpia, no volumen en cintura.','Practica poses (frontal, lateral, espalda) 5 min al terminar.'] },
    mens:{ label:"Men's Physique", t:'V-taper: hombros, dorsal, pecho superior, brazos y abdomen; piernas a mantenimiento.',
      notas:["Men's Physique se compite en shorts largos que cubren las piernas: se prioriza la parte superior y las piernas quedan a mantenimiento.",'Hombro lateral y dorsal ancho dan la V; pecho superior y brazos completan el torso.','Abdomen con crunch y elevación de piernas; evita lateralizaciones con carga que engrosan la cintura.','Mantén las piernas con una sola sesión pesada de compuestos por día de pierna; no las descuides por salud y simetría.'] }
  };
  const WEAK_LABEL = { pecho:'Pecho', espalda:'Espalda', hombro:'Hombros', brazos:'Brazos', cuadriceps:'Cuádriceps', femoral:'Femoral y glúteo', pantorrilla:'Pantorrillas', abs:'Abdomen' };

  function rx(type, lvl, meta){
    const base = { c:{s:4,r:'6–10',rir:'0–1',t:'3-1-1',d:'3 min'}, a:{s:4,r:'8–12',rir:'0–1',t:'3-1-1',d:'2 min'}, i:{s:4,r:'12–15',rir:'0',t:'2-1-1',d:'60–90 s'} }[type];
    const o = Object.assign({}, base);
    if (lvl==='principiante'){ o.s = type==='i' ? 3 : 3; o.rir = type==='i' ? '1–2' : '2–3'; o.d = type==='c' ? '2,5 min' : type==='a' ? '2 min' : '60 s'; }
    if (lvl==='avanzado' && type!=='i') o.s = 5;
    if (lvl==='intermedio' && type==='a') o.s = 3;
    if (meta==='bajar'){ o.d = type==='c' ? '2 min' : type==='a' ? '90 s' : '45 s'; if (type==='a') o.r = '10–14'; if (type==='i') o.r = '15–20'; }
    return o;
  }
  // Generador v2: cada músculo recibe un presupuesto semanal de series según nivel, prioridad y puntos débiles.
  // El presupuesto se reparte entre los días que lo entrenan con un tope por sesión (rendimiento decreciente a partir de ~10–12 series).
  const GEN_BASE = { principiante:10, intermedio:14, avanzado:18 }, GEN_CAP = { principiante:8, intermedio:11, avanzado:12 }, GEN_MAXS = { principiante:3, intermedio:4, avanzado:4 }, GEN_SESS = { principiante:18, intermedio:26, avanzado:30 };
  const GEN_ORDER = { pecho:['c','a','i','c','i'], espalda:['c','a','i','c','a','i'], hombro:['i','c','i','i'], cuadriceps:['c','c','a','i','a'], femoral:['c','i','a','i'], biceps:['i','i','i'], triceps:['i','i','a'], pantorrilla:['i','i'], abs:['i'] };
  function weeklyTarget(m, opts, prios, weakM, meta){
    let v = GEN_BASE[opts.nivel] || 14;
    if (m === 'biceps' || m === 'triceps') v -= 4;
    if (m === 'pantorrilla' || m === 'abs') v = 8;
    if (prios.includes(m)) v += 4; else if (weakM.includes(m)) v += 2;
    if (meta === 'mens' && LEGS.includes(m) && !prios.includes(m) && !weakM.includes(m)) v = m === 'pantorrilla' ? 0 : 6;
    if (meta === 'classic' && (m === 'hombro' || m === 'pantorrilla')) v += 2;
    if (meta === 'bajar') v = Math.round(v * 0.85);
    return v;
  }
  function genRx(type, lvl, meta){
    const o = { c:{s:4,r:'6–10',rir:'1–2',t:'3-1-1',d:'3 min'}, a:{s:3,r:'8–12',rir:'1',t:'3-1-1',d:'2 min'}, i:{s:3,r:'10–15',rir:'0–1',t:'2-1-2',d:'75 s'} }[type];
    const r = Object.assign({}, o);
    if (lvl === 'principiante') { r.rir = type === 'i' ? '1–2' : '2–3'; r.d = type === 'c' ? '2,5 min' : type === 'a' ? '2 min' : '60 s'; }
    if (meta === 'bajar') { r.d = type === 'c' ? '2 min' : type === 'a' ? '90 s' : '60 s'; if (type === 'i') r.r = '12–20'; }
    return r;
  }
  function localRoutine(opts){
    const meta = opts.meta || 'masa', weak = opts.weak || [];
    const weakM = weak.flatMap(k => WEAK_MAP[k] || [k]);
    const prios = PRIO_MAP[opts.prio] || [opts.prio];
    const split = SPLITS[opts.dias];
    const freq = {}; split.forEach(([, ms]) => ms.forEach(m => freq[m] = (freq[m]||0) + 1));
    const absDays = (weakM.includes('abs') || meta !== 'masa') ? [0, 2, 4] : [1, 4];
    const occ = {}, lim = opts.nivel==='principiante' ? (opts.dias<=3 ? 8 : 7) : (opts.nivel==='avanzado' ? (opts.dias<=3 ? 10 : 9) : (opts.dias<=3 ? 9 : 8));
    const mk = (x, r, extra) => Object.assign({nombre:x[0], musculo:x[1], series:r.s, reps:r.r, rir:r.rir, tempo:r.t, descanso:r.d, tecnica:x[3], alternativa:x[4]}, extra||{});
    const swap = x => (SWAP[opts.les]||{})[x[0]] || x;
    const days = split.map(([nombre, muscles], di) => {
      const ms = muscles.slice();
      if (absDays.includes(di) && !ms.includes('abs')) ms.push('abs');
      const order = ms.slice().sort((a,b) => (prios.includes(b)?1:0) - (prios.includes(a)?1:0));
      const ex = [], bud = {};
      order.forEach(m => { if (!POOL[m]) return; const f = m === 'abs' ? absDays.length : (freq[m] || 1); bud[m] = Math.min(GEN_CAP[opts.nivel] || 11, Math.round(weeklyTarget(m, opts, prios, weakM, meta) / f)); });
      { const cap = GEN_SESS[opts.nivel] || 24, tot = Object.values(bud).reduce((a, v) => a + v, 0);
        if (tot > cap) { const fixed = Object.keys(bud).filter(m => prios.includes(m) || m === 'abs').reduce((a, m) => a + bud[m], 0), rest = tot - fixed, sc = Math.max(0.3, (cap - fixed) / rest);
          Object.keys(bud).forEach(m => { if (!prios.includes(m) && m !== 'abs') bud[m] = Math.max(bud[m] > 0 ? 3 : 0, Math.round(bud[m] * sc)); }); } }
      order.forEach(m => {
        if (!POOL[m]) return;
        const k = occ[m] = (occ[m] === undefined ? 0 : occ[m] + 1);
        let budget = bud[m];
        if (budget <= 0) return;
        const byType = { c:POOL[m].filter(x => x[2]==='c'), a:POOL[m].filter(x => x[2]==='a'), i:POOL[m].filter(x => x[2]==='i') };
        const charro = m === 'cuadriceps' && k % 2 === 0 && opts.les !== 'rodilla' && opts.les !== 'lumbar' && order[0] === 'cuadriceps';
        const seq = charro ? ['Sentadilla libre profunda','Prensa de piernas a 45°','Sentadilla hack o péndulo','Extensión de cuádriceps'].map(n => POOL.cuadriceps.find(x => x[0] === n)) : null;
        const types = GEN_ORDER[m] || ['i'], cnt = {c:0,a:0,i:0};
        for (let s = 0; budget > 0 && s < (seq ? seq.length : types.length); s++) {
          let x;
          if (seq) x = seq[s];
          else { const tp = types[s], list = byType[tp].length ? byType[tp] : POOL[m]; x = list[(k + cnt[tp]++) % list.length]; }
          x = swap(x); if (ex.some(e => e.nombre === x[0])) continue;
          const r = genRx(x[2], opts.nivel, meta);
          let sets = Math.min(GEN_MAXS[opts.nivel] || 4, x[2] === 'c' ? 4 : 3, budget);
          if (budget - sets === 1) sets += 1;
          if (sets < 2) break;
          r.s = sets; budget -= sets;
          if (m === 'abs') { r.rir = '1'; r.d = '60 s'; }
          ex.push(mk(x, r, { m, tp:x[2], mejora: weakM.includes(m) && !prios.includes(m) && x[2] !== 'c' }));
        }
        if (charro) { const e = ex.find(y => y.nombre === 'Sentadilla libre profunda'); if (e) e.tecnica = 'Estilo Charro Lomelí: pirámide subiendo el peso en cada serie (12-10-10-8), por debajo del paralelo. Después prensa, hack y extensiones.'; }
      });
      const main = ex.slice(0, lim + 1);
      if (opts.nivel !== 'principiante') {
        const tseq = meta==='bajar' ? ['ss','drop','rp'] : ['drop','rp','parc'], seen = {}; let q = di;
        for (let j = main.length-1; j >= 0; j--) { const e = main[j]; if (!e.m || e.m === 'abs' || seen[e.m] || e.tp==='c') continue; seen[e.m] = 1; e.tech = tseq[q++ % tseq.length]; }
      }
      const pm = order.find(m => prios.includes(m));
      let finisher = '';
      if (meta==='bajar') finisher = /pierna/i.test(nombre) ? 'Cierra con 10 min de bici suave para soltar las piernas.' : 'Cardio de cierre: 15–20 min de caminadora inclinada (6–7 km/h, 8–10 %) o 8 rondas de 30 s fuerte y 60 s suave.';
      else if (pm && opts.nivel !== 'principiante' && !SEGURIDAD.sinFinisher(opts.les, pm)) { const iso = POOL[pm].filter(x => x[2]==='i'); const f = iso[iso.length-1] || POOL[pm][0]; finisher = f[0]+' · FST-7: 7×10–15 con 30–45 s de descanso, sin llegar al fallo. Desde la semana 2.'; }
      return { nombre, ejercicios: main, finisher, prioridad: !!pm };
    });
    const notas = [
      'Series repartidas por músculo: '+(GEN_BASE[opts.nivel]||14)+' series semanales de base, +4 para tu prioridad y +2 para tus puntos a mejorar, con un máximo de '+(GEN_CAP[opts.nivel]||11)+' series por músculo y sesión.',
      opts.nivel==='principiante' ? 'Compuestos a 2–3 repeticiones del fallo y aislamientos a 1–2.' : 'Compuestos a RIR 1–2 (nunca al fallo) y aislamientos a RIR 0–1. La semana 1 deja 2 repeticiones más y la semana 2, una más.',
      'Doble progresión: al llegar al tope del rango en todas las series, sube 2,5–5 % de carga.'
    ];
    if (days.some(d => d.ejercicios.some(e => /Estilo Charro/.test(e.tecnica)))) notas.push('Los días de cuádriceps siguen el orden del Charro Lomelí: sentadilla profunda en pirámide, prensa, hack y extensiones.');
    if (weak.length) notas.push('Puntos a mejorar ('+weak.map(k => WEAK_LABEL[k]).join(', ').toLowerCase()+'): reciben 2 series más por semana, marcadas como «Mejora».');
    if (opts.les !== 'ninguna') notas.push('Por tu molestia en '+(opts.les==='lumbar'?'la zona lumbar':opts.les==='rodilla'?'la rodilla':'el hombro')+' cambié los ejercicios que la cargan. '+SEGURIDAD.REGLA);
    const label = {pecho:'pecho',espalda:'espalda',hombro:'hombros',cuadriceps:'cuádriceps',femoral:'femoral y glúteo',brazos:'brazos'}[opts.prio];
    return { nombre: 'Plan '+opts.dias+' días · '+META[meta].label+' · prioridad '+label, nivel: opts.nivel, resumen: 'Objetivo: '+META[meta].label.toLowerCase()+'. Nivel '+opts.nivel+'. '+META[meta].t+' El músculo prioritario abre sus sesiones'+(meta!=='bajar'&&opts.nivel!=='principiante'?' y recibe un finisher FST-7':'')+'.', dias: days, notas, salud: opts.les !== 'ninguna' || undefined };
  }
  // En la app con cuentas la molestia es un dato de salud: sin autorización no se usa.
  const faltaPermiso = les => les !== 'ninguna' && !SALUD;
  function avisoPermiso(){ const p = el('span'); const a = el('a',null,'Autorizar en mi cuenta'); a.href = 'cuenta.php#salud'; p.append('Para adaptar la rutina a una molestia necesitamos tu autorización: es un dato de salud. ', a, ' (o elige «Ninguna»).'); return p; }
  function fixLesNote(r, les){ r.notas = r.notas.map(n => n.replace('el rodilla','la rodilla').replace('el hombro','el hombro')); return r; }

  function renderRoutine(r){
    adaptarEquipo(r);
    const out = $('#genOut'); out.replaceChildren();
    const meta = el('div','panel gen-meta');
    const t = el('h3',null,String(r.nombre||'Rutina')); t.style.fontSize='26px';
    meta.append(el('div','eyebrow','Rutina generada'), t, el('p','mut',String(r.resumen||'')));
    const actions = el('div','cta'); actions.style.marginTop='6px';
    const copy = el('button','btn','Copiar rutina'); copy.type='button';
    copy.addEventListener('click', async () => { const txt = toText(r); try { await navigator.clipboard.writeText(txt); copy.textContent='Copiada'; } catch(e) { copy.textContent='No se pudo copiar'; } setTimeout(()=>copy.textContent='Copiar rutina',1800); });
    const use = el('button','btn gold','Usar como mi plan'); use.type='button'; use.addEventListener('click', () => adoptRoutine(r, use));
    actions.append(use, copy); meta.append(actions); out.append(meta);
    // volumen semanal por músculo de la rutina generada
    const lv = VOL_RANGE[r.nivel] ? r.nivel : (VOL_RANGE[G.nivel] ? G.nivel : 'intermedio'), [lo, hi] = VOL_RANGE[lv], vol = {}, freq = {};
    (r.dias||[]).forEach((d, di) => (d.ejercicios||[]).forEach(x => groupsOf(x.musculo||'').forEach(g => { vol[g] = (vol[g]||0) + (parseInt(x.series,10)||0); (freq[g] = freq[g] || new Set()).add(di); })));
    const gk = Object.keys(vol).sort((a, b) => vol[b] - vol[a]);
    if (gk.length) {
      const vb = el('div','panel gen-vol'); vb.append(el('div','eyebrow','Series por músculo y semana'), el('p','mut','Referencia para nivel '+lv+': '+lo+'–'+hi+' series. La banda marca ese rango.'));
      const ul = el('ul','mbars');
      gk.forEach(g => { const top = Math.max(vol[g], 24), li = el('li'), bar = el('span','mb-bar'); bar.setAttribute('aria-hidden','true'); const rg = el('b'); rg.style.left = (lo/top*100)+'%'; rg.style.width = ((hi-lo)/top*100)+'%'; const f = el('i'); f.style.width = (vol[g]/top*100)+'%'; bar.append(rg, f);
        const fq = freq[g].size; li.append(el('span','mb-l',MUS_LABEL[g]), el('span','mb-v',vol[g]+' series · '+fq+(fq === 1 ? ' día' : ' días')), bar);
        if (vol[g] < lo && g !== 'abs' && g !== 'trapecio') li.append(el('small',null,'Volumen de mantenimiento')); else if (vol[g] > 24) li.append(el('small',null,'Mucho volumen: vigila la recuperación'));
        ul.append(li); });
      vb.append(ul); out.append(vb);
    }
    (r.dias||[]).forEach((d, i) => {
      const box = el('div','panel gday'); const h = el('h3',null,'Día '+(i+1)+' · '+String(d.nombre||'')); box.append(h);
      const ns = (d.ejercicios||[]).reduce((a, x) => a + (parseInt(x.series,10)||0), 0); box.append(el('p','gday-meta',(d.ejercicios||[]).length+' ejercicios · '+ns+' series · unos '+(15 + Math.round(ns*3.2))+' min'));
      const wrap = el('div','tbl'); wrap.tabIndex = 0; wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Ejercicios de '+(d.nombre||'este día')); const tb = el('table'); const hr = el('tr'); ['#','Ejercicio','Músculo','Series × reps','RIR','Tempo','Descanso'].forEach(x => hr.append(el('th',null,x))); tb.append(hr);
      (d.ejercicios||[]).forEach((x, k) => { const tr = el('tr'); tr.append(el('td','num',String(k+1)));
        const c = el('td','ex-c'); const nb = el('b',null,String(x.nombre||'')); if (x.mejora) nb.append(el('span','chip gold vtag','Mejora')); c.append(nb, el('small',null,String(x.tecnica||'')), el('small',null,'Alternativa: '+String(x.alternativa||''))); tr.append(c);
        tr.append(el('td',null,String(x.musculo||'')), el('td','num',String(x.series||'')+' × '+String(x.reps||'')), el('td','num',String(x.rir||'')), el('td','num',String(x.tempo||'')), el('td',null,String(x.descanso||''))); tb.append(tr); });
      wrap.append(tb); box.append(wrap);
      if (d.finisher) { const f = el('div','fin'); f.style.marginTop='12px'; f.append(el('b',null,'Finisher'), document.createTextNode(String(d.finisher))); box.append(f); }
      out.append(box);
    });
    if (r.notas && r.notas.length) { const n = el('div','panel gen-meta'); n.append(el('div','eyebrow','Notas del coach')); const ul = el('ul'); ul.style.cssText='margin:0;padding-left:18px;font-size:14px;color:var(--fg2);display:flex;flex-direction:column;gap:4px'; r.notas.forEach(x => ul.append(el('li',null,String(x)))); n.append(ul); out.append(n); }
  }
  function toText(r){ let s = r.nombre+'\n'+(r.resumen||'')+'\n'; (r.dias||[]).forEach((d,i)=>{ s += '\nDía '+(i+1)+' · '+d.nombre+'\n'; (d.ejercicios||[]).forEach((x,k)=>{ s += (k+1)+'. '+x.nombre+' ('+x.musculo+') '+x.series+'×'+x.reps+' · RIR '+x.rir+' · Tempo '+x.tempo+' · '+x.descanso+'\n   '+x.tecnica+' | Alt: '+x.alternativa+'\n'; }); if (d.finisher) s += 'Finisher: '+d.finisher+'\n'; }); (r.notas||[]).forEach(n=> s+='\n- '+n); return s; }

  function opts(){ return { dias: G.dias, nivel: G.nivel, prio: $('#gPrio').value, les: $('#gLes').value, meta: $('#gMeta').value, weak: G.weak || [] }; }
  document.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.k;
    const sync = () => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(G[k])===b.dataset.v)));
    seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G[k] = k==='dias' ? parseInt(b.dataset.v) : b.dataset.v; sync(); });
    sync();
  });
  $('#genForm').addEventListener('submit', e => { e.preventDefault(); const o = opts(); if (faltaPermiso(o.les)) { $('#genOut').replaceChildren(); $('#genStatus').className='status err'; $('#genStatus').replaceChildren(avisoPermiso()); return; } const r = localRoutine(o); r.notas = r.notas.map(n => n.replace('el rodilla','la rodilla')); renderRoutine(r); $('#genStatus').className='status'; $('#genStatus').textContent = 'Rutina generada con las reglas del método.'; });


  // ---------- cuestionario ----------
  const QZ = [
    { id:'anios', t:'¿Cuánto llevas entrenando con pesas de forma constante?', h:'Cuenta solo el tiempo que entrenaste con regularidad.', o:[['0','Menos de 1 año','Estás aprendiendo los patrones'],['1','De 1 a 3 años','Ya dominas lo básico'],['3','Más de 3 años','Años de constancia']] },
    { id:'prog', t:'¿Cómo va tu progreso de cargas en los ejercicios principales?', h:'Press, sentadilla, remo… los que más pesan.', o:[['0','Subo peso o reps casi cada semana','Progreso rápido'],['1','Subo cada 2–4 semanas','Progreso moderado'],['2','Llevo meses estancado','Necesitas más estímulo']] },
    { id:'meta', t:'¿Cuál es tu objetivo principal?', h:'Define cómo se arma toda la rutina.', o:[['bajar','Bajar de peso y marcar','Cargas altas, descansos cortos y cardio'],['masa','Ganar masa muscular','Volumen y progresión de cargas'],['classic','Classic Physique','Proporción: hombros, cintura y piernas'],['mens',"Men's Physique",'Torso en V; piernas a mantenimiento']] },
    { id:'dias', t:'¿Cuántos días por semana puedes entrenar?', h:'Elige los que de verdad vas a cumplir.', o:[['3','3 días','Full body'],['4','4 días','Torso / pierna'],['5','5 días','Empuje, tirón, pierna'],['6','6 días','Empuje / tirón / pierna ×2']] },
    { id:'weak', multi:true, t:'¿Qué puntos quieres mejorar?', h:'Elige hasta 3. Cada uno recibe un ejercicio extra; el primero es tu prioridad.', o:[['pecho','Pecho',''],['espalda','Espalda',''],['hombro','Hombros',''],['brazos','Brazos',''],['cuadriceps','Cuádriceps',''],['femoral','Femoral y glúteo',''],['pantorrilla','Pantorrillas',''],['abs','Abdomen','']] },
    { id:'les', t:'¿Tienes alguna molestia?', h:'Cambiamos los ejercicios que cargan esa zona.', o:[['ninguna','Ninguna',''],['rodilla','Rodilla',''],['hombro','Hombro',''],['lumbar','Zona lumbar','']] }
  ];
  const WEAK_TIP = {
    pecho:'Press inclinado con pausa en el estiramiento; pecho superior primero en la sesión.',
    espalda:'Dorsal con jalones y pullover; remos con pausa de 1 s y codos hacia la cadera.',
    hombro:'Laterales dos veces por semana con series cercanas al fallo; deltoides posterior con reps altas.',
    brazos:'Bíceps estirado (inclinado) y tríceps de cabeza larga sobre la cabeza.',
    cuadriceps:'Extensión y prensa con pies bajos; baja profundo y controla 3 s.',
    femoral:'Curl femoral y rumano con bajada lenta; hip thrust con pausa arriba.',
    pantorrilla:'Pausa de 2 s en el estiramiento; entrénalas con descansos cortos.',
    abs:'Crunch en polea y elevaciones de piernas; sin cargar oblicuos.'
  };
  const Z = { step: 0, ans: {} };
  function profile(){
    const a = Z.ans, score = (parseInt(a.anios)||0) + (parseInt(a.prog)||0);
    const nivel = a.anios === '0' ? 'principiante' : score >= 4 ? 'avanzado' : 'intermedio';
    return { nivel, meta: a.meta || 'masa', dias: parseInt(a.dias) || 4, weak: a.weak || [], les: a.les || 'ninguna' };
  }
  const NIVEL_WHY = {
    principiante:'Llevas menos de un año: te conviene técnica, progresión simple y sin finishers hasta la semana 3.',
    intermedio:'Ya dominas lo básico y aún progresas: te corresponde más volumen y los finishers FST-7 desde la semana 2.',
    avanzado:'Muchos años y poco margen de progreso: necesitas más volumen, técnicas de intensidad y variantes cada pocas semanas.'
  };
  function renderQuiz(){
    const box = $('#quiz'); box.replaceChildren();
    if (Z.step >= QZ.length) return renderProfile(box);
    const q = QZ[Z.step], cur = Z.ans[q.id];
    const bar = el('div','qbar'); const fill = el('i'); fill.style.width = (Z.step/QZ.length*100)+'%'; bar.append(fill);
    box.append(el('div','eyebrow','Pregunta '+(Z.step+1)+' de '+QZ.length), bar, el('h3','qt',q.t), el('p','mut qh',q.h));
    const grid = el('div','qopts'); grid.setAttribute('role','group'); grid.setAttribute('aria-label',q.t);
    q.o.forEach(([v, l, d]) => {
      const b = el('button','opt'); b.type='button';
      const on = q.multi ? (cur||[]).includes(v) : cur === v; b.setAttribute('aria-pressed', String(on));
      b.append(el('b',null,l)); if (d) b.append(el('small',null,d));
      b.addEventListener('click', () => {
        if (q.multi) { const arr = (Z.ans[q.id] = Z.ans[q.id] || []); const i = arr.indexOf(v); if (i >= 0) arr.splice(i,1); else if (arr.length < 3) arr.push(v); }
        else Z.ans[q.id] = v;
        renderQuiz();
      });
      grid.append(b);
    });
    box.append(grid);
    const nav = el('div','qnav');
    const back = el('button','btn','Atrás'); back.type='button'; back.disabled = Z.step === 0; back.addEventListener('click', () => { Z.step--; renderQuiz(); });
    const next = el('button','btn gold', Z.step === QZ.length-1 ? 'Ver mi perfil' : 'Siguiente'); next.type='button';
    next.disabled = !q.multi && !Z.ans[q.id];
    next.addEventListener('click', () => { Z.step++; renderQuiz(); try { $('#quiz').scrollIntoView({block:'nearest'}); } catch(e){} });
    nav.append(back, next); box.append(nav);
  }
  function renderProfile(box){
    ponPref('ui-quiz', '1');
    const p = profile(), M = META[p.meta];
    box.append(el('div','eyebrow','Tu perfil'));
    const h = el('h3','qt',p.nivel.charAt(0).toUpperCase()+p.nivel.slice(1)+' · '+M.label+' · '+p.dias+' días'); box.append(h);
    const [vlo, vhi] = VOL_RANGE[p.nivel], prio = profPrio(p);
    const SPLIT_N = { 3:'Cuerpo completo, 3 sesiones', 4:'Torso y pierna, 2 veces cada uno', 5:'Empuje, tirón, pierna, torso y pierna', 6:'Empuje, tirón y pierna, 2 veces' };
    const fig = el('dl','pplan');
    [['Series por músculo', vlo+'–'+vhi+' por semana'+(p.nivel !== 'principiante' ? ' (hasta 24 en '+PRIO_LABEL[prio]+')' : '')], ['Esfuerzo', p.nivel === 'principiante' ? 'RIR 2–3 casi siempre' : 'RIR 2–3 la semana 1, luego RIR 1–2'], ['Reparto', SPLIT_N[p.dias]], ['Prioridad', PRIO_LABEL[prio].charAt(0).toUpperCase()+PRIO_LABEL[prio].slice(1)+', primero en sus sesiones']].forEach(([a, b]) => { const d = el('div'); d.append(el('dt',null,a), el('dd',null,b)); fig.append(d); });
    box.append(fig);
    const cards = el('div','pcards');
    const c1 = el('div','pcard'); c1.append(el('b',null,'Tu nivel'), el('p',null,NIVEL_WHY[p.nivel]));
    const c2 = el('div','pcard'); c2.append(el('b',null,'Tu estrategia: '+M.label), el('p',null,M.t));
    const ul = el('ul'); M.notas.slice(0,3).forEach(n => ul.append(el('li',null,n))); c2.append(ul);
    const c3 = el('div','pcard'); c3.append(el('b',null,'Puntos a mejorar'));
    if (!p.weak.length) c3.append(el('p',null,'No marcaste ninguno: el volumen se reparte parejo.'));
    else { const u3 = el('ul'); p.weak.forEach((k,i) => { const li = el('li'); li.append(el('strong',null,WEAK_LABEL[k]+(i===0 && k!=='pantorrilla' && k!=='abs' ? ' (prioridad)' : '')+': '), document.createTextNode(WEAK_TIP[k])); u3.append(li); }); c3.append(u3); }
    cards.append(c1,c2,c3); box.append(cards);
    const st = el('div','psteps'); st.append(el('b',null,'Tu primera semana, paso a paso'));
    const ol = el('ol');
    [p.nivel === 'principiante' ? 'Aprende la técnica: elige pesos con los que te sobren 2–3 repeticiones y graba de lado tu serie más pesada.' : 'Encuentra tus pesos de trabajo: deja 2–3 repeticiones en reserva y anota kilos y repeticiones de cada serie.',
     'Entrena los '+p.dias+' días en orden. Si fallas uno, sigue con el siguiente; no acumules dos sesiones el mismo día.',
     p.meta === 'bajar' ? 'Ajusta la dieta: calcula tu déficit en Herramientas y pésate 3–4 mañanas por semana.' : 'Calcula tus calorías y tu proteína en Herramientas y pésate una vez por semana en ayunas.',
     p.les !== 'ninguna' ? SEGURIDAD.REGLA : 'La semana 2 la app te sugerirá el peso de cada serie a partir de lo que anotes.'].forEach(x => ol.append(el('li',null,x)));
    st.append(ol); box.append(st);
    const nav = el('div','qnav');
    const redo = el('button','btn','Repetir cuestionario'); redo.type='button'; redo.addEventListener('click', () => { Z.step = 0; Z.ans = {}; renderQuiz(); });
    const go = el('button','btn gold','Generar mi rutina y llevarla a mi plan'); go.type='button'; go.id='qGo'; go.addEventListener('click', () => applyProfile(p));
    nav.append(redo, go); box.append(nav);
  }
  function toPlanDay(d, i, r){
    const ex = (d.ejercicios||[]).map(x => [String(x.nombre), String(x.musculo), Math.max(1, Math.min(10, parseInt(x.series,10)||3)), String(x.reps), String(x.rir), String(x.tempo), String(x.descanso), String(x.tecnica||''), String(x.alternativa||'—'), x.mejora ? 1 : 0, x.tech || '']);
    const first = ex[0] ? ex[0][0].toLowerCase() : 'el primer ejercicio';
    const grp = []; ex.forEach(x => { const m = x[1].toLowerCase(); MUS_KEYS.forEach(([k,g]) => { if (m.includes(k) && !grp.includes(g)) grp.push(g); }); });
    const WU = { pecho:'Aperturas con banda y 2×10 flexiones lentas', hombro:'Rotaciones externas con banda 2×15 y face pull ligero', dorsal:'Jalón ligero 2×12 con retracción de escápulas', trapecio:'Encogimientos sin peso y retracciones escapulares', biceps:'Curl ligero 1×15', triceps:'Extensión ligera de tríceps 1×15', cuadriceps:'Sentadilla con peso corporal 2×12 y movilidad de cadera', femoral:'Buenos días con barra vacía 2×12', gluteo:'Puente de glúteo 2×15', pantorrilla:'Elevaciones de talón 2×15', abs:'Plancha 2×30 s' };
    const wu = ['5 min de cardio suave'].concat(grp.slice(0,3).map(g => WU[g]).filter(Boolean), ['Aproximación a '+first+': 40 %×10 · 60 %×6 · 80 %×3']);
    return { n:i+1, t:String(d.nombre||'Día '+(i+1)), s:grp.slice(0,4).map(g => MUS_LABEL[g]).join(' · '), dur:'≈ '+(15 + Math.round(ex.reduce((a,x) => a + x[2], 0)*3.2))+' min', p: d.prioridad === undefined ? i===0 : !!d.prioridad,
      obj:'Hoy trabajas '+grp.map(g => MUS_LABEL[g].toLowerCase()).join(', ')+'. Anota peso y reps y busca superar tus marcas de la semana anterior.',
      wu,
      k:[ex[0] ? ex[0][7] : 'Controla la bajada y anota cada serie.','Anota peso y reps y supéralos cada semana.','Deja entre 1 y 3 repeticiones en reserva según la semana.'],
      fr:'La constancia gana a la motivación.', fin:String(d.finisher||''), ex };
  }
  function adoptRoutine(r, btn){
    const hasData = Object.values(S.prog).some(w => w && Object.keys(w).length);
    if (hasData && btn && btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Esto reemplaza tu registro actual. Pulsa otra vez para confirmar'; return; }
    histArchivar();
    S.prog = {}; S.over = conservar(S.over); S.week = 1; S.day = 1;
    setPlan({ salud: r.salud || undefined, nombre: String(r.nombre||'Rutina'), nivel: VOL_RANGE[r.nivel] ? r.nivel : (VOL_RANGE[G.nivel] ? G.nivel : 'intermedio'), dias: (r.dias||[]).map((d,i) => toPlanDay(d,i,r)) });
    persistAllClear(); renderAll();
    irA('plan'); $('#plan').scrollIntoView({behavior:'smooth', block:'start'});
  }
  const PRIO_LABEL = { pecho:'pecho', espalda:'espalda', hombro:'hombros', cuadriceps:'cuádriceps', femoral:'femoral y glúteo', brazos:'brazos' };
  function profPrio(p){ return p.weak.find(k => PRIO_LABEL[k]) || ({classic:'hombro', mens:'hombro', bajar:'cuadriceps', masa:'pecho'})[p.meta]; }
  function applyProfile(p){
    if (faltaPermiso(p.les)) { const box = $('#quiz'); let m = box.querySelector('.sin-permiso'); if (!m) { m = el('p','status err sin-permiso'); m.setAttribute('role','alert'); box.append(m); } m.replaceChildren(avisoPermiso()); return; }
    G.dias = p.dias; G.nivel = p.nivel; G.weak = p.weak.slice();
    const first = profPrio(p);
    $('#gPrio').value = first; $('#gLes').value = p.les; $('#gMeta').value = p.meta;
    document.querySelectorAll('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(G[seg.dataset.k])===b.dataset.v))));
    const r = localRoutine(opts()); r.notas = r.notas.map(n => n.replace('el rodilla','la rodilla'));
    renderRoutine(r); adoptRoutine(r, document.getElementById('qGo'));
  }
  renderQuiz();

  // ---------- siguiente sesión ----------
  function renderNext(){
    const box = $('#nextUp'); if (!box) return; box.replaceChildren();
    const w = S.week; let nd = null;
    for (const d of PLAN) { const s = dayStats(w, d.n); if (s.tot && s.done < s.tot) { nd = d; break; } }
    const ws = weekStats(w), left = el('div'), right = el('div','cta');
    if (nd) {
      const s = dayStats(w, nd.n), exs = exFor(w, nd);
      left.append(el('div','eyebrow','Siguiente sesión · semana '+w), el('h3',null,'D'+nd.n+' · '+nd.t));
      const m = el('div','nx-meta'); [exs.length+' ejercicios', (s.tot-s.done)+' series por hacer', nd.dur, ws.days+'/'+PLAN.length+' días listos'].forEach(x => m.append(el('span','chip',x))); left.append(m);
      const go = el('button','btn gold','Empezar'); go.type='button'; go.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); });
      right.append(go);
    } else {
      left.append(el('div','eyebrow','Semana '+w), el('h3',null,'Semana completa'), el('p','mut', fmt(ws.vol)+' kg movidos en '+ws.days+' días. Descansa, come bien y prepara la siguiente.'));
      if (w < 6) { const go = el('button','btn gold','Ir a la semana '+(w+1)); go.type='button'; go.addEventListener('click', () => { S.week = w+1; S.day = 1; persistState(); renderAll(); }); right.append(go); }
    }
    box.append(left, right);
  }

  // ---------- herramientas ----------
  const TOOLS = [['peso','Peso y medidas'],['kcal','Calorías y proteína'],['rm','1RM y cargas'],['disc','Discos y calentamiento']];
  let toolTab = 'peso';
  const nm = v => { const n = parseFloat(String(v).replace(',','.')); return isFinite(n) ? n : NaN; };
  const r1 = n => Math.round(n*10)/10;
  function tfield(lab, id, ph, val){ const l = el('label','tf'); l.append(el('span',null,lab)); const i = el('input'); i.id = id; i.placeholder = ph || ''; i.inputMode = 'decimal'; if (val != null && val !== '') i.value = val; l.append(i); return l; }
  function tselect(lab, id, opts, val){ const l = el('label','tf'); l.append(el('span',null,lab)); const s = el('select'); s.id = id; opts.forEach(([v,t]) => { const o = el('option',null,t); o.value = v; if (val != null && String(val) === String(v)) o.selected = true; s.append(o); }); l.append(s); return l; }
  function kbox(v, l){ const b = el('div','kbox'); b.append(el('b',null,v), el('span',null,l)); return b; }
  // Formulario de calculadora: calcula al enviar y, después, en cada cambio
  function tcalc(box, fields, label, onCalc){
    const f = el('form','tcalc'); f.noValidate = true; const g = el('div','tform'); fields.forEach(x => g.append(x));
    const go = el('button','btn gold',label); go.type = 'submit'; f.append(g, go);
    f.addEventListener('submit', e => { e.preventDefault(); f.dataset.done = '1'; onCalc(); });
    f.addEventListener('change', () => { if (f.dataset.done) onCalc(); });
    box.append(f); return f;
  }
  function renderTools(){
    const tabs = $('#toolTabs'); if (!tabs) return; tabs.replaceChildren();
    const box = $('#toolBody'); box.setAttribute('role','tabpanel'); box.setAttribute('aria-labelledby','tt-'+toolTab);
    TOOLS.forEach(([k,l], n) => {
      const b = el('button','tab',l); b.type='button'; b.id = 'tt-'+k; b.setAttribute('role','tab'); b.setAttribute('aria-controls','toolBody'); b.setAttribute('aria-selected', String(k===toolTab)); b.tabIndex = k===toolTab ? 0 : -1;
      b.addEventListener('click', () => { toolTab = k; renderTools(); });
      b.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); toolTab = TOOLS[(n + d + TOOLS.length) % TOOLS.length][0]; renderTools(); const nb = $('#tt-'+toolTab); if (nb) nb.focus(); });
      tabs.append(b);
    });
    box.replaceChildren();
    if (toolTab==='peso') toolPeso(box); else if (toolTab==='kcal') toolKcal(box); else if (toolTab==='rm') toolRm(box); else toolDisc(box);
  }
  function bodyChart(rows){
    const pts = rows.slice(-20), ns = 'http://www.w3.org/2000/svg', W = 560, H = 160, p = 28;
    const min = Math.min(...pts.map(x => x.kg)) - 1, max = Math.max(...pts.map(x => x.kg)) + 1;
    const X = i => pts.length < 2 ? W/2 : p + i*(W-2*p)/(pts.length-1), Y = v => H-p - (v-min)/(max-min)*(H-2*p);
    const svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 '+W+' '+H); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Peso corporal: '+pts.map(x => x.d+' '+x.kg+' kg').join(', ')); svg.style.cssText = 'width:100%;height:auto;max-width:640px';
    const mk = (tag, a) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); return n; };
    svg.append(mk('polyline',{points:pts.map((x,i) => X(i)+','+Y(x.kg)).join(' '), fill:'none', stroke:'var(--fg)', 'stroke-width':2.5, 'stroke-linejoin':'round'}));
    pts.forEach((x,i) => svg.append(mk('circle',{cx:X(i), cy:Y(x.kg), r:4, fill:'var(--fg)'})));
    [[0,pts[0]],[pts.length-1,pts[pts.length-1]]].forEach(([i,x]) => { const tx = mk('text',{x:X(i), y:Y(x.kg)-10, 'text-anchor': i===0 ? 'start' : 'end', 'font-size':12, fill:'var(--fg)', 'font-family':'Archivo RIR, sans-serif'}); tx.textContent = x.kg+' kg'; svg.append(tx); });
    return svg;
  }
  const MED_MAX = 3660, MED_PAG = 10; let medPag = 0;   // 0 = las más recientes
  function toolPeso(box){
    if (!SALUD) {
      const n = window.FORJA_MEDIDAS || 0, a = el('a','btn gold','Autorizar en mi cuenta'); a.href = 'cuenta.php#salud'; a.style.alignSelf = 'flex-start';
      box.append(el('p','tnote','Para guardar tu peso y medidas necesitamos tu autorización: son datos de salud.'));
      if (n) box.append(el('p','tnote','Tienes '+n+(n === 1 ? ' medición guardada' : ' mediciones guardadas')+'. No se muestran hasta que autorices; también puedes borrarlas desde tu cuenta.'));
      box.append(a); return;
    }
    const f = el('div','tform');
    f.append(tfield('Peso (kg)','bw','78,5'), tfield('Cintura (cm)','bc','82'), tfield('Pecho (cm)','bp','104'), tfield('Brazo (cm)','bb','38'), tfield('Muslo (cm)','bm','60'));
    const go = el('button','btn gold','Guardar medición'); go.type='button'; go.style.alignSelf = 'flex-start';
    const msg = el('p','tnote'); msg.setAttribute('role','status');
    go.addEventListener('click', () => {
      const kg = nm($('#bw').value);
      if (!(kg >= 30 && kg <= 300)) { msg.textContent = 'Escribe tu peso entre 30 y 300 kg.'; return; }
      const row = { d: new Date().toISOString().slice(0,10), kg: r1(kg) };
      [['bc','c'],['bp','p'],['bb','b'],['bm','m']].forEach(([id,k]) => { const v = nm($('#'+id).value); if (v >= 10 && v <= 250) row[k] = r1(v); });
      if (S.body.length >= MED_MAX && !S.body.some(x => x.d === row.d)) { msg.textContent = 'Llegaste a ' + MED_MAX + ' mediciones. Borra alguna antigua para añadir otra: no se borra ninguna sola.'; return; }
      medPag = 0; S.body = S.body.filter(x => x.d !== row.d).concat(row); persistPlan(); renderTools();
    });
    box.append(f, go, msg);
    if (!S.body.length) { box.append(el('p','tnote','Aún no hay mediciones. Pésate en ayunas una vez por semana y mide siempre en el mismo punto: así los cambios son reales.')); return; }
    const first = S.body[0], last = S.body[S.body.length-1], dif = r1(last.kg - first.kg);
    const k = el('div','kpis4'); k.append(kbox(fmtKg(last.kg)+' kg','Peso actual'), kbox((dif>0?'+':dif<0?'−':'')+fmtKg(Math.abs(dif))+' kg','Desde el inicio ('+first.d+')'));
    const ago = S.body.filter(x => (Date.parse(last.d) - Date.parse(x.d))/86400000 >= 13).pop();
    if (ago) { const days = (Date.parse(last.d) - Date.parse(ago.d))/86400000, rate = (last.kg - ago.kg)/days*7; k.append(kbox((rate>0?'+':rate<0?'−':'')+fmtKg(Math.abs(rate))+' kg','Ritmo por semana ('+Math.round(days)+' días)')); }
    const wc = S.body.filter(x => x.c != null); if (wc.length > 1) { const dc = r1(wc[wc.length-1].c - wc[0].c); k.append(kbox((dc>0?'+':dc<0?'−':'')+fmtKg(Math.abs(dc))+' cm','Cintura desde el inicio')); }
    k.append(kbox(String(S.body.length),'Mediciones')); box.append(k);
    if (ago) { const rate = (last.kg - ago.kg)/((Date.parse(last.d) - Date.parse(ago.d))/86400000)*7, pct = rate/last.kg*100; box.append(el('p','tnote', pct > 0.6 ? 'Subes más de 0,5 % por semana: probablemente parte es grasa. Si buscas masa limpia, quita 150 kcal.' : pct > 0.2 ? 'Ritmo de volumen limpio (0,25–0,5 % por semana). Sigue así.' : pct > -0.2 ? 'Peso estable. Si quieres ganar masa, añade 150 kcal; si quieres definir, quita 200–300.' : pct > -1 ? 'Ritmo de definición sostenible. Vigila que tus cargas no bajen.' : 'Bajas más de 1 % por semana: arriesgas perder músculo. Sube 150–200 kcal.')); }
    if (S.body.length > 1) box.append(bodyChart(S.body));
    const w = el('div','twrap'), tb = el('table','mtbl'), hr = el('tr'); ['Fecha','Peso','Cintura','Pecho','Brazo','Muslo'].forEach(h => hr.append(el('th',null,h))); tb.append(hr);
    const paginas = Math.ceil(S.body.length / MED_PAG); medPag = Math.min(medPag, paginas - 1);
    const fin = S.body.length - medPag * MED_PAG;
    S.body.slice(Math.max(0, fin - MED_PAG), fin).reverse().forEach(x => { const tr = el('tr'); [x.d, x.kg, x.c, x.p, x.b, x.m].forEach(v => tr.append(el('td',null, v == null ? '—' : String(v)))); tb.append(tr); });
    w.append(tb); box.append(w);
    if (paginas > 1) {
      const nav = el('div','pager'), ir = (txt, paso, off) => { const b = el('button','btn',txt); b.type = 'button'; b.disabled = off; b.addEventListener('click', () => { medPag += paso; renderTools(); }); return b; };
      nav.append(ir('Anteriores', 1, medPag >= paginas - 1), el('span','tnote', 'Página ' + (medPag + 1) + ' de ' + paginas), ir('Recientes', -1, medPag === 0));
      box.append(nav);
    }
    const del = el('button','link','Borrar la última medición'); del.type='button'; del.style.alignSelf='flex-start'; del.addEventListener('click', () => { S.body = S.body.slice(0,-1); persistPlan(); renderTools(); }); box.append(del);
  }
  function toolKcal(box){
    const lastKg = S.body.length ? String(S.body[S.body.length-1].kg).replace('.',',') : '';
    const out = el('div','tout'); out.setAttribute('aria-live','polite');
    tcalc(box, [tselect('Sexo','kx',[['h','Hombre'],['m','Mujer']]), tfield('Edad','ke','28'), tfield('Peso (kg)','kw','78', lastKg), tfield('Estatura (cm)','kh','175'),
      tselect('Actividad','ka',[['1.375','Ligera (1–3 días de pesas)'],['1.55','Moderada (3–5 días)'],['1.725','Alta (6 días o trabajo físico)']], '1.55'),
      tselect('Objetivo','kg',[['masa','Ganar masa (+300 kcal)'],['mant','Mantener'],['bajar','Bajar grasa (−450 kcal)']])], 'Calcular', () => {
      out.replaceChildren();
      const age = nm($('#ke').value), kg = nm($('#kw').value), cm = nm($('#kh').value);
      if (!(age >= 14 && age <= 90 && kg >= 30 && kg <= 300 && cm >= 120 && cm <= 230)) { out.append(el('p','tnote','Revisa los datos: edad 14–90, peso 30–300 kg y estatura 120–230 cm.')); return; }
      const bmr = 10*kg + 6.25*cm - 5*age + ($('#kx').value === 'h' ? 5 : -161), tdee = bmr * parseFloat($('#ka').value), goal = $('#kg').value;
      const kcal = Math.round((tdee + (goal==='masa' ? 300 : goal==='bajar' ? -450 : 0))/10)*10;
      const prot = Math.round(kg*(goal==='bajar' ? 2.2 : 2)), fat = Math.round(kg*0.9), carb = Math.max(0, Math.round((kcal - prot*4 - fat*9)/4));
      const k = el('div','kpis4'); k.append(kbox(fmt(kcal),'Kcal al día'), kbox(prot+' g','Proteína'), kbox(carb+' g','Carbohidratos'), kbox(fat+' g','Grasas')); out.append(k);
      const per = Math.round(prot/4/5)*5, water = r1(kg*0.035 + 0.5).toString().replace('.',','), wkc = goal==='masa' ? '+'+fmtKg(kg*0.0025)+' a +'+fmtKg(kg*0.005)+' kg' : goal==='bajar' ? '−'+fmtKg(kg*0.005)+' a −'+fmtKg(kg*0.0075)+' kg' : 'estable (±0,3 kg)';
      const ul = el('ul','tlist');
      [['Proteína por comida', '4 comidas de unos '+per+' g (por ejemplo 150 g de pollo, 5 claras y 1 huevo, o un batido y un yogur griego)'],
       ['Agua', 'unos '+water+' litros al día, más si sudas mucho'],
       ['Cambio de peso esperado', wkc+' por semana. Pésate en ayunas 3–4 veces y usa la media'],
       ['Mantenimiento estimado', fmt(Math.round(tdee/10)*10)+' kcal: tu referencia si el peso no se mueve como esperas']].forEach(([a, b]) => { const li = el('li'); li.append(el('b',null,a+': '), document.createTextNode(b)); ul.append(li); });
      out.append(ul, el('p','tnote','Estimación con la fórmula Mifflin-St Jeor. Si en 2–3 semanas tu peso no cambia como esperas, ajusta 150 kcal. Esto no sustituye a un nutricionista.'));
    });
    box.append(out);
  }
  // 1RM: la misma estimación que usan los récords (motor)
  const rmEst = (w, r) => MOTOR.e1rm(w, r);
  const roundLoad = x => x >= 40 ? Math.round(x/2.5)*2.5 : Math.round(x/1.25)*1.25;
  function toolRm(box){
    const best = bestSets().filter(b => b.r <= 15);
    const out = el('div','tout'); out.setAttribute('aria-live','polite');
    if (best.length) {
      const l = el('label','tf tf-wide'); l.append(el('span',null,'Rellenar con una serie de tu registro'));
      const s = el('select'); s.id = 'rmPick'; const o0 = el('option',null,'Elige un ejercicio…'); o0.value = ''; s.append(o0);
      best.forEach((b, n) => { const o = el('option',null,b.name+' · '+fmtKg(b.kg)+' kg × '+b.r); o.value = String(n); s.append(o); });
      s.addEventListener('change', () => { const b = best[+s.value]; if (!b) return; $('#rw').value = fmtKg(b.kg); $('#rr').value = b.r; f.dataset.done = '1'; calc(); });
      l.append(s); box.append(l);
    }
    const calc = () => {
      out.replaceChildren();
      const w = nm($('#rw').value), r = Math.round(nm($('#rr').value));
      if (!(w > 0 && w <= 600 && r >= 1 && r <= 15)) { out.append(el('p','tnote','Escribe un peso válido y entre 1 y 15 repeticiones. Con más de 12 la estimación pierde precisión.')); return; }
      const rm = rmEst(w, r), tr = Math.round(nm($('#rt').value)), tir = parseInt($('#rir').value, 10);
      const k = el('div','kpis4'); k.append(kbox(fmtKg(r1(rm))+' kg','1RM estimado'));
      if (tr >= 1 && tr <= 20) { const kg = roundLoad(rm/(1 + (tr + tir)/30)); k.append(kbox(fmtKg(kg)+' kg', 'Para '+tr+' reps a RIR '+tir)); }
      out.append(k);
      if (r > 12) out.append(el('p','tnote','Con más de 12 repeticiones la estimación es orientativa: tómala como referencia, no como máximo real.'));
      const tb = el('table','mtbl'), cap = el('caption',null,'Cargas por porcentaje del 1RM'); tb.append(cap); const hr = el('tr'); ['% del 1RM','Peso','Reps aprox.','Uso típico'].forEach(h => { const th = el('th',null,h); th.scope = 'col'; hr.append(th); }); tb.append(hr);
      [[90,'3–4','Fuerza; no es el foco de la hipertrofia'],[85,'5–6','Compuestos pesados'],[80,'7–8','Compuestos, rango 6–10'],[75,'9–10','Accesorios'],[70,'11–12','Accesorios y máquinas'],[65,'14–15','Aislamiento'],[60,'16–20','Aislamiento y FST-7']].forEach(([p, reps, u]) => { const tr2 = el('tr'); [p+' %', fmtKg(roundLoad(rm*p/100))+' kg', reps, u].forEach((v, n) => tr2.append(el('td', n < 3 ? 'num' : null, String(v)))); tb.append(tr2); });
      const wrap = el('div','twrap'); wrap.append(tb); out.append(wrap);
    };
    const f = tcalc(box, [tfield('Peso levantado (kg)','rw','80'), tfield('Repeticiones hechas','rr','8'), tfield('Reps que quieres hacer','rt','10', '10'), tselect('A RIR','rir',[['0','0 (fallo)'],['1','1'],['2','2'],['3','3']], '2')], 'Calcular', calc);
    box.append(out, el('p','tnote','Para qué sirve: si hoy hiciste 80 kg × 8 y la semana que viene toca 10 reps a RIR 2, el cálculo te dice con qué peso empezar sin adivinar.'));
  }
  const PLATE_CLS = { 25:'p25', 20:'p20', 15:'p15', 10:'p10', 5:'p5', 2.5:'p2', 1.25:'p1' };
  function platesFor(total, bar, avail){
    let side = (total - bar)/2; const used = [];
    avail.forEach(p => { let n = 0; while (side + 1e-9 >= p) { side -= p; n++; } if (n) used.push([p, n]); });
    return { used, rest: side > 0.01 ? side*2 : 0 };
  }
  function plateViz(used){
    const v = el('div','pviz'); v.setAttribute('aria-hidden','true'); v.append(el('i','pv-bar'));
    used.forEach(([p, n]) => { for (let q = 0; q < n; q++) v.append(el('i','pv-pl '+PLATE_CLS[p], q === 0 && p >= 5 ? String(p).replace('.',',') : '')); });
    v.append(el('i','pv-col')); return v;
  }
  function toolDisc(box){
    const AV = { all:[25,20,15,10,5,2.5,1.25], no25:[20,15,10,5,2.5,1.25], basic:[20,10,5,2.5] };
    const out = el('div','tout'); out.setAttribute('aria-live','polite');
    box.append(el('h3',null,'Discos de cada lado'));
    tcalc(box, [tfield('Peso total en la barra (kg)','pt','100'), tselect('Barra','pb',[['20','Olímpica 20 kg'],['15','Corta 15 kg'],['10','Barra Z 10 kg']]), tselect('Discos del gimnasio','pa',[['all','De 25 a 1,25 kg'],['no25','Sin discos de 25 kg'],['basic','Solo 20, 10, 5 y 2,5 kg']])], 'Ver discos', () => {
      out.replaceChildren();
      const total = nm($('#pt').value), bar = parseFloat($('#pb').value);
      if (!(total >= bar && total <= 600)) { out.append(el('p','tnote','El peso total debe ser igual o mayor que el de la barra ('+bar+' kg).')); return; }
      const r = platesFor(total, bar, AV[$('#pa').value] || AV.all);
      out.append(el('p','pres', r.used.length ? 'Por lado: '+r.used.map(([p, n]) => n+' × '+String(p).replace('.',',')+' kg').join(' + ') : 'Solo la barra.'));
      if (r.used.length) out.append(plateViz(r.used));
      if (r.rest) out.append(el('p','tnote','Con esos discos no llegas exacto: faltan '+fmtKg(r.rest)+' kg. Carga '+fmtKg(total - r.rest)+' kg o usa discos fraccionados.'));
    });
    box.append(out);
    box.append(el('h3',null,'Series de aproximación'), el('p','tnote','Antes del primer ejercicio pesado del día. Calientan la articulación y el patrón sin quitar fuerza a tus series efectivas. No las anotes como series.'));
    const out2 = el('div','tout'); out2.setAttribute('aria-live','polite');
    tcalc(box, [tfield('Peso de trabajo (kg)','wt','100'), tselect('Barra','wb',[['20','Olímpica 20 kg'],['15','Corta 15 kg'],['0','Máquina o mancuernas']])], 'Calcular aproximación', () => {
      out2.replaceChildren();
      const work = nm($('#wt').value), bar = parseFloat($('#wb').value);
      if (!(work > Math.max(bar, 5) && work <= 600)) { out2.append(el('p','tnote','Escribe un peso de trabajo mayor que el de la barra.')); return; }
      const steps = [[0, 10, 'Solo la barra, técnica'], [40, 8, 'Rápido y controlado'], [60, 5, 'Mismo tempo que tu serie'], [80, 3, 'Siente el peso, sin cansarte']];
      if (work >= 100) steps.push([90, 1, 'Una repetición de confianza']);
      const rows = [], seen = new Set();
      steps.forEach(([p, reps, cue]) => { if (p === 0 && !bar) return; let kg = p === 0 ? bar : Math.max(bar, roundLoad(work*p/100)); if (kg >= work || seen.has(kg)) return; seen.add(kg); rows.push([p, kg, reps, cue]); });
      const tb = el('table','mtbl'); tb.append(el('caption',null,'Aproximación para '+fmtKg(work)+' kg')); const hr = el('tr'); ['Serie','Peso','Reps', bar ? 'Discos por lado' : 'Nota'].forEach(h => { const th = el('th',null,h); th.scope = 'col'; hr.append(th); }); tb.append(hr);
      rows.forEach(([p, kg, reps, cue], n) => { const tr = el('tr'); const pl = bar ? platesFor(kg, bar, [25,20,15,10,5,2.5,1.25]).used.map(([a, b]) => b+'×'+String(a).replace('.',',')).join(' + ') || 'Barra sola' : cue;
        [String(n+1), fmtKg(kg)+' kg'+(p ? ' ('+p+' %)' : ''), String(reps), pl].forEach((v, q) => tr.append(el('td', q < 3 ? 'num' : null, v))); tb.append(tr); });
      const wrap = el('div','twrap'); wrap.append(tb); out2.append(wrap, el('p','tnote','Descansa 60–90 s entre aproximaciones y 2–3 min antes de tu primera serie efectiva.'));
    });
    box.append(out2);
  }

  // ---------- tips ----------
  const TIPS = [
    ['Técnica','Controla la bajada en 3 segundos: la fase excéntrica es la que más estímulo de crecimiento genera.'],
    ['Progresión','Anota cada serie. Lo que no se mide no progresa: tu objetivo es superar la semana anterior en peso o reps.'],
    ['Técnica','Haz una pausa de 1 segundo con el músculo estirado. Las posiciones de estiramiento son clave para la hipertrofia.'],
    ['Nutrición','Come 2 g de proteína por kilo de peso, repartidos en 4–5 comidas de 35–50 g.'],
    ['Recuperación','Duerme 7–9 horas. Con menos de 6 horas, quita el finisher de ese día.'],
    ['Esfuerzo','La mayoría de las series van a RIR 1–2. Ir al fallo en todo acumula fatiga sin más crecimiento.'],
    ['Calentamiento','Haz series de aproximación (40 %, 60 %, 80 %) antes del primer ejercicio pesado. No cuentan como series efectivas.'],
    ['Nutrición','En volumen, sube 0,25–0,5 % de tu peso por semana. Si no subes en dos semanas, añade 150 kcal.'],
    ['Técnica','En las elevaciones laterales, sube con el codo, no con la mano, y detente a la altura del hombro.'],
    ['Recuperación','Camina 8–10 mil pasos al día: mejora la recuperación sin quitarle energía a tus piernas.'],
    ['Progresión','Si te estancas dos semanas en un ejercicio, cambia el rango de repeticiones o usa la alternativa.'],
    ['Suplementos','La creatina monohidrato (5 g al día) es el suplemento con más evidencia para ganar fuerza y masa.'],
    ['Técnica','En los presses, retrae y deprime las escápulas antes de bajar el peso. Protege el hombro y carga más el pecho.'],
    ['Descarga','La semana de descarga no es perder el tiempo: es cuando se consolida lo que construiste.'],
    ['Esfuerzo','Descansa lo suficiente en los compuestos (2–3 min). Descansar poco te roba repeticiones de calidad.'],
    ['Mentalidad','Las piernas no crecen en la zona cómoda. Profundidad completa en cada repetición.'],
    ['Series','Cuenta solo las series efectivas: las que terminas a RIR 0–3. Las de calentamiento no suman volumen.'],
    ['Series','Si en la primera serie haces muchas más repeticiones de las previstas, el peso es bajo: súbelo ya, no esperes a la semana siguiente.'],
    ['Series','Entre series, no mires el móvil más allá del temporizador. Descansos largos sin control te enfrían.'],
    ['Series','Graba de lado tu serie más pesada una vez por semana para revisar la técnica.'],
    ['Series','Si una repetición sale con trampa, no la cuentes. Anota solo las limpias.'],
    ['Series','Mantén el mismo tempo en todas las series: si aceleras al final, estás quitando estímulo.'],
    ['Series','Las series de aproximación son pocas y cortas (3–5 reps): calientan sin cansar.'],
    ['Técnica','En los remos, piensa en llevar el codo al bolsillo de atrás: así trabaja el dorsal y no el bíceps.'],
    ['Técnica','En la sentadilla búlgara, el pie de atrás solo apoya: el 90 % del peso va en la pierna de delante.'],
    ['Técnica','En el peso muerto rumano, para cuando sientas el femoral estirado, no cuando toques el suelo.'],
    ['Técnica','En las poleas, colócate de forma que la resistencia sea máxima con el músculo estirado.'],
    ['Progresión','Sube primero las repeticiones hasta el tope del rango en todas las series; después sube el peso.'],
    ['Progresión','Cuando subas el peso, es normal bajar al mínimo del rango. Vuelve a construir desde ahí.'],
    ['Progresión','Usa la misma máquina y los mismos ajustes cada semana para que tus marcas sean comparables.'],
    ['Recuperación','Si un músculo sigue con agujetas fuertes el día que toca entrenarlo, quita una serie de ese músculo.'],
    ['Recuperación','Hidrátate: 35 ml de agua por kilo de peso al día, más en días de calor o de sesión larga.'],
    ['Nutrición','Come carbohidratos 1–3 horas antes de entrenar para rendir más en las últimas series.'],
    ['Nutrición','Una comida con 30–50 g de proteína en las 2 horas después de entrenar ayuda a recuperar.'],
    ['Esfuerzo','Si fallas antes del rango mínimo, baja 5–10 % el peso en la siguiente serie en lugar de seguir fallando.'],
    ['Mentalidad','Llega con un objetivo claro para cada ejercicio: el peso y las repeticiones que vas a intentar superar.']
  ];
  let tipIdx = Math.floor(Date.now()/86400000) % TIPS.length;
  function showTip(){ const [c,t] = TIPS[tipIdx]; $('#tipCat').textContent = 'Consejo del día · '+c; $('#tipTxt').textContent = t; }
  $('#tipNext').addEventListener('click', () => { tipIdx = (tipIdx+1) % TIPS.length; showTip(); });
  const tl = $('#tipList'), tipCats = ['Todos', 'Series', ...new Set(TIPS.map(x => x[0]).filter(c => c !== 'Series'))]; let tipCat = 'Series';
  const tf = el('div','tip-filter'); tf.setAttribute('role','group'); tf.setAttribute('aria-label','Filtrar consejos');
  function drawTips(){ tl.replaceChildren(); tf.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === tipCat))); TIPS.filter(([c]) => tipCat === 'Todos' || c === tipCat).forEach(([c,t]) => { const d = el('div','panel tip'); d.append(el('small',null,c), el('p',null,t)); tl.append(d); }); }
  tipCats.forEach(c => { const b = el('button','chip',c + ' ' + (c === 'Todos' ? TIPS.length : TIPS.filter(x => x[0] === c).length)); b.type = 'button'; b.dataset.c = c; b.addEventListener('click', () => { tipCat = c; drawTips(); }); tf.append(b); });
  tl.before(tf); drawTips();
  showTip();

  // initial example routine so the generator shows what it does
  renderRoutine(Object.assign(localRoutine({dias:5,nivel:'intermedio',prio:'hombro',les:'ninguna'}), {nombre:'Ejemplo · 5 días, prioridad hombros', resumen:'Rutina de ejemplo. Cambia las opciones y pulsa "Generar rutina".'}));

  try { if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {})); } catch(e){}
  function rirRange(r){ const n = (String(r).match(/\d+/g) || ['2']).map(Number); return [Math.min(...n), Math.max(...n)]; }
  function rirBadge(r){
    const [lo, hi] = rirRange(r), s = el('span','rirb'); s.dataset.r = Math.min(4, lo); s.title = 'Repeticiones en reserva: ' + r;
    const pips = el('span','pips'); pips.setAttribute('aria-hidden','true');
    for (let k = 0; k <= 4; k++) { const p = el('i'); p.dataset.r = k; if (k >= lo && k <= hi) p.className = 'on'; pips.append(p); }
    s.append(el('span',null,'RIR '+r), pips); return s;
  }
  const CUES = [
    [/biserie: extensión/i, ['Extensión con pausa de 1 s arriba y pasa al femoral sin descansar.','En el curl sentado inclina el torso hacia delante para estirar más el femoral.','Descansa solo al terminar los dos ejercicios.']],
    [/crunch|elevación de (piernas|rodillas)|abdomen/i, ['Enrolla la columna: acerca las costillas a la pelvis.','Exhala fuerte al contraer y baja en 2–3 s.','Sin impulso: si balanceas, el trabajo lo hacen los flexores de cadera.']],
    [/perfecta|péndulo|hack/i, ['Espalda pegada al respaldo durante todo el recorrido.','Baja hasta el fondo dejando que la rodilla pase la punta del pie.','Sube sin bloquear la rodilla para mantener la tensión.']],
    [/curl femoral/i, ['Pega la cadera al banco; si se levanta, el peso es excesivo.','Baja en 3 s hasta estirar del todo la rodilla.','Apunta los pies ligeramente hacia ti para cargar más el femoral.']],
    [/extensión de cuádriceps/i, ['Ajusta el respaldo para que la rodilla quede alineada con el eje de la máquina.','Pausa 1 s arriba apretando el cuádriceps.','Inclina el torso hacia atrás para estirar más el recto femoral.']],
    [/press militar/i, ['Antebrazos verticales vistos de frente.','Baja hasta la altura de las orejas, sin rebotar.','Aprieta glúteos y abdomen para no arquear la zona lumbar.']],
    [/prensa/i, ['Baja hasta que la cadera empiece a despegarse del respaldo, no más.','Rodillas en la línea de los pies durante todo el recorrido.','No bloquees las rodillas arriba: mantén la tensión.']],
    [/sentadilla búlgara/i, ['Torso un poco inclinado para glúteo, recto para cuádriceps.','La rodilla de delante avanza por encima del pie.','Empieza por la pierna más débil y haz las mismas reps con la otra.']],
    [/sentadilla/i, ['Respira y bloquea el abdomen antes de bajar.','Baja hasta romper el paralelo si tu movilidad lo permite.','Empuja el suelo con todo el pie, sin que se levanten los talones.']],
    [/peso muerto rumano/i, ['Cadera atrás como si cerraras una puerta con el glúteo.','La barra baja pegada a las piernas; para cuando la espalda deje de estar neutra.','Rodillas ligeramente flexionadas y fijas todo el recorrido.']],
    [/hip thrust/i, ['Barbilla al pecho y costillas abajo.','Sube hasta que el torso quede paralelo al suelo y aprieta 1 s.','Tibias verticales en la posición de arriba.']],
    [/fondos/i, ['Torso inclinado hacia delante para cargar el pecho.','Baja hasta notar el estiramiento en el pecho, sin dolor de hombro.','Hombros lejos de las orejas en todo momento.']],
    [/press|convergente/i, ['Retrae y deprime las escápulas antes de sacar el peso.','Codos a 45–60° del torso, no abiertos a 90°.','Baja controlado y pausa 1 s con el pecho estirado.']],
    [/elevaci/i, ['Sube con el codo, no con la mano.','Detente a la altura del hombro; más arriba trabaja el trapecio.','Inclínate un poco hacia delante y no balancees el cuerpo.']],
    [/remo/i, ['Lleva el codo hacia la cadera, no hacia arriba.','Pausa 1 s con la escápula atrás.','Deja que la escápula se adelante al bajar para estirar la espalda.']],
    [/jalón|dominada|pullover/i, ['Inicia bajando los hombros antes de tirar con los brazos.','Lleva los codos hacia los bolsillos.','Estira por completo arriba en cada repetición.']],
    [/face pull|pájaros/i, ['Peso ligero y recorrido completo: es un músculo pequeño.','Codos altos y separa las manos al final.','Pausa 1 s atrás apretando la parte posterior del hombro.']],
    [/aperturas|cruces|peck deck/i, ['Codos ligeramente flexionados y fijos.','Busca el estiramiento abajo sin perder la tensión.','Junta las manos como si abrazaras un árbol.']],
    [/francés|extensión .*tríceps|extensión sobre la cabeza|pushdown/i, ['Codos fijos: solo se mueve el antebrazo.','Extiende del todo y aprieta 1 s.','En las extensiones sobre la cabeza baja hasta estirar bien el tríceps.']],
    [/curl/i, ['Codos pegados al costado, sin balanceo.','Baja hasta estirar el brazo por completo.','Gira el meñique hacia arriba al final para apretar el bíceps.']],
    [/pantorrilla/i, ['Pausa 2 s abajo con el talón estirado.','Sube hasta la punta de los dedos y aprieta.','Sin rebotes: el tendón hace el trabajo si rebotas.']]
  ];
  function cuesFor(name){ for (const [re, c] of CUES) if (re.test(name)) return c; return ['Controla la bajada en 2–3 s.','Recorrido completo en cada repetición.','Si la técnica se rompe, termina la serie.']; }
  function setCue(X, j, w, tk){
    const [lo] = rirRange(X.rir), heavy = parseRest(X.rest) >= 120, last = j === X.n - 1;
    if (isDeload(w)) return 'Semana de descarga: para con 3–4 repeticiones en reserva y concéntrate en la técnica.';
    if (j === 0) return heavy ? 'Primera serie: confirma el peso. Si te sobran más de 3 repeticiones del objetivo, sube un paso pequeño (1–2,5 kg) en la siguiente.' : 'Primera serie: busca sentir el músculo. Si te sobran más de 3 repeticiones, sube un poco el peso.';
    if (last && tk && TECH[tk]) return 'Última serie: llega a RIR ' + lo + ' con la técnica sugerida: ' + TECH[tk][0] + '. ' + TECH[tk][1] + '.';
    if (last) return 'Última serie: apura hasta RIR ' + lo + '. Anota las repeticiones: es la marca que tienes que superar la semana que viene.';
    return 'Mismo peso que la anterior. Es normal perder 1–2 repeticiones; si pierdes más de 3, descansa 30 s más.';
  }
  // cuántas te quedaban (portada) y tema
  const RIRFIX = ['Si era la última serie de un aislamiento, bien. En un compuesto, baja 5 % la carga en la siguiente serie.','Perfecto para la última serie. Si te pasa en la primera, baja 2,5 kg para llegar a todas las series.','Mantén el peso. Si la semana pasada fue igual, intenta una repetición más.','Si tu objetivo es RIR 1–2, sube 2,5–5 kg o haz 2 repeticiones más.','Sube 5–10 % de peso ya, en la siguiente serie. Esta no cuenta como serie efectiva.'];
  const RIRD = [
    { name:'Fallo técnico', feel:'La última repetición sale muy lenta o no sale con buena técnica.', when:'Solo en la última serie de un aislamiento (máquina, polea o mancuerna ligera). Nunca en sentadilla o peso muerto pesados.' },
    { name:'Te quedaba una', feel:'Sabes que salía una más, pero no dos. La velocidad cae mucho al final.', when:'Últimas series de compuestos y series principales de aislamiento.' },
    { name:'Te quedaban dos', feel:'Las dos últimas cuestan, la técnica sigue intacta.', when:'La zona donde haces casi todo el trabajo: primeras series de cada ejercicio.' },
    { name:'Te quedaban tres', feel:'Exigente pero cómodo; podrías seguir sin cambiar la técnica.', when:'Semana de adaptación, series de calentamiento y semana de descarga.' },
    { name:'Cuatro o más', feel:'Podrías hacer muchas más. Se siente como un calentamiento.', when:'No cuenta como serie efectiva. Sube el peso o haz más repeticiones.' }
  ];
  function drawRIR(r){
    const d = RIRD[r], tot = 10, done = tot - Math.min(r, 4);
    document.querySelectorAll('.rirg-sleeve button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.r === r)));
    $('#rgN').textContent = r >= 4 ? 'RIR 4+' : 'RIR ' + r; $('#rgName').textContent = d.name;
    const box = $('#rgReps'); box.replaceChildren(); box.dataset.r = r;
    for (let k = 0; k < tot; k++) box.append(el('i', k < done ? 'on' : 'res'));
    $('#rgCap').textContent = 'Ejemplo con un peso que te deja hacer 10: hiciste ' + done + (r ? ' y te quedaban ' + (r >= 4 ? '4 o más' : r) + '.' : ', no salía ninguna más.');
    $('#rgFeel').textContent = d.feel; $('#rgWhen').textContent = d.when; const fx = $('#rgFix'); if (fx) fx.textContent = RIRFIX[r];
    document.querySelectorAll('.rirg-sleeve button').forEach(x => { x.tabIndex = +x.dataset.r === r ? 0 : -1; });
  }
  document.querySelectorAll('.rirg-sleeve button').forEach(b => {
    b.addEventListener('click', () => drawRIR(+b.dataset.r));
    b.addEventListener('keydown', e => { const d = ['ArrowRight','ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 0; if (!d) return; e.preventDefault(); const n = Math.max(0, Math.min(4, +b.dataset.r + d)); drawRIR(n); const nb = document.querySelector('.rirg-sleeve button[data-r="'+n+'"]'); if (nb) nb.focus(); });
  });
  drawRIR(2);
  function drawTheme(){ const l = document.documentElement.dataset.theme === 'light', b = $('#themeBtn'); if (!b) return; b.textContent = l ? 'Oscuro' : 'Claro'; b.setAttribute('aria-label', l ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = l ? '#ECEDE9' : '#141618'; }
  if (!window.RIR_THEME) $('#themeBtn').addEventListener('click', () => { const n = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = n; try { localStorage.setItem('rir-theme', n); } catch(e){} drawTheme(); });
  drawTheme();
  // menú desplegable en pantallas estrechas (la app PHP lo inicia en layout.php; data-menu evita duplicarlo)
  (function(){ const n = document.querySelector('.nav'), b = n && n.querySelector('.nav-toggle'), m = n && n.querySelector('#navMenu'); if (!b || !m || n.dataset.menu) return; n.dataset.menu = '1';
    const set = o => { b.setAttribute('aria-expanded', String(o)); n.classList.toggle('open', o); };
    b.addEventListener('click', () => set(b.getAttribute('aria-expanded') !== 'true'));
    m.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && n.classList.contains('open')) { set(false); b.focus(); } });
    document.addEventListener('click', e => { if (n.classList.contains('open') && !n.contains(e.target)) set(false); });
  })();
  // copia de tus datos (sirve también para pasar de un teléfono a otro)
  $('#btnExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app:'rir', v:1, fecha:new Date().toISOString(), prog:S.prog, over:S.over, body:S.body, custom:CUSTOM, hist:histTodo() }, null, 1)], {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rir-mis-datos-'+new Date().toISOString().slice(0,10)+'.json'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  if (window.claude) { $('#btnExport').hidden = true; $('#btnImport').hidden = true; }   // en Claude los datos ya se guardan en tu cuenta
  // Un archivo puede venir editado o dañado: solo entra al historial lo que tiene la forma esperada
  const entradaValida = (k, e) => !!e && typeof e === 'object' && /^[a-z0-9-]{2,32}\|(\d{4}-\d{2}-\d{2}|[AL][a-z0-9.]{1,24})\|\d{1,2}$/.test(k) && k.startsWith(e.ej + '|')
    && typeof e.n === 'string' && (e.f === null || /^\d{4}-\d{2}-\d{2}$/.test(e.f)) && ['w','b','d'].every(c => Number.isInteger(e[c])) && Array.isArray(e.s) && e.s.length > 0 && e.s.length <= 20
    && e.s.every(x => Array.isArray(x) && Number.isFinite(x[0]) && x[0] >= 0 && x[0] <= 500 && Number.isInteger(x[1]) && x[1] >= 1 && x[1] <= 100);
  $('#btnImport').addEventListener('click', () => $('#fileImport').click());
  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (!d || d.app !== 'rir' || typeof d.prog !== 'object') throw 0;
      if (!confirm('Esto reemplaza el progreso guardado aquí por el del archivo. ¿Continuar?')) return;
      histArchivar();
      const nuevas = {}; Object.keys(d.hist || {}).forEach(k => { const e = d.hist[k]; if (!S.hist[k] && entradaValida(k, e)) S.hist[k] = nuevas[k] = e; }); histPoner(nuevas);
      S.prog = d.prog || {}; S.over = d.over || {}; S.body = Array.isArray(d.body) ? d.body : []; setPlan(d.custom);
      for (let w = 1; w <= 6; w++) S.prog['w'+w] = S.prog['w'+w] || {};
      const sinMedidas = !SALUD && S.body.length; if (!SALUD) S.body = [];
      persistAll(); renderAll();
      $('#importMsg').textContent = sinMedidas ? 'Datos importados, salvo las mediciones: falta tu autorización en Cuenta.' : 'Datos importados.';
    } catch(err) { $('#importMsg').textContent = 'Ese archivo no es una copia de RIR. Elige el .json que descargaste con "Descargar mis datos".'; }
  });
  initStore();
})();
