(function(){
  const DATA = JSON.parse(document.getElementById('plan-data').textContent);
  const BASE_PLAN = DATA.dias, SEM_BASE = DATA.sem; let SEM = SEM_BASE; let PLAN = BASE_PLAN; let CUSTOM = null;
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
    // ---------- nutrición: cálculos puros (tools/nutricion.js). Sin interfaz, sin red. El servidor repite `resumen` en src/nutricion.php (tests/fase7 comprueba que coinciden) ----------
  // Un vector de nutrientes es [kcal, proteína, carbohidratos, grasa, fibra] por 100 g de parte comestible. null = sin dato, nunca cero.
  function crearNutricion(BASE){
    const CAMPOS = ['kcal', 'p', 'c', 'g', 'fi'], ALIMENTOS = BASE ? BASE.alimentos : [], POR_ID = {}; ALIMENTOS.forEach(a => { POR_ID[a.id] = a; });
    const COMIDAS = { des: 'Desayuno', com: 'Comida', cen: 'Cena', col: 'Colaciones' }, ESTADOS = { c: 'crudo', h: 'cocido', l: 'listo para comer', '': 'sin indicar' };
    const LIM = { g: 5000, kcal: 950, macro: 100, ml: 10000, minObjetivo: 1200 };
    const r1 = n => Math.round(n * 10) / 10, FRAC = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };
    /** Número escrito por una persona: acepta coma o punto, fracciones («1/2», «1 1/2», «½») y la unidad detrás («100 g»). Lo demás es null, nunca un número a medias. */
    const num = x => {
      if (typeof x === 'number') return isFinite(x) ? x : null;
      const t = String(x == null ? '' : x).replace(/[½¼¾⅓⅔]/g, c => ' ' + FRAC[c]).trim().replace(',', '.').replace(/\s*(g|gr|ml|kcal)\.?$/i, ''), f = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(t);
      if (f) return +f[3] ? (+f[1] || 0) + f[2] / f[3] : null;
      return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : null;
    };
    const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

    /** Comprueba un vector escrito a mano o traído de fuera. Devuelve el vector o null. */
    function vector(v){
      if (!Array.isArray(v) || v.length !== 5) return null;
      const o = v.map(x => x === null || x === '' || x === undefined ? null : num(x));
      if (v.some((x, i) => x !== null && x !== '' && x !== undefined && o[i] === null)) return null;
      if (o[0] === null && o.slice(1, 4).every(x => x === null)) return null;                       // hace falta al menos un dato
      if (o[0] !== null && (o[0] < 0 || o[0] > LIM.kcal) || o.slice(1).some(x => x !== null && (x < 0 || x > LIM.macro))) return null;
      return (o[1] || 0) + (o[2] || 0) + (o[3] || 0) > 105 ? null : o;                              // en 100 g no caben más de 100 g (margen por redondeo)
    }
    /** Etiqueta de un envase: valores de una porción de `g` gramos → por 100 g. */
    const desdePorcion = (v, g) => { const n = num(g); if (!n || n <= 0 || n > LIM.g || !Array.isArray(v)) return null; return vector(v.map(x => x === null || x === '' || x === undefined ? null : (num(x) === null ? 'x' : Math.round(num(x) / n * 1e4) / 100))); };
    /** Energía que saldría de los macronutrientes (4, 4 y 9 kcal por gramo): solo sirve para avisar de un posible error al copiar. */
    const kcalDeMacros = v => v[1] === null || v[2] === null || v[3] === null ? null : Math.round(v[1] * 4 + v[2] * 4 + v[3] * 9);
    function avisoVector(v){
      const k = kcalDeMacros(v); if (k === null || v[0] === null) return '';
      return Math.abs(k - v[0]) > Math.max(25, v[0] * 0.25) ? 'Las calorías (' + v[0] + ') no cuadran con los macronutrientes (≈ ' + k + '). Revisa la etiqueta; con mucha fibra, alcohol o edulcorantes puede ser normal.' : '';
    }
    const porGramos = (v, g) => v.map(x => x === null ? null : x * g / 100);
    /** Suma de porciones [{v, g}]. `falta[i]` dice en cuántas no había dato de ese nutriente. */
    function sumar(items){
      const t = [0, 0, 0, 0, 0], falta = [0, 0, 0, 0, 0];
      items.forEach(x => porGramos(x.v, x.g).forEach((n, i) => { if (n === null) falta[i]++; else t[i] += n; }));
      return { t: t.map((n, i) => i ? r1(n) : Math.round(n)), falta, n: items.length };
    }
    /** Gramos de «cantidad × unidad». Sin unidad, la cantidad ya son gramos. */
    function gramos(alimento, cantidad, unidad){
      const n = num(cantidad); if (n === null || n <= 0) return null;
      const u = unidad === '' || unidad == null ? null : ((alimento && alimento.u) || [])[+unidad]; if (unidad !== '' && unidad != null && !u) return null;
      const g = r1(u ? n * u[1] : n); return g > 0 && g <= LIM.g ? g : null;
    }
    /** Receta: el peso ya cocinado reparte los nutrientes; sin él se usa la suma de los ingredientes. */
    function receta(r){
      const s = sumar(r.i), crudo = r1(r.i.reduce((a, x) => a + x.g, 0)), peso = r.tot || crudo, rac = r.rac || 1;
      const suma = [0, 1, 2, 3, 4].map(i => r.i.reduce((n, x) => n + (x.v[i] || 0) * x.g / 100, 0));   // sin redondear antes de repartir
      const v = suma.map((n, i) => s.falta[i] ? null : Math.round(n / peso * 1e4) / 100);   // un dato que falta en un ingrediente falta en la receta
      if (v[0] !== null) v[0] = r1(v[0]);
      return { v, peso, crudo, racion: r1(peso / rac), total: s };
    }
    function buscar(q, extra){
      const p = norm(q).split(/\s+/).filter(Boolean); if (!p.length) return [];
      const pun = a => { const n = norm(a.n); return p.every(w => n.includes(w)) ? (n.startsWith(p[0]) ? 0 : n.split(/[\s,(]+/).some(w => w.startsWith(p[0])) ? 1 : 2) : 9; };
      return (extra || []).concat(ALIMENTOS).map(a => [pun(a), a]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].n.length - b[1].n.length || a[1].n.localeCompare(b[1].n, 'es')).map(x => x[1]);
    }

    // ---- diario ----
    const deDia = (regs, f) => Object.keys(regs).filter(k => k.startsWith('d|' + f + '|')).sort().map(k => Object.assign({ k }, regs[k]));
    const masDias = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    /** Media de los días CON registro entre los últimos `n`. No interpreta los días vacíos: no se sabe si no se comió o no se anotó. */
    function resumen(regs, hoy, n){
      const desde = masDias(hoy, 1 - n), dias = {}, agua = [];
      Object.keys(regs).forEach(k => { const p = k.split('|'); if (p[1] < desde || p[1] > hoy) return; if (p[0] === 'd') (dias[p[1]] = dias[p[1]] || []).push(regs[k]); else if (p[0] === 'h' && regs[k].ml > 0) agua.push(regs[k].ml); });
      const f = Object.keys(dias).sort(), s = f.map(d => sumar(dias[d])), media = [0, 1, 2, 3, 4].map(i => { if (!s.length) return null; const m = s.reduce((a, x) => a + x.t[i], 0) / s.length; return i ? r1(m) : Math.round(m); });
      return { desde, hasta: hoy, dias: f.length, de: n, media, falta: [0, 1, 2, 3, 4].map(i => s.reduce((a, x) => a + x.falta[i], 0)), agua: agua.length ? Math.round(agua.reduce((a, b) => a + b, 0) / agua.length) : null, diasAgua: agua.length };
    }

    // ---- energía de mantenimiento: orientativa ----
    const ACTIVIDAD = [[1.2, 'Casi todo el día sentado'], [1.375, 'Entreno 1–3 días por semana'], [1.55, 'Entreno 3–5 días por semana'], [1.725, 'Entreno 6 días o mi trabajo es físico']];
    /** Mifflin-St Jeor (1990) × factor de actividad. Es un promedio de población: se devuelve un intervalo de ±10 %. Solo adultos. */
    function energia(o){
      const kg = num(o.kg), cm = num(o.cm), edad = num(o.edad), f = num(o.actividad);
      if (!o.adulto || kg === null || cm === null || edad === null || edad < 18 || edad > 80 || kg < 35 || kg > 250 || cm < 130 || cm > 220 || !ACTIVIDAD.some(a => a[0] === f) || !['h', 'm'].includes(o.sexo)) return null;
      const reposo = 10 * kg + 6.25 * cm - 5 * edad + (o.sexo === 'h' ? 5 : -161), m = reposo * f, d = n => Math.round(n / 10) * 10;
      return { reposo: d(reposo), centro: d(m), desde: d(m * 0.9), hasta: d(m * 1.1) };
    }
    /** Mantenimiento según lo anotado: ingesta media menos lo que explica el cambio de peso (≈ 7700 kcal por kilo, aproximación). */
    function energiaObservada(regs, pesos, hoy){
      const n = 28, r = resumen(regs, hoy, n), p = (pesos || []).filter(x => x.kg > 0 && x.d >= r.desde && x.d <= hoy).map(x => ({ t: Date.parse(x.d) / 864e5, kg: x.kg }));
      if (r.dias < 14 || r.falta[0] || p.length < 4 || Math.max(...p.map(x => x.t)) - Math.min(...p.map(x => x.t)) < 14) return null;
      const mt = p.reduce((a, x) => a + x.t, 0) / p.length, mk = p.reduce((a, x) => a + x.kg, 0) / p.length, b = p.reduce((a, x) => a + (x.t - mt) * (x.kg - mk), 0) / p.reduce((a, x) => a + (x.t - mt) ** 2, 0);
      const c = r.media[0] - b * 7700, d = x => Math.round(x / 10) * 10; return c < 800 || c > 7000 ? null : { centro: d(c), desde: d(c * 0.9), hasta: d(c * 1.1), dias: r.dias, pesos: p.length, porSemana: Math.round(b * 700) / 100 };
    }
    /** Objetivos: los escribe la persona. La app no los propone por debajo de nada; rechaza cifras muy bajas y avisa de las que se alejan. */
    function objetivo(o){
      const x = { cal: o.cal ? 1 : 0 }, errores = [], avisos = [], lim = { k: [LIM.minObjetivo, 7000], p: [20, 400], h: [20, 1000], g: [15, 300], a: [250, 6000] };
      const nombre = { k: 'Calorías', p: 'Proteína', h: 'Carbohidratos', g: 'Grasa', a: 'Agua' };
      Object.keys(lim).forEach(c => { if (o[c] === '' || o[c] == null) return; const n = num(o[c]); if (n === null || n < lim[c][0] || n > lim[c][1]) errores.push(nombre[c] + ': entre ' + lim[c][0] + ' y ' + lim[c][1] + (c === 'k' ? '. Por debajo de ' + lim.k[0] + ' kcal al día hace falta el seguimiento de un profesional de la salud.' : '.')); else x[c] = Math.round(n); });
      const m = num(o.m); if (m !== null && m >= 800 && m <= 7000) x.m = Math.round(m);
      if (x.k && x.m && x.k < x.m * 0.85) avisos.push('Es más de un 15 % menos que tu mantenimiento estimado. Un cambio así conviene hacerlo con un profesional de la nutrición.');
      if (x.k && x.p && x.h && x.g) { const s = x.p * 4 + x.h * 4 + x.g * 9; if (Math.abs(s - x.k) > x.k * 0.1) avisos.push('Tus macronutrientes suman ≈ ' + s + ' kcal y tu objetivo es ' + x.k + '.'); }
      return { o: x, errores, avisos };
    }

    // ---- fuentes externas (códigos de barras, reconocimiento): solo la interfaz. No hay ninguna conectada, y sin conectar no se ofrece ----
    const fuentes = {};
    /** f = { tipo: 'codigo' | 'foto', nombre, buscar: async entrada → { n, v: vector por 100 g, u?, e? } | null } */
    function conectar(f){ if (!f || !['codigo', 'foto'].includes(f.tipo) || typeof f.buscar !== 'function' || !f.nombre) throw new Error('fuente no válida'); fuentes[f.tipo] = f; }
    async function consultar(tipo, entrada){
      const f = fuentes[tipo]; if (!f) return { error: 'sin_fuente' };
      let x; try { x = await f.buscar(entrada); } catch (e) { return { error: 'fuente_no_disponible' }; }
      if (!x) return { error: 'sin_resultado' };
      const v = vector(x.v); return v && x.n ? { alimento: { n: String(x.n).slice(0, 120), v, e: ESTADOS[x.e] ? x.e : '', u: [] }, fuente: f.nombre, confirmar: true } : { error: 'datos_no_validos' };
    }
    return { CAMPOS, COMIDAS, ESTADOS, ALIMENTOS, GRUPOS: BASE ? BASE.grupos : [], FUENTE: BASE ? BASE.fuente : {}, LIM, ACTIVIDAD, porId: id => POR_ID[id] || null, num, vector, desdePorcion, avisoVector, porGramos, sumar, gramos, receta, buscar, deDia, masDias, resumen, energia, energiaObservada, objetivo, conectar, consultar, fuentes: () => Object.keys(fuentes) };
  }
  const NUT = crearNutricion({"fuente":{"nombre":"USDA National Nutrient Database for Standard Reference, Release 28","cita":"US Department of Agriculture, Agricultural Research Service, Nutrient Data Laboratory. USDA National Nutrient Database for Standard Reference, Release 28. Version Current: September 2015.","nota":"Valores por 100 g de parte comestible. Son promedios de alimentos vendidos en Estados Unidos: una marca o receta mexicana puede ser distinta; si tienes la etiqueta, usa la etiqueta. Los platillos «de restaurante» son promedios de restaurantes mexicanos y latinos de Estados Unidos: la receta y la porción cambian mucho de un lugar a otro."},"grupos":["Tortillas y maíz","Frijoles y legumbres","Verduras, nopales y chiles","Frutas","Cereales, papa y pan","Huevo, leche y quesos","Carnes, pollo y pescado","Platillos preparados","Semillas, grasas y otros"],"alimentos":[{"id":"u18363","n":"Tortilla de maíz","e":"l","g":0,"v":[218,5.7,44.64,2.85,6.3],"u":[["tortilla para enchilada",19]],"d":"Tortillas, ready-to-bake or -fry, corn","mx":1},{"id":"u18364","n":"Tortilla de harina de trigo","e":"l","g":0,"v":[306,8.2,49.38,7.99,3.5],"u":[["tortilla",48]],"d":"Tortillas, ready-to-bake or -fry, flour, refrigerated","mx":1},{"id":"u28295","n":"Tortilla de trigo integral","e":"l","g":0,"v":[310,9.76,45.89,9.76,9.8],"u":[["tortilla",41]],"d":"Tortillas, ready-to-bake or -fry, whole wheat","mx":1},{"id":"u18952","n":"Tostada de maíz","e":"l","g":0,"v":[474,6.15,64.43,23.38,5.8],"u":[["pieza",12.3]],"d":"Tostada shells, corn","mx":1},{"id":"u20019","n":"Harina de maíz nixtamalizado (masa, en polvo)","e":"c","g":0,"v":[363,8.46,76.59,3.69,6.4],"u":[["taza",114]],"d":"Corn flour, masa, unenriched, white","mx":1},{"id":"u20316","n":"Harina de maíz blanco integral (sin nixtamalizar)","e":"c","g":0,"v":[361,6.93,76.85,3.86,7.3],"u":[["taza",117]],"d":"Corn flour, whole-grain, white","mx":1},{"id":"u20315","n":"Harina de maíz azul integral","e":"c","g":0,"v":[364,8.75,73.89,5.09,8.4],"u":[["cucharada",6.9]],"d":"Corn flour, whole-grain, blue (harina de maiz morado)","mx":1},{"id":"u20314","n":"Maíz blanco en grano, seco","e":"c","g":0,"v":[365,9.42,74.26,4.74,null],"u":[["taza",166]],"d":"Corn grain, white","mx":1},{"id":"u20030","n":"Maíz pozolero en lata, blanco","e":"l","g":0,"v":[72,1.48,14.26,0.88,2.5],"u":[["taza",165]],"d":"Hominy, canned, white","mx":1},{"id":"u11167","n":"Elote amarillo","e":"c","g":0,"v":[86,3.27,18.7,1.35,2.0],"u":[["taza",145],["elote grande",143]],"d":"Corn, sweet, yellow, raw","mx":1},{"id":"u11168","n":"Elote amarillo hervido","e":"h","g":0,"v":[96,3.41,20.98,1.5,2.4],"u":[["elote chico",89],["elote mediano",103]],"d":"Corn, sweet, yellow, cooked, boiled, drained, without salt","mx":1},{"id":"u19056","n":"Totopos de maíz blanco, salados","e":"l","g":0,"v":[472,7.1,67.78,20.68,5.4],"u":[],"d":"Snacks, tortilla chips, plain, white corn, salted","mx":1},{"id":"u43566","n":"Totopos de maíz horneados con menos aceite","e":"l","g":0,"v":[465,8.7,73.4,15.2,5.7],"u":[],"d":"Snacks, tortilla chips, light (baked with less oil)","mx":1},{"id":"u18360","n":"Tortilla de maíz tostada en forma de taco","e":"l","g":0,"v":[476,6.41,63.49,21.79,6.7],"u":[["pieza",12.9]],"d":"Taco shells, baked","mx":1},{"id":"u36411","n":"Tamal","e":"l","g":0,"v":[186,3.48,26.68,7.21,3.2],"u":[["pieza",166]],"d":"Restaurant, Latino, tamale, corn","mx":1},{"id":"u16014","n":"Frijol negro, seco","e":"c","g":1,"v":[341,21.6,62.36,1.42,15.5],"u":[["taza",194],["cucharada",12.1]],"d":"Beans, black, mature seeds, raw","mx":1},{"id":"u16015","n":"Frijol negro cocido","e":"h","g":1,"v":[132,8.86,23.71,0.54,8.7],"u":[["taza",172]],"d":"Beans, black, mature seeds, cooked, boiled, without salt","mx":1},{"id":"u16042","n":"Frijol pinto, seco","e":"c","g":1,"v":[347,21.42,62.55,1.23,15.5],"u":[["taza",193],["cucharada",12]],"d":"Beans, pinto, mature seeds, raw","mx":1},{"id":"u16043","n":"Frijol pinto cocido","e":"h","g":1,"v":[143,9.01,26.22,0.65,9.0],"u":[["taza",171],["cucharada",10.6]],"d":"Beans, pinto, mature seeds, cooked, boiled, without salt","mx":1},{"id":"u16103","n":"Frijoles refritos en lata","e":"l","g":1,"v":[90,4.98,13.55,2.01,3.7],"u":[["taza",238]],"d":"Refried beans, canned, traditional style (includes USDA commodity)","mx":1},{"id":"u16052","n":"Haba seca","e":"c","g":1,"v":[341,26.12,58.29,1.53,25.0],"u":[["taza",150],["cucharada",9.4]],"d":"Broadbeans (fava beans), mature seeds, raw","mx":1},{"id":"u16053","n":"Haba seca cocida","e":"h","g":1,"v":[110,7.6,19.65,0.4,5.4],"u":[["taza",170]],"d":"Broadbeans (fava beans), mature seeds, cooked, boiled, without salt","mx":1},{"id":"u16069","n":"Lenteja, seca","e":"c","g":1,"v":[352,24.63,63.35,1.06,10.7],"u":[["taza",192],["cucharada",12]],"d":"Lentils, raw"},{"id":"u16070","n":"Lenteja cocida","e":"h","g":1,"v":[116,9.02,20.13,0.38,7.9],"u":[["taza",198],["cucharada",12.3]],"d":"Lentils, mature seeds, cooked, boiled, without salt"},{"id":"u16056","n":"Garbanzo, seco","e":"c","g":1,"v":[378,20.47,62.95,6.04,12.2],"u":[["taza",200],["cucharada",12.5]],"d":"Chickpeas (garbanzo beans, bengal gram), mature seeds, raw"},{"id":"u16057","n":"Garbanzo cocido","e":"h","g":1,"v":[164,8.86,27.42,2.59,7.6],"u":[["taza",164]],"d":"Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt"},{"id":"u16108","n":"Soya, seca","e":"c","g":1,"v":[446,36.49,30.16,19.94,9.3],"u":[["taza",186]],"d":"Soybeans, mature seeds, raw"},{"id":"u16109","n":"Soya cocida","e":"h","g":1,"v":[172,18.21,8.36,8.97,6.0],"u":[["taza",172],["cucharada",10.7]],"d":"Soybeans, mature cooked, boiled, without salt"},{"id":"u16018","n":"Frijol negro en lata, con su líquido","e":"l","g":1,"v":[91,6.03,16.55,0.29,6.9],"u":[["taza",240]],"d":"Beans, black turtle, mature seeds, canned","mx":1},{"id":"u16146","n":"Frijol pinto en lata, escurrido","e":"l","g":1,"v":[114,6.99,20.22,0.9,5.5],"u":[],"d":"Beans, pinto, canned, drained solids","mx":1},{"id":"u16358","n":"Garbanzo en lata, escurrido","e":"l","g":1,"v":[139,7.05,22.53,2.77,6.4],"u":[],"d":"Chickpeas (garbanzo beans, bengal gram), mature seeds, canned, drained solids"},{"id":"u11963","n":"Nopal","e":"c","g":2,"v":[16,1.32,3.33,0.09,2.2],"u":[["taza en rebanadas",86]],"d":"Nopales, raw","mx":1},{"id":"u11964","n":"Nopal cocido","e":"h","g":2,"v":[15,1.35,3.28,0.05,2.0],"u":[["taza",149],["penca",29]],"d":"Nopales, cooked, without salt","mx":1},{"id":"u11149","n":"Chayote","e":"c","g":2,"v":[19,0.82,4.51,0.13,1.7],"u":[["taza en trozos",132],["chayote",203]],"d":"Chayote, fruit, raw","mx":1},{"id":"u11150","n":"Chayote hervido","e":"h","g":2,"v":[24,0.62,5.09,0.48,2.8],"u":[["taza en trozos",160]],"d":"Chayote, fruit, cooked, boiled, drained, without salt","mx":1},{"id":"u11603","n":"Jícama","e":"c","g":2,"v":[38,0.72,8.82,0.09,4.9],"u":[["taza en rebanadas",120],["taza",130]],"d":"Yambean (jicama), raw","mx":1},{"id":"u11954","n":"Tomate verde (tomatillo)","e":"c","g":2,"v":[32,0.96,5.84,1.02,1.9],"u":[["pieza mediana",34],["taza en trozos",132]],"d":"Tomatillos, raw","mx":1},{"id":"u11529","n":"Jitomate rojo","e":"c","g":2,"v":[18,0.88,3.89,0.2,1.2],"u":[["taza en trozos",180]],"d":"Tomatoes, red, ripe, raw, year round average","mx":1},{"id":"u11282","n":"Cebolla","e":"c","g":2,"v":[40,1.1,9.34,0.1,1.7],"u":[["taza en trozos",160],["taza en rebanadas",115]],"d":"Onions, raw"},{"id":"u11165","n":"Cilantro","e":"c","g":2,"v":[23,2.13,3.67,0.52,2.8],"u":[["taza",16],["ramita",2.2]],"d":"Coriander (cilantro) leaves, raw","mx":1},{"id":"u11984","n":"Epazote","e":"c","g":2,"v":[32,0.33,7.44,0.52,3.8],"u":[["cucharada",0.8],["ramita",2]],"d":"Epazote, raw","mx":1},{"id":"u11427","n":"Verdolagas","e":"c","g":2,"v":[20,2.03,3.39,0.36,null],"u":[["taza",43]],"d":"Purslane, raw","mx":1},{"id":"u11428","n":"Verdolagas hervidas","e":"h","g":2,"v":[18,1.49,3.55,0.19,null],"u":[["taza",115]],"d":"Purslane, cooked, boiled, drained, without salt","mx":1},{"id":"u11416","n":"Flor de calabaza","e":"c","g":2,"v":[15,1.03,3.28,0.07,null],"u":[["taza",33],["flor",2]],"d":"Pumpkin flowers, raw","mx":1},{"id":"u11417","n":"Flor de calabaza hervida","e":"h","g":2,"v":[15,1.09,3.3,0.08,0.9],"u":[["taza",134]],"d":"Pumpkin flowers, cooked, boiled, drained, without salt","mx":1},{"id":"u11962","n":"Chile seco (secado al sol)","e":"l","g":2,"v":[324,10.58,69.86,5.81,28.7],"u":[["taza",37],["chile",0.5]],"d":"Peppers, hot chile, sun-dried","mx":1},{"id":"u11604","n":"Jícama hervida","e":"h","g":2,"v":[38,0.72,8.82,0.09,null],"u":[],"d":"Yambean (jicama), cooked, boiled, drained, without salt","mx":1},{"id":"u11088","n":"Haba verde","e":"c","g":2,"v":[72,5.6,11.7,0.6,4.2],"u":[["taza",109]],"d":"Broadbeans, immature seeds, raw","mx":1},{"id":"u11089","n":"Haba verde hervida","e":"h","g":2,"v":[62,4.8,10.1,0.5,3.6],"u":[],"d":"Broadbeans, immature seeds, cooked, boiled, drained, without salt","mx":1},{"id":"u11134","n":"Yuca","e":"c","g":2,"v":[160,1.36,38.06,0.28,1.8],"u":[["taza",206]],"d":"Cassava, raw","mx":1},{"id":"u11477","n":"Calabacita (zucchini)","e":"c","g":2,"v":[17,1.21,3.11,0.32,1.0],"u":[["taza en trozos",124],["taza en rebanadas",113]],"d":"Squash, summer, zucchini, includes skin, raw","mx":1},{"id":"u11478","n":"Calabacita hervida","e":"h","g":2,"v":[15,1.14,2.69,0.36,1.0],"u":[["taza en rebanadas",180],["taza en puré",240]],"d":"Squash, summer, zucchini, includes skin, cooked, boiled, drained, without salt","mx":1},{"id":"u11979","n":"Chile jalapeño","e":"c","g":2,"v":[29,0.91,6.5,0.37,2.8],"u":[["taza en rebanadas",90],["chile",14]],"d":"Peppers, jalapeno, raw","mx":1},{"id":"u11977","n":"Chile serrano","e":"c","g":2,"v":[32,1.74,6.7,0.44,3.7],"u":[["taza en trozos",105],["chile",6.1]],"d":"Peppers, serrano, raw","mx":1},{"id":"u11978","n":"Chile ancho seco","e":"c","g":2,"v":[281,11.86,51.42,8.2,21.6],"u":[["chile",17]],"d":"Peppers, ancho, dried","mx":1},{"id":"u11982","n":"Chile pasilla seco","e":"c","g":2,"v":[345,12.35,51.13,15.85,26.8],"u":[["chile",7]],"d":"Peppers, pasilla, dried","mx":1},{"id":"u11632","n":"Chile jalapeño en lata","e":"l","g":2,"v":[27,0.92,4.74,0.94,2.6],"u":[["taza en trozos",136],["taza en rebanadas",104]],"d":"Peppers, jalapeno, canned, solids and liquids","mx":1},{"id":"u11333","n":"Pimiento verde","e":"c","g":2,"v":[20,0.86,4.64,0.17,1.7],"u":[["taza en trozos",149],["taza en rebanadas",92]],"d":"Peppers, sweet, green, raw"},{"id":"u06164","n":"Salsa mexicana lista para servir","e":"l","g":2,"v":[29,1.52,6.64,0.17,1.9],"u":[["cucharada",18],["taza",260]],"d":"Sauce, salsa, ready-to-serve","mx":1},{"id":"u27047","n":"Salsa verde lista para servir","e":"l","g":2,"v":[38,1.13,6.36,0.89,1.9],"u":[["cucharada",15]],"d":"Sauce, salsa, verde, ready-to-serve","mx":1},{"id":"u11251","n":"Lechuga romana","e":"c","g":2,"v":[17,1.23,3.29,0.3,2.1],"u":[["taza deshebrada o picada",47],["hoja",6]],"d":"Lettuce, cos or romaine, raw"},{"id":"u11457","n":"Espinaca","e":"c","g":2,"v":[23,2.86,3.63,0.39,2.2],"u":[["taza",30]],"d":"Spinach, raw"},{"id":"u11458","n":"Espinaca hervida","e":"h","g":2,"v":[23,2.97,3.75,0.26,2.4],"u":[["taza",180]],"d":"Spinach, cooked, boiled, drained, without salt"},{"id":"u11090","n":"Brócoli","e":"c","g":2,"v":[34,2.82,6.64,0.37,2.6],"u":[["taza en trozos",91]],"d":"Broccoli, raw"},{"id":"u11091","n":"Brócoli hervido","e":"h","g":2,"v":[35,2.38,7.18,0.41,3.3],"u":[["taza en trozos",156]],"d":"Broccoli, cooked, boiled, drained, without salt"},{"id":"u11124","n":"Zanahoria","e":"c","g":2,"v":[41,0.93,9.58,0.24,2.8],"u":[["taza en trozos",128],["taza rallada",110]],"d":"Carrots, raw"},{"id":"u11125","n":"Zanahoria hervida","e":"h","g":2,"v":[35,0.76,8.22,0.18,3.0],"u":[["cucharada",9.7],["taza en rebanadas",156]],"d":"Carrots, cooked, boiled, drained, without salt"},{"id":"u11205","n":"Pepino con cáscara","e":"c","g":2,"v":[15,0.65,3.63,0.11,0.5],"u":[["taza en rebanadas",104],["pepino",301]],"d":"Cucumber, with peel, raw"},{"id":"u09037","n":"Aguacate","e":"c","g":3,"v":[160,2.0,8.53,14.66,6.7],"u":[["taza en trozos",150],["taza en puré",230]],"d":"Avocados, raw, all commercial varieties","mx":1},{"id":"u09176","n":"Mango","e":"c","g":3,"v":[60,0.82,14.98,0.38,1.6],"u":[["taza en trozos",165],["pieza sin cáscara ni hueso",336]],"d":"Mangos, raw","mx":1},{"id":"u09226","n":"Papaya","e":"c","g":3,"v":[43,0.47,10.82,0.26,1.7],"u":[["taza en trozos",145],["taza en puré",230]],"d":"Papayas, raw","mx":1},{"id":"u09139","n":"Guayaba","e":"c","g":3,"v":[68,2.55,14.32,0.95,5.4],"u":[["taza",165],["pieza sin cáscara ni hueso",55]],"d":"Guavas, common, raw","mx":1},{"id":"u09314","n":"Zapote mamey","e":"c","g":3,"v":[124,1.45,32.1,0.46,5.4],"u":[["taza en trozos",175],["pieza sin cáscara ni hueso",558]],"d":"Sapote, mamey, raw","mx":1},{"id":"u09322","n":"Tamarindo","e":"c","g":3,"v":[239,2.8,62.5,0.6,5.1],"u":[["taza",120],["pieza",2]],"d":"Tamarinds, raw","mx":1},{"id":"u09287","n":"Tuna (fruta del nopal)","e":"c","g":3,"v":[41,0.73,9.57,0.51,3.6],"u":[["taza",149],["pieza sin cáscara ni hueso",103]],"d":"Prickly pears, raw","mx":1},{"id":"u09062","n":"Chirimoya","e":"c","g":3,"v":[75,1.57,17.71,0.68,3.0],"u":[["taza en trozos",160]],"d":"Cherimoya, raw","mx":1},{"id":"u09447","n":"Plátano macho maduro frito, de restaurante","e":"h","g":3,"v":[236,1.42,40.77,7.51,3.2],"u":[["taza",169]],"d":"Plantains, yellow, fried, Latino restaurant","mx":1},{"id":"u09311","n":"Flor de jamaica fresca","e":"c","g":3,"v":[49,0.96,11.31,0.64,null],"u":[],"d":"Roselle, raw","mx":1},{"id":"u09277","n":"Plátano macho","e":"c","g":3,"v":[122,1.3,31.89,0.37,2.3],"u":[["taza en rebanadas",148],["pieza mediana",179]],"d":"Plantains, raw","mx":1},{"id":"u09278","n":"Plátano macho cocido","e":"h","g":3,"v":[116,0.79,31.15,0.18,2.3],"u":[["taza en puré",200],["taza en rebanadas",154]],"d":"Plantains, cooked","mx":1},{"id":"u09040","n":"Plátano","e":"c","g":3,"v":[89,1.09,22.84,0.33,2.6],"u":[["taza en puré",225],["taza en rebanadas",150]],"d":"Bananas, raw"},{"id":"u09003","n":"Manzana con cáscara","e":"c","g":3,"v":[52,0.26,13.81,0.17,2.4],"u":[["taza en trozos",125],["taza en rebanadas",109]],"d":"Apples, raw, with skin"},{"id":"u09200","n":"Naranja","e":"c","g":3,"v":[47,0.94,11.75,0.12,2.4],"u":[["taza en gajos",180],["pieza grande",184]],"d":"Oranges, raw, all commercial varieties"},{"id":"u09266","n":"Piña","e":"c","g":3,"v":[50,0.54,13.12,0.12,1.4],"u":[["taza en trozos",165]],"d":"Pineapple, raw, all varieties","mx":1},{"id":"u09326","n":"Sandía","e":"c","g":3,"v":[30,0.61,7.55,0.15,0.4],"u":[["taza en bolitas",154],["taza en trozos",152]],"d":"Watermelon, raw"},{"id":"u09181","n":"Melón cantaloupe","e":"c","g":3,"v":[34,0.84,8.16,0.19,0.9],"u":[["taza en bolitas",177],["taza en trozos",160]],"d":"Melons, cantaloupe, raw"},{"id":"u09316","n":"Fresa","e":"c","g":3,"v":[32,0.67,7.68,0.3,2.0],"u":[["taza en mitades",152],["taza en puré",232]],"d":"Strawberries, raw"},{"id":"u09132","n":"Uva","e":"c","g":3,"v":[69,0.72,18.1,0.16,0.9],"u":[["taza",151]],"d":"Grapes, red or green (European type, such as Thompson seedless), raw"},{"id":"u09159","n":"Limón verde","e":"c","g":3,"v":[30,0.7,10.54,0.2,2.8],"u":[["pieza",67]],"d":"Limes, raw","mx":1},{"id":"u09252","n":"Pera","e":"c","g":3,"v":[57,0.36,15.23,0.14,3.1],"u":[["taza en rebanadas",140],["taza en trozos",161]],"d":"Pears, raw"},{"id":"u20444","n":"Arroz blanco de grano largo, crudo","e":"c","g":4,"v":[365,7.13,79.95,0.66,1.3],"u":[["taza",185]],"d":"Rice, white, long-grain, regular, raw, unenriched"},{"id":"u20445","n":"Arroz blanco de grano largo, cocido","e":"h","g":4,"v":[130,2.69,28.17,0.28,0.4],"u":[["taza",158]],"d":"Rice, white, long-grain, regular, unenriched, cooked without salt"},{"id":"u20036","n":"Arroz integral, crudo","e":"c","g":4,"v":[367,7.54,76.25,3.2,3.6],"u":[["taza",185]],"d":"Rice, brown, long-grain, raw"},{"id":"u20037","n":"Arroz integral, cocido","e":"h","g":4,"v":[123,2.74,25.58,0.97,1.6],"u":[["taza",202]],"d":"Rice, brown, long-grain, cooked"},{"id":"u08120","n":"Avena en hojuelas, seca","e":"c","g":4,"v":[379,13.15,67.7,6.52,10.1],"u":[["taza",81]],"d":"Cereals, oats, regular and quick, not fortified, dry"},{"id":"u08121","n":"Avena cocida con agua","e":"h","g":4,"v":[71,2.54,12.0,1.52,1.7],"u":[["taza",234],["cucharada",14.6]],"d":"Cereals, oats, regular and quick, unenriched, cooked with water (includes boiling and microwaving), without salt"},{"id":"u20001","n":"Amaranto en grano, crudo","e":"c","g":4,"v":[371,13.56,65.25,7.02,6.7],"u":[["taza",193]],"d":"Amaranth grain, uncooked","mx":1},{"id":"u20002","n":"Amaranto en grano, cocido","e":"h","g":4,"v":[102,3.8,18.69,1.58,2.1],"u":[["taza",246]],"d":"Amaranth grain, cooked","mx":1},{"id":"u20120","n":"Pasta, seca","e":"c","g":4,"v":[371,13.04,74.67,1.51,3.2],"u":[["taza de espagueti",91]],"d":"Pasta, dry, enriched"},{"id":"u20121","n":"Pasta cocida","e":"h","g":4,"v":[158,5.8,30.86,0.93,1.8],"u":[["taza de espagueti",124]],"d":"Pasta, cooked, enriched, without added salt"},{"id":"u20035","n":"Quinoa, cruda","e":"c","g":4,"v":[368,14.12,64.16,6.07,7.0],"u":[["taza",170]],"d":"Quinoa, uncooked"},{"id":"u20137","n":"Quinoa cocida","e":"h","g":4,"v":[120,4.4,21.3,1.92,2.8],"u":[["taza",185]],"d":"Quinoa, cooked"},{"id":"u11352","n":"Papa con piel","e":"c","g":4,"v":[77,2.05,17.49,0.09,2.1],"u":[["taza en trozos",150],["papa grande",369]],"d":"Potatoes, flesh and skin, raw"},{"id":"u11367","n":"Papa hervida sin piel","e":"h","g":4,"v":[86,1.71,20.01,0.1,1.8],"u":[["taza",156],["pieza grande",300]],"d":"Potatoes, boiled, cooked without skin, flesh, without salt"},{"id":"u11507","n":"Camote","e":"c","g":4,"v":[86,1.57,20.12,0.05,3.0],"u":[["taza en trozos",133],["camote",130]],"d":"Sweet potato, raw, unprepared","mx":1},{"id":"u11510","n":"Camote hervido, sin piel","e":"h","g":4,"v":[76,1.37,17.72,0.14,2.5],"u":[["taza en puré",328],["pieza mediana",151]],"d":"Sweet potato, cooked, boiled, without skin","mx":1},{"id":"u18069","n":"Pan de caja blanco","e":"l","g":4,"v":[266,8.85,49.42,3.33,2.7],"u":[["rebanada",29]],"d":"Bread, white, commercially prepared (includes soft bread crumbs)"},{"id":"u18075","n":"Pan de caja integral","e":"l","g":4,"v":[252,12.45,42.71,3.5,6.0],"u":[["rebanada",32]],"d":"Bread, whole-wheat, commercially prepared"},{"id":"u18349","n":"Pan tipo francés","e":"l","g":4,"v":[277,8.6,50.2,4.3,3.2],"u":[["pieza",38]],"d":"Rolls, french"},{"id":"u18955","n":"Pan dulce","e":"l","g":4,"v":[367,9.42,56.38,11.58,2.3],"u":[["rebanada",63]],"d":"Bread, pan dulce, sweet yeast bread","mx":1},{"id":"u01123","n":"Huevo entero","e":"c","g":5,"v":[143,12.56,0.72,9.51,0.0],"u":[["pieza grande",50],["pieza extragrande",56]],"d":"Egg, whole, raw, fresh"},{"id":"u01129","n":"Huevo duro","e":"h","g":5,"v":[155,12.58,1.12,10.61,0.0],"u":[["taza en trozos",136],["cucharada",8.5]],"d":"Egg, whole, cooked, hard-boiled"},{"id":"u01132","n":"Huevo revuelto","e":"h","g":5,"v":[149,9.99,1.61,10.98,0.0],"u":[["pieza grande",61],["cucharada",13.7]],"d":"Egg, whole, cooked, scrambled"},{"id":"u01124","n":"Clara de huevo","e":"c","g":5,"v":[52,10.9,0.73,0.17,0.0],"u":[["pieza grande",33],["taza",243]],"d":"Egg, white, raw, fresh"},{"id":"u01077","n":"Leche entera","e":"l","g":5,"v":[61,3.15,4.8,3.25,0.0],"u":[["taza",244]],"d":"Milk, whole, 3.25% milkfat, with added vitamin D"},{"id":"u01079","n":"Leche semidescremada (2 % de grasa)","e":"l","g":5,"v":[50,3.3,4.8,1.98,0.0],"u":[["taza",244]],"d":"Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D"},{"id":"u01085","n":"Leche descremada","e":"l","g":5,"v":[34,3.37,4.96,0.08,0.0],"u":[["taza",245]],"d":"Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)"},{"id":"u01116","n":"Yogur natural entero","e":"l","g":5,"v":[61,3.47,4.66,3.25,0.0],"u":[["envase de 170 g",170],["envase de 227 g",227]],"d":"Yogurt, plain, whole milk, 8 grams protein per 8 ounce"},{"id":"u01256","n":"Yogur griego natural sin grasa","e":"l","g":5,"v":[59,10.19,3.6,0.39,0.0],"u":[["envase de 170 g",170]],"d":"Yogurt, Greek, plain, nonfat"},{"id":"u01228","n":"Queso fresco","e":"l","g":5,"v":[299,18.09,2.98,23.82,0.0],"u":[["taza desmoronado",122]],"d":"Cheese, fresh, queso fresco","mx":1},{"id":"u01229","n":"Queso blanco","e":"l","g":5,"v":[310,20.38,2.53,24.31,null],"u":[["taza desmoronado",118]],"d":"Cheese, white, queso blanco","mx":1},{"id":"u01165","n":"Queso añejo","e":"l","g":5,"v":[373,21.44,4.63,29.98,0.0],"u":[["taza desmoronado",132]],"d":"Cheese, mexican, queso anejo","mx":1},{"id":"u01166","n":"Queso asadero","e":"l","g":5,"v":[356,22.6,2.87,28.26,0.0],"u":[["taza en trozos",132],["taza deshebrada o picada",113]],"d":"Cheese, mexican, queso asadero","mx":1},{"id":"u01167","n":"Queso Chihuahua","e":"l","g":5,"v":[374,21.56,5.56,29.68,0.0],"u":[["taza en trozos",132],["taza deshebrada o picada",113]],"d":"Cheese, mexican, queso chihuahua","mx":1},{"id":"u01267","n":"Queso cotija","e":"l","g":5,"v":[366,20.0,3.97,30.0,0.0],"u":[["cucharadita",2.5]],"d":"Cheese, mexican, queso cotija","mx":1},{"id":"u01012","n":"Queso cottage","e":"l","g":5,"v":[98,11.12,3.38,4.3,0.0],"u":[["taza",210]],"d":"Cheese, cottage, creamed, large or small curd"},{"id":"u01029","n":"Queso mozzarella bajo en humedad, parcialmente descremado","e":"l","g":5,"v":[295,23.75,5.58,19.78,0.0],"u":[["taza en trozos",132],["taza deshebrada o picada",113]],"d":"Cheese, mozzarella, low moisture, part-skim"},{"id":"u01056","n":"Crema ácida","e":"l","g":5,"v":[198,2.44,4.63,19.35,0.0],"u":[["cucharada",12],["taza",230]],"d":"Cream, sour, cultured"},{"id":"u05062","n":"Pechuga de pollo sin piel","e":"c","g":6,"v":[120,22.5,0.0,2.62,0.0],"u":[["pieza",272]],"d":"Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw"},{"id":"u05064","n":"Pechuga de pollo sin piel, asada al horno","e":"h","g":6,"v":[165,31.02,0.0,3.57,0.0],"u":[["taza en trozos",140]],"d":"Chicken, broilers or fryers, breast, meat only, cooked, roasted"},{"id":"u05096","n":"Muslo de pollo sin piel","e":"c","g":6,"v":[121,19.66,0.0,4.12,0.0],"u":[["muslo sin piel",149]],"d":"Chicken, broilers or fryers, dark meat, thigh, meat only, raw"},{"id":"u05098","n":"Muslo de pollo sin piel, asado al horno","e":"h","g":6,"v":[179,24.76,0.0,8.15,0.0],"u":[["muslo sin piel",116]],"d":"Chicken, broilers or fryers, thigh, meat only, cooked, roasted"},{"id":"u05066","n":"Pierna de pollo con piel","e":"c","g":6,"v":[161,18.08,0.11,9.2,0.0],"u":[["pierna",133]],"d":"Chicken, broilers or fryers, drumstick, meat and skin, raw"},{"id":"u05069","n":"Pierna de pollo con piel, asada al horno","e":"h","g":6,"v":[191,23.35,0.0,10.15,0.0],"u":[["pierna",105]],"d":"Chicken, broilers or fryers, drumstick, meat and skin, cooked, roasted"},{"id":"u23567","n":"Carne molida de res (85 % magra)","e":"c","g":6,"v":[215,18.59,0.0,15.0,0.0],"u":[],"d":"Beef, ground, 85% lean meat / 15% fat, raw"},{"id":"u23570","n":"Carne molida de res (85 % magra), cocida en sartén","e":"h","g":6,"v":[256,27.73,0.0,15.3,0.0],"u":[],"d":"Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned"},{"id":"u23562","n":"Carne molida de res (90 % magra)","e":"c","g":6,"v":[176,20.0,0.0,10.0,0.0],"u":[],"d":"Beef, ground, 90% lean meat / 10% fat, raw"},{"id":"u23565","n":"Carne molida de res (90 % magra), cocida en sartén","e":"h","g":6,"v":[230,28.45,0.0,12.04,0.0],"u":[],"d":"Beef, ground, 90% lean meat / 10% fat, crumbles, cooked, pan-browned"},{"id":"u13068","n":"Falda de res (flank), solo magro","e":"c","g":6,"v":[149,21.72,0.0,6.29,0.0],"u":[],"d":"Beef, flank, steak, separable lean only, trimmed to 0\" fat, choice, raw"},{"id":"u13070","n":"Falda de res (flank), solo magro, a la parrilla","e":"h","g":6,"v":[194,27.82,0.0,8.32,0.0],"u":[],"d":"Beef, flank, steak, separable lean only, trimmed to 0\" fat, choice, cooked, broiled"},{"id":"u13341","n":"Panza de res (callo)","e":"c","g":6,"v":[85,12.07,0.0,3.69,0.0],"u":[],"d":"Beef, variety meats and by-products, tripe, raw","mx":1},{"id":"u23640","n":"Panza de res (callo), cocida","e":"h","g":6,"v":[94,11.71,1.99,4.05,0.0],"u":[],"d":"Beef, variety meats and by-products, tripe, cooked, simmered","mx":1},{"id":"u17168","n":"Carne de chivo","e":"c","g":6,"v":[109,20.6,0.0,2.31,0.0],"u":[],"d":"Goat, raw","mx":1},{"id":"u17169","n":"Carne de chivo asada","e":"h","g":6,"v":[143,27.1,0.0,3.03,0.0],"u":[],"d":"Game meat, goat, cooked, roasted","mx":1},{"id":"u10060","n":"Lomo fino de cerdo, solo magro","e":"c","g":6,"v":[109,20.95,0.0,2.17,0.0],"u":[],"d":"Pork, fresh, loin, tenderloin, separable lean only, raw"},{"id":"u10061","n":"Lomo fino de cerdo, solo magro, asado al horno","e":"h","g":6,"v":[143,26.17,0.0,3.51,0.0],"u":[],"d":"Pork, fresh, loin, tenderloin, separable lean only, cooked, roasted"},{"id":"u10219","n":"Carne molida de cerdo","e":"c","g":6,"v":[263,16.88,0.0,21.19,0.0],"u":[],"d":"Pork, fresh, ground, raw"},{"id":"u10220","n":"Carne molida de cerdo, cocida","e":"h","g":6,"v":[297,25.69,0.0,20.77,0.0],"u":[],"d":"Pork, fresh, ground, cooked"},{"id":"u10085","n":"Espaldilla de cerdo, solo magro, guisada","e":"h","g":6,"v":[233,26.57,0.0,13.2,0.0],"u":[],"d":"Pork, fresh, shoulder, (Boston butt), blade (steaks), separable lean only, cooked, braised","mx":1},{"id":"u10087","n":"Espaldilla de cerdo, solo magro, asada al horno","e":"h","g":6,"v":[232,24.21,0.0,14.3,0.0],"u":[],"d":"Pork, fresh, shoulder, blade, boston (roasts), separable lean only, cooked, roasted","mx":1},{"id":"u07019","n":"Chorizo de cerdo y res","e":"l","g":6,"v":[455,24.1,1.86,38.27,0.0],"u":[["pieza",60]],"d":"Chorizo, pork and beef","mx":1},{"id":"u19041","n":"Chicharrón de cerdo (botana)","e":"l","g":6,"v":[544,61.3,0.0,31.3,0.0],"u":[],"d":"Snacks, pork skins, plain","mx":1},{"id":"u05219","n":"Pechuga de pavo sin piel","e":"c","g":6,"v":[114,23.66,0.14,1.48,0.0],"u":[],"d":"Turkey, breast, from whole bird, meat only, raw"},{"id":"u05220","n":"Pechuga de pavo sin piel, asada al horno","e":"h","g":6,"v":[147,30.13,0.0,2.08,0.0],"u":[],"d":"Turkey, breast, from whole bird, meat only, roasted"},{"id":"u07028","n":"Jamón en rebanadas (96 % sin grasa)","e":"l","g":6,"v":[100,16.9,0.55,3.4,0.0],"u":[["rebanada",23]],"d":"Ham, sliced, packaged (96% fat free, water added)"},{"id":"u15121","n":"Atún en agua, escurrido","e":"l","g":6,"v":[86,19.44,0.0,0.96,0.0],"u":[],"d":"Fish, tuna, light, canned in water, drained solids"},{"id":"u15119","n":"Atún en aceite, escurrido","e":"l","g":6,"v":[198,29.13,0.0,8.21,0.0],"u":[["taza",146]],"d":"Fish, tuna, light, canned in oil, drained solids"},{"id":"u15261","n":"Tilapia","e":"c","g":6,"v":[96,20.08,0.0,1.7,0.0],"u":[["filete",116]],"d":"Fish, tilapia, raw"},{"id":"u15262","n":"Tilapia, cocida en calor seco","e":"h","g":6,"v":[128,26.15,0.0,2.65,0.0],"u":[["filete",87]],"d":"Fish, tilapia, cooked, dry heat"},{"id":"u15076","n":"Salmón del Atlántico, silvestre","e":"c","g":6,"v":[142,19.84,0.0,6.34,0.0],"u":[["filete",396]],"d":"Fish, salmon, Atlantic, wild, raw"},{"id":"u15209","n":"Salmón del Atlántico, silvestre, cocido en calor seco","e":"h","g":6,"v":[182,25.44,0.0,8.13,0.0],"u":[["filete",308]],"d":"Fish, salmon, Atlantic, wild, cooked, dry heat"},{"id":"u15088","n":"Sardina en aceite, escurrida","e":"l","g":6,"v":[208,24.62,0.0,11.45,0.0],"u":[["taza",149]],"d":"Fish, sardine, Atlantic, canned in oil, drained solids with bone"},{"id":"u15270","n":"Camarón","e":"c","g":6,"v":[85,20.1,0.0,0.51,null],"u":[],"d":"Crustaceans, shrimp, raw (not previously frozen)"},{"id":"u15271","n":"Camarón cocido","e":"h","g":6,"v":[99,23.98,0.2,0.28,null],"u":[],"d":"Crustaceans, shrimp, cooked (not previously frozen)"},{"id":"u15101","n":"Huachinango (pargo)","e":"c","g":6,"v":[100,20.51,0.0,1.34,0.0],"u":[["filete",218]],"d":"Fish, snapper, mixed species, raw","mx":1},{"id":"u15102","n":"Huachinango (pargo), cocido en calor seco","e":"h","g":6,"v":[128,26.3,0.0,1.72,0.0],"u":[["filete",170]],"d":"Fish, snapper, mixed species, cooked, dry heat","mx":1},{"id":"u15166","n":"Pulpo","e":"c","g":6,"v":[82,14.91,2.2,1.04,0.0],"u":[],"d":"Mollusks, octopus, common, raw","mx":1},{"id":"u15230","n":"Pulpo cocido","e":"h","g":6,"v":[164,29.82,4.4,2.08,0.0],"u":[],"d":"Mollusks, octopus, common, cooked, moist heat","mx":1},{"id":"u36050","n":"Enchilada de queso, de restaurante","e":"h","g":7,"v":[273,11.24,15.45,18.47,1.9],"u":[["enchilada",137]],"d":"Restaurant, Mexican, cheese enchilada","mx":1},{"id":"u36052","n":"Quesadilla de queso, de restaurante","e":"h","g":7,"v":[368,15.93,24.11,23.08,1.7],"u":[],"d":"Restaurant, Mexican, cheese quesadilla","mx":1},{"id":"u36056","n":"Tamal de queso, de restaurante","e":"h","g":7,"v":[216,8.99,17.97,11.99,2.2],"u":[],"d":"Restaurant, Mexican, cheese tamales","mx":1},{"id":"u36412","n":"Tamal de cerdo, de restaurante","e":"h","g":7,"v":[174,7.35,15.75,9.04,2.4],"u":[["pieza",142]],"d":"Restaurant, Latino, tamale, pork","mx":1},{"id":"u36061","n":"Taco blando de res molida, queso y lechuga, de restaurante","e":"h","g":7,"v":[219,12.56,17.92,10.81,1.5],"u":[],"d":"Restaurant, Mexican, soft taco with ground beef, cheese and lettuce","mx":1},{"id":"u36417","n":"Arroz a la mexicana (spanish rice), de restaurante","e":"h","g":7,"v":[185,3.28,31.16,5.29,1.2],"u":[["taza",116]],"d":"Restaurant, Mexican, spanish rice","mx":1},{"id":"u36418","n":"Frijoles refritos, de restaurante","e":"h","g":7,"v":[156,6.91,16.79,6.77,8.0],"u":[["taza",148]],"d":"Restaurant, Mexican, refried beans","mx":1},{"id":"u36405","n":"Arroz con frijoles negros, de restaurante","e":"h","g":7,"v":[151,4.64,24.4,3.85,3.4],"u":[["taza",146]],"d":"Restaurant, Latino, Arroz con frijoles negros (rice and black beans)","mx":1},{"id":"u36413","n":"Sopa de frijol negro, de restaurante","e":"h","g":7,"v":[103,5.1,14.79,2.57,4.9],"u":[["taza",246]],"d":"Restaurant, Latino, black bean soup","mx":1},{"id":"u36414","n":"Sopa de panza (tipo menudo), de restaurante","e":"h","g":7,"v":[74,8.61,4.07,2.58,null],"u":[["taza",200]],"d":"Restaurant, Latino, tripe soup","mx":1},{"id":"u36401","n":"Arroz con pollo, de restaurante","e":"h","g":7,"v":[174,12.02,20.03,5.06,1.2],"u":[["taza",141]],"d":"Restaurant, Latino, chicken and rice, entree, prepared","mx":1},{"id":"u36404","n":"Arroz con leche, de restaurante","e":"h","g":7,"v":[146,3.2,24.92,3.69,0.5],"u":[["taza",253]],"d":"Restaurant, Latino, arroz con leche (rice pudding)","mx":1},{"id":"u36403","n":"Empanada de res, de restaurante","e":"h","g":7,"v":[335,11.31,31.19,18.37,2.0],"u":[["pieza",89]],"d":"Restaurant, Latino, empanadas, beef, prepared","mx":1},{"id":"u36408","n":"Pupusa de frijol, de restaurante","e":"h","g":7,"v":[229,5.59,31.49,9.01,5.8],"u":[["pieza",126]],"d":"Restaurant, Latino, pupusas con frijoles (pupusas, bean)"},{"id":"u36409","n":"Pupusa de queso, de restaurante","e":"h","g":7,"v":[256,11.72,22.39,13.25,2.9],"u":[["pieza",117]],"d":"Restaurant, Latino, pupusas con queso (pupusas, cheese)"},{"id":"u14638","n":"Agua de horchata, de restaurante","e":"l","g":7,"v":[54,0.48,11.52,0.71,0.0],"u":[["taza",228]],"d":"Beverages, Horchata, as served in restaurant","mx":1},{"id":"u12006","n":"Chía","e":"l","g":8,"v":[486,16.54,42.12,30.74,34.4],"u":[],"d":"Seeds, chia seeds, dried","mx":1},{"id":"u12014","n":"Pepita de calabaza seca","e":"l","g":8,"v":[559,30.23,10.71,49.05,6.0],"u":[["taza",129]],"d":"Seeds, pumpkin and squash seed kernels, dried","mx":1},{"id":"u16087","n":"Cacahuate","e":"c","g":8,"v":[567,25.8,16.13,49.24,8.5],"u":[["taza",146]],"d":"Peanuts, all types, raw","mx":1},{"id":"u16098","n":"Crema de cacahuate, con sal","e":"l","g":8,"v":[598,22.21,22.31,51.36,5.0],"u":[["cucharada",16],["taza",258]],"d":"Peanut butter, smooth style, with salt"},{"id":"u12061","n":"Almendra","e":"l","g":8,"v":[579,21.15,21.55,49.93,12.5],"u":[["taza",143],["taza en rebanadas",92]],"d":"Nuts, almonds"},{"id":"u12142","n":"Nuez pecana","e":"l","g":8,"v":[691,9.17,13.86,71.97,9.6],"u":[["taza en trozos",109],["taza en mitades",99]],"d":"Nuts, pecans","mx":1},{"id":"u12155","n":"Nuez de Castilla","e":"l","g":8,"v":[654,15.23,13.71,65.21,6.7],"u":[["taza en trozos",117],["taza molida",80]],"d":"Nuts, walnuts, english"},{"id":"u04053","n":"Aceite de oliva","e":"l","g":8,"v":[884,0.0,0.0,100.0,0.0],"u":[["cucharada",13.5],["taza",216]],"d":"Oil, olive, salad or cooking"},{"id":"u04582","n":"Aceite de canola","e":"l","g":8,"v":[884,0.0,0.0,100.0,0.0],"u":[["cucharada",14],["taza",218]],"d":"Oil, canola"},{"id":"u04581","n":"Aceite de aguacate","e":"l","g":8,"v":[884,0.0,0.0,100.0,0.0],"u":[["cucharada",14],["taza",218]],"d":"Oil, avocado"},{"id":"u04002","n":"Manteca de cerdo","e":"l","g":8,"v":[902,0.0,0.0,100.0,0.0],"u":[["cucharada",12.8],["taza",205]],"d":"Lard","mx":1},{"id":"u01145","n":"Mantequilla sin sal","e":"l","g":8,"v":[717,0.85,0.06,81.11,0.0],"u":[["cucharada",14.2]],"d":"Butter, without salt"},{"id":"u04025","n":"Mayonesa","e":"l","g":8,"v":[680,0.96,0.57,74.85,0.0],"u":[["cucharada",13.8],["taza",220]],"d":"Salad dressing, mayonnaise, regular"},{"id":"u19335","n":"Azúcar","e":"l","g":8,"v":[387,0.0,99.98,0.0,0.0],"u":[["sobre",2.8],["cucharadita",4.2]],"d":"Sugars, granulated"},{"id":"u19296","n":"Miel de abeja","e":"l","g":8,"v":[304,0.3,82.4,0.0,0.2],"u":[["taza",339],["cucharada",21]],"d":"Honey"},{"id":"u19165","n":"Cacao en polvo sin azúcar","e":"l","g":8,"v":[228,19.6,57.9,13.7,37.0],"u":[["taza",86],["cucharada",5.4]],"d":"Cocoa, dry powder, unsweetened"},{"id":"u14066","n":"Proteína en polvo a base de suero","e":"l","g":8,"v":[352,78.13,6.25,1.56,3.1],"u":[["taza",97]],"d":"Beverages, Protein powder whey based"},{"id":"u14209","n":"Café de filtro, sin azúcar","e":"l","g":8,"v":[1,0.12,0.0,0.02,0.0],"u":[],"d":"Beverages, coffee, brewed, prepared with tap water"}]});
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
  const MOTOR = crearMotor([{"id":"press-banca-inclinado","nombre":"Press inclinado con barra a 30°","musculo":"Pecho superior","equipo":"barra","tipo":"c","indirectos":["hombro","triceps"],"patron":"empuje-inclinado","dificultad":2,"orden":3,"riesgo":true,"exige":["hombro"],"requiere":["banco"],"instrucciones":"Banco a 30°, escápulas juntas y pies firmes. Baja la barra a la parte alta del pecho con control y empuja sin despegar la espalda.","errores":"Banco demasiado vertical; rebotar la barra; separar los glúteos del banco."},{"id":"press-inclinado-smith","nombre":"Smith inclinado","musculo":"Pecho superior","equipo":"smith","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-inclinado","dificultad":1,"orden":4,"instrucciones":"Coloca el banco para que la barra baje a la parte alta del pecho. Baja con control y empuja sin bloquear de golpe.","errores":"Banco mal centrado respecto a la barra; codos totalmente abiertos."},{"id":"press-inclinado-mancuernas","nombre":"Press inclinado con mancuernas a 30°","musculo":"Pecho superior","equipo":"mancuernas","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-inclinado","dificultad":1,"orden":1,"requiere":["banco"],"instrucciones":"Banco a 30°. Baja las mancuernas a los lados del pecho con los antebrazos verticales y sube sin chocarlas.","errores":"Arquear en exceso la espalda; acortar la bajada; muñecas dobladas."},{"id":"press-inclinado-neutro","nombre":"Press inclinado con mancuernas, agarre neutro","musculo":"Pecho superior","equipo":"mancuernas","tipo":"c","indirectos":["hombro","triceps"],"sustituye":false,"patron":"empuje-inclinado","dificultad":1,"orden":7,"requiere":["banco"],"instrucciones":"Banco a 30° y palmas enfrentadas. Baja con los codos cerca del cuerpo y sube en línea recta.","errores":"Perder la muñeca recta; bajar sin control."},{"id":"press-inclinado-maquina","nombre":"Press inclinado en máquina","musculo":"Pecho superior","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-inclinado","dificultad":1,"orden":2,"instrucciones":"Ajusta el asiento para que las asas queden a la altura de la parte alta del pecho. Empuja y vuelve despacio.","errores":"Asiento demasiado bajo; despegar los hombros del respaldo."},{"id":"press-plano-mancuernas","nombre":"Press plano con mancuernas","musculo":"Pecho medio","equipo":"mancuernas","tipo":"c","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":1,"orden":2,"requiere":["banco"],"instrucciones":"Tumbado, escápulas juntas. Baja las mancuernas a los lados del pecho y empuja hacia arriba y un poco hacia dentro.","errores":"Rebotar abajo; codos abiertos a 90°; pies sueltos."},{"id":"press-plano-maquina","nombre":"Press plano en máquina","musculo":"Pecho medio","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":1,"orden":3,"instrucciones":"Asas a la altura de la mitad del pecho, espalda apoyada. Empuja y vuelve hasta notar el pecho estirado.","errores":"Encoger los hombros; dejar caer la placa."},{"id":"press-convergente","nombre":"Máquina de press convergente","musculo":"Pecho completo","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":1,"orden":4,"instrucciones":"Asiento a la altura de la mitad del pecho. Empuja juntando las manos delante y vuelve controlando.","errores":"Adelantar los hombros al final; recorrido a medias."},{"id":"press-hammer","nombre":"Press en Hammer Strength","musculo":"Pecho completo","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":1,"orden":5,"instrucciones":"Espalda pegada al respaldo. Empuja las palancas y deja que vuelvan despacio hasta estirar.","errores":"Bloquear de golpe; usar impulso del tronco."},{"id":"press-declinado-maquina","nombre":"Press declinado en máquina","musculo":"Pecho inferior","equipo":"maquina","tipo":"a","indirectos":["triceps","hombro"],"patron":"empuje-declinado","dificultad":1,"orden":2,"instrucciones":"Ajusta el asiento para empujar hacia delante y abajo. Vuelve con control.","errores":"Encoger los hombros; perder el apoyo de la espalda."},{"id":"fondos-inclinados","nombre":"Fondos con torso inclinado","musculo":"Pecho inferior","equipo":"corporal","tipo":"a","indirectos":["triceps","hombro"],"carga":"corporal","patron":"empuje-declinado","dificultad":3,"orden":3,"exige":["hombro"],"requiere":["paralelas"],"instrucciones":"Inclina el tronco adelante, baja hasta que los brazos queden más o menos paralelos al suelo y sube empujando las barras.","errores":"Bajar más de lo que controlas; hombros encogidos; balancearse."},{"id":"fondos-lastre","nombre":"Fondos con lastre, torso inclinado","musculo":"Pecho inferior · tríceps","equipo":"corporal","tipo":"a","indirectos":["hombro"],"carga":"corporal","patron":"empuje-declinado","dificultad":3,"orden":4,"exige":["hombro"],"requiere":["paralelas"],"instrucciones":"Como los fondos, con un lastre que te permita controlar todo el recorrido.","errores":"Añadir lastre antes de dominar las repeticiones sin peso; rebotar abajo."},{"id":"cruces-polea-baja","nombre":"Cruces en polea de abajo hacia arriba","musculo":"Pecho superior","equipo":"polea","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":3,"instrucciones":"Poleas abajo, codos algo flexionados. Sube las manos en arco hasta la altura del mentón y baja despacio.","errores":"Doblar los codos como en un press; balancear el cuerpo."},{"id":"cruces-polea-alta","nombre":"Cruces en polea alta","musculo":"Pecho","equipo":"polea","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":2,"instrucciones":"Poleas arriba, tronco algo inclinado. Lleva las manos en arco delante de la cadera y vuelve con control.","errores":"Usar demasiado peso y empujar en lugar de cerrar en arco."},{"id":"aperturas-peck-deck","nombre":"Aperturas en peck deck","musculo":"Pecho","equipo":"maquina","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":1,"instrucciones":"Asiento con los brazos a la altura del pecho. Cierra en arco, para un instante y abre hasta notar el estiramiento.","errores":"Adelantar los hombros; dejar que las placas choquen."},{"id":"aperturas-inclinadas","nombre":"Aperturas inclinadas con mancuerna","musculo":"Pecho superior","equipo":"mancuernas","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":4,"requiere":["banco"],"instrucciones":"Banco inclinado, codos algo flexionados y fijos. Abre en arco hasta un estiramiento cómodo y cierra.","errores":"Bajar demasiado con mucho peso; convertirlo en un press."},{"id":"dominadas-lastradas","nombre":"Dominadas lastradas","musculo":"Dorsal ancho","equipo":"corporal","tipo":"c","indirectos":["biceps","trapecio","antebrazo"],"carga":"corporal","patron":"traccion-vertical","dificultad":3,"orden":6,"requiere":["dominadas"],"instrucciones":"Cuélgate, junta las escápulas y sube hasta pasar el mentón de la barra. Baja hasta casi extender los brazos.","errores":"Balancearse; medias repeticiones; añadir lastre sin dominar el peso corporal."},{"id":"dominadas-neutras","nombre":"Dominadas agarre neutro","musculo":"Dorsal ancho","equipo":"corporal","tipo":"c","indirectos":["biceps","trapecio","antebrazo"],"carga":"corporal","patron":"traccion-vertical","dificultad":2,"orden":3,"requiere":["dominadas"],"instrucciones":"Agarre con palmas enfrentadas. Tira llevando los codos a las costillas y baja controlando.","errores":"Impulsarse con las piernas; no llegar abajo."},{"id":"dominadas-asistidas","nombre":"Dominadas neutras asistidas","musculo":"Dorsal ancho","equipo":"maquina","tipo":"a","indirectos":["biceps","antebrazo"],"carga":"asistida","patron":"traccion-vertical","dificultad":1,"orden":4,"instrucciones":"Elige la ayuda que te permita completar el rango. Sube el pecho hacia las asas y baja despacio.","errores":"Demasiada ayuda; dejarse caer en la bajada."},{"id":"jalon-pesado","nombre":"Jalón al pecho pesado","musculo":"Dorsal ancho","equipo":"polea","tipo":"c","indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":2,"instrucciones":"Muslos sujetos, pecho alto. Lleva la barra a la parte alta del pecho y vuelve hasta estirar.","errores":"Echarse muy atrás; tirar con la inercia."},{"id":"jalon-neutro","nombre":"Jalón al pecho, agarre neutro","musculo":"Dorsal ancho","equipo":"polea","tipo":"a","alias":["Jalón al pecho con agarre neutro","Jalón con agarre neutro"],"indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":1,"instrucciones":"Agarre neutro. Tira llevando los codos hacia las costillas y vuelve hasta estirar los brazos.","errores":"Encoger los hombros; soltar la carga arriba."},{"id":"jalon-unilateral","nombre":"Jalón unilateral en polea","musculo":"Dorsal ancho","equipo":"polea","tipo":"i","indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":5,"unilateral":true,"instrucciones":"Con un brazo, lleva el codo hacia la cadera y vuelve hasta estirar bien.","errores":"Girar el tronco para ayudar; recorrido corto."},{"id":"remo-barra","nombre":"Remo con barra","musculo":"Espalda media · dorsal","equipo":"barra","tipo":"c","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":2,"orden":5,"riesgo":true,"exige":["lumbar"],"instrucciones":"Cadera atrás, espalda neutra y tronco inclinado. Lleva la barra al abdomen y baja con control.","errores":"Redondear la espalda; levantar el tronco en cada repetición."},{"id":"remo-pendlay","nombre":"Remo Pendlay","musculo":"Espalda media · dorsal","equipo":"barra","tipo":"c","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":3,"orden":8,"riesgo":true,"exige":["lumbar"],"instrucciones":"Tronco casi paralelo al suelo. Cada repetición sale del suelo y vuelve a él, con la espalda neutra.","errores":"Tirar con la espalda redondeada; usar impulso de la cadera."},{"id":"remo-apoyo-pecho","nombre":"Remo con apoyo en el pecho","musculo":"Dorsal · romboides","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":1,"instrucciones":"Pecho apoyado. Lleva los codos atrás, junta las escápulas y vuelve dejando que se separen.","errores":"Despegar el pecho; encoger los hombros."},{"id":"remo-maquina-apoyo","nombre":"Remo en máquina con apoyo en el pecho","musculo":"Dorsal · romboides","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":2,"instrucciones":"Pecho contra el apoyo. Tira de las asas hacia el abdomen y vuelve despacio.","errores":"Tirar con el cuello; soltar la vuelta."},{"id":"remo-polea","nombre":"Remo sentado en polea","musculo":"Dorsal · romboides","equipo":"polea","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":3,"instrucciones":"Sentado, espalda larga. Lleva el agarre al abdomen y vuelve estirando sin redondear la zona lumbar.","errores":"Balancear el tronco; hombros encogidos."},{"id":"remo-mancuerna","nombre":"Remo con mancuerna a una mano","musculo":"Dorsal · espalda baja","equipo":"mancuernas","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":4,"unilateral":true,"instrucciones":"Apoya una mano y mantén la espalda neutra. Lleva el codo hacia la cadera y baja hasta estirar.","errores":"Girar el tronco; tirar con el bíceps."},{"id":"remo-unilateral-maquina","nombre":"Remo unilateral en máquina","musculo":"Dorsal · espalda baja","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":6,"unilateral":true,"instrucciones":"Pecho apoyado, tira con un brazo llevando el codo atrás y vuelve despacio.","errores":"Rotar el tronco; no estirar delante."},{"id":"remo-t","nombre":"Remo en T","musculo":"Espalda media · trapecio","equipo":"barra","tipo":"c","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":2,"orden":7,"exige":["lumbar"],"instrucciones":"Cadera atrás y espalda neutra. Tira de la barra hacia el pecho bajo y baja con control.","errores":"Redondear la espalda; dar tirones."},{"id":"remo-t-apoyo","nombre":"Remo en T con apoyo","musculo":"Espalda media","equipo":"maquina","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":5,"instrucciones":"Pecho apoyado en la máquina. Tira juntando las escápulas y vuelve hasta estirar.","errores":"Despegar el pecho para mover más peso."},{"id":"pullover-polea","nombre":"Pullover en polea","musculo":"Dorsal (aislado)","equipo":"polea","tipo":"i","indirectos":["triceps"],"patron":"extension-hombro","dificultad":1,"orden":1,"instrucciones":"De pie, brazos casi rectos. Baja la barra o cuerda hasta los muslos y vuelve hasta notar el estiramiento.","errores":"Doblar los codos; balancear el tronco."},{"id":"pullover-mancuerna","nombre":"Pullover con mancuerna","musculo":"Dorsal (aislado)","equipo":"mancuernas","tipo":"i","indirectos":["pecho","triceps"],"patron":"extension-hombro","dificultad":2,"orden":2,"exige":["hombro"],"requiere":["banco"],"instrucciones":"Tumbado, mancuerna sobre el pecho. Llévala atrás con los codos algo flexionados hasta un estiramiento cómodo y vuelve.","errores":"Arquear la zona lumbar; ir más allá de lo que tu hombro permite."},{"id":"press-militar-sentado","nombre":"Press militar sentado con mancuernas","musculo":"Deltoides anterior y lateral","equipo":"mancuernas","tipo":"c","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":1,"orden":1,"requiere":["banco"],"instrucciones":"Respaldo casi vertical. Baja las mancuernas a la altura de las orejas y empuja sin arquear la espalda.","errores":"Arquear la zona lumbar; bajar a medias."},{"id":"press-hombro-maquina","nombre":"Press de hombro en máquina","musculo":"Deltoides anterior y lateral","equipo":"maquina","tipo":"a","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":1,"orden":2,"instrucciones":"Espalda apoyada y asas a la altura de los hombros. Empuja y vuelve con control.","errores":"Asiento muy bajo; encoger los hombros."},{"id":"press-militar-maquina","nombre":"Press militar en máquina","musculo":"Deltoides anterior","equipo":"maquina","tipo":"c","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":1,"orden":3,"instrucciones":"Ajusta el asiento, empuja por encima de la cabeza y baja hasta la altura de los hombros.","errores":"Bloquear de golpe; separar la espalda."},{"id":"press-militar-mancuernas","nombre":"Press militar con mancuernas","musculo":"Deltoides anterior","equipo":"mancuernas","tipo":"c","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":2,"orden":4,"exige":["lumbar"],"instrucciones":"De pie o sentado, abdomen firme. Empuja las mancuernas arriba y baja a la altura de las orejas.","errores":"Echar el tronco atrás; usar las piernas."},{"id":"press-maquina-neutro","nombre":"Press en máquina con agarre neutro","musculo":"Deltoides anterior","equipo":"maquina","tipo":"c","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":1,"orden":5,"instrucciones":"Palmas enfrentadas y espalda apoyada. Empuja arriba y baja con control.","errores":"Recorrido mínimo; hombros encogidos."},{"id":"elevacion-frontal-disco","nombre":"Elevación frontal con disco ligera","musculo":"Deltoides anterior","equipo":"mancuernas","tipo":"i","sustituye":false,"patron":"elevacion-frontal","dificultad":1,"orden":2,"instrucciones":"Sujeta el disco con las dos manos y elévalo delante hasta la altura de los hombros. Baja despacio.","errores":"Balancear el tronco; subir de más con impulso."},{"id":"laterales-polea","nombre":"Elevaciones laterales en polea","musculo":"Deltoides lateral","equipo":"polea","tipo":"i","alias":["Laterales en polea","Laterales en polea a una mano","Elevación lateral en polea a una mano"],"patron":"elevacion-lateral","dificultad":1,"orden":2,"unilateral":true,"instrucciones":"Polea abajo y de lado. Eleva el brazo hasta la altura del hombro con el codo algo flexionado y baja despacio.","errores":"Encoger el trapecio; girar el tronco."},{"id":"laterales-mancuernas","nombre":"Elevaciones laterales con mancuernas","musculo":"Deltoides lateral","equipo":"mancuernas","tipo":"i","alias":["Laterales con mancuerna"],"patron":"elevacion-lateral","dificultad":1,"orden":1,"instrucciones":"Eleva los brazos a los lados hasta la altura de los hombros guiando con los codos. Baja con control.","errores":"Balancearse; subir los hombros hacia las orejas."},{"id":"laterales-maquina","nombre":"Elevaciones laterales en máquina","musculo":"Deltoides lateral","equipo":"maquina","tipo":"i","alias":["Laterales en máquina"],"patron":"elevacion-lateral","dificultad":1,"orden":3,"instrucciones":"Codos contra las almohadillas. Eleva hasta la altura del hombro y baja sin soltar la tensión.","errores":"Empujar con las manos; usar impulso."},{"id":"face-pull","nombre":"Face pull","musculo":"Deltoides posterior","equipo":"polea","tipo":"i","indirectos":["trapecio"],"patron":"elevacion-posterior","dificultad":1,"orden":2,"instrucciones":"Cuerda a la altura de la cara. Tira hacia la frente separando las manos y vuelve despacio.","errores":"Demasiado peso; tirar con la zona lumbar."},{"id":"pajaros-maquina","nombre":"Pájaros en máquina","musculo":"Deltoides posterior","equipo":"maquina","tipo":"i","alias":["Pájaros en máquina (reverse peck deck)"],"indirectos":["trapecio"],"patron":"elevacion-posterior","dificultad":1,"orden":1,"instrucciones":"Pecho apoyado, brazos casi rectos. Abre hacia atrás hasta la línea de los hombros y vuelve.","errores":"Encoger los hombros; doblar los codos para tirar."},{"id":"pajaros-mancuernas","nombre":"Pájaros con mancuernas","musculo":"Deltoides posterior","equipo":"mancuernas","tipo":"i","indirectos":["trapecio"],"patron":"elevacion-posterior","dificultad":1,"orden":3,"instrucciones":"Tronco inclinado y espalda neutra. Abre los brazos a los lados y baja con control.","errores":"Dar tirones; levantar el tronco."},{"id":"pajaros-polea","nombre":"Pájaros en polea cruzada","musculo":"Deltoides posterior","equipo":"polea","tipo":"i","indirectos":["trapecio"],"patron":"elevacion-posterior","dificultad":1,"orden":4,"instrucciones":"Poleas a la altura de los hombros, cruzadas. Abre los brazos atrás y vuelve despacio.","errores":"Doblar los codos; perder la postura."},{"id":"sentadilla-libre-profunda","nombre":"Sentadilla libre profunda","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"c","alias":["Sentadilla libre o hack"],"indirectos":["femoral","abs","aductor"],"patron":"sentadilla","dificultad":2,"orden":2,"riesgo":true,"exige":["rodilla","lumbar"],"instrucciones":"Barra firme, pies a la anchura de los hombros. Baja hasta la profundidad que controlas con la espalda neutra y sube empujando el suelo.","errores":"Redondear la zona lumbar; levantar los talones; rodillas que se hunden hacia dentro."},{"id":"sentadilla-hack","nombre":"Sentadilla hack","musculo":"Cuádriceps · glúteo","equipo":"maquina","tipo":"c","alias":["Hack en máquina"],"patron":"sentadilla","dificultad":1,"orden":3,"exige":["rodilla"],"instrucciones":"Espalda apoyada y pies en la plataforma. Baja con control y sube sin bloquear de golpe.","errores":"Despegar la cadera del respaldo; rebotar abajo.","indirectos":["aductor"]},{"id":"sentadilla-hack-pendulo","nombre":"Sentadilla hack o péndulo","musculo":"Cuádriceps (vasto lateral)","equipo":"maquina","tipo":"a","indirectos":["gluteo","aductor"],"patron":"sentadilla","dificultad":2,"orden":4,"exige":["rodilla"],"instrucciones":"Espalda y cadera apoyadas. Baja hasta donde mantienes el apoyo y empuja con todo el pie.","errores":"Talones en el aire; rebotar abajo."},{"id":"sentadilla-perfecta-inversa","nombre":"Sentadilla perfecta inversa","musculo":"Cuádriceps (vasto lateral)","equipo":"maquina","tipo":"a","alias":["Sentadilla perfecta inversa (o hack inversa)"],"indirectos":["gluteo","aductor"],"patron":"sentadilla","dificultad":2,"orden":9,"exige":["rodilla"],"instrucciones":"De cara a la máquina, tronco firme. Baja con control y sube empujando con todo el pie.","errores":"Redondear la espalda; rebotar."},{"id":"sentadilla-smith-talones","nombre":"Sentadilla en Smith con talones elevados","musculo":"Cuádriceps (vasto medial)","equipo":"smith","tipo":"a","indirectos":["gluteo","aductor"],"patron":"sentadilla","dificultad":2,"orden":8,"exige":["rodilla"],"instrucciones":"Talones elevados y tronco vertical. Baja con control dejando avanzar las rodillas y sube.","errores":"Barra mal alineada; perder el apoyo del pie."},{"id":"prensa-45","nombre":"Prensa de piernas a 45°","musculo":"Cuádriceps","equipo":"maquina","tipo":"c","alias":["Prensa de piernas, pies bajos"],"indirectos":["gluteo","femoral"],"patron":"prensa","dificultad":1,"orden":1,"instrucciones":"Espalda y pelvis apoyadas. Baja la plataforma con control y empuja con todo el pie sin bloquear de golpe.","errores":"Despegar la pelvis abajo; juntar las rodillas; medias repeticiones con mucho peso."},{"id":"prensa-horizontal","nombre":"Prensa horizontal","musculo":"Cuádriceps","equipo":"maquina","tipo":"c","indirectos":["gluteo"],"patron":"prensa","dificultad":1,"orden":2,"instrucciones":"Ajusta el asiento, espalda apoyada. Empuja la plataforma y vuelve despacio.","errores":"Bloquear de golpe; asiento demasiado cerca."},{"id":"prensa-rango-limitado","nombre":"Prensa 45° con rango limitado (hasta 90°)","musculo":"Cuádriceps","equipo":"maquina","tipo":"c","indirectos":["gluteo"],"sustituye":false,"patron":"prensa","dificultad":1,"orden":9,"generador":false,"instrucciones":"Baja solo hasta unos 90° de rodilla, sin rebote, y empuja con todo el pie.","errores":"Rebotar en el tope; cargar de más por acortar el recorrido."},{"id":"isometrico-prensa","nombre":"Isométrico en prensa 3×30 s","musculo":"Cuádriceps","equipo":"maquina","tipo":"i","carga":"combinada","sustituye":false,"patron":"prensa","dificultad":1,"orden":9,"generador":false,"instrucciones":"Mantén la plataforma quieta a media altura el tiempo indicado, respirando con normalidad.","errores":"Aguantar la respiración; bloquear las rodillas."},{"id":"bulgara","nombre":"Sentadilla búlgara","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["femoral","aductor"],"patron":"zancada","dificultad":2,"orden":2,"unilateral":true,"exige":["rodilla"],"requiere":["banco"],"instrucciones":"Pie trasero en el banco. Baja en vertical hasta que el muslo delantero quede casi paralelo al suelo y sube.","errores":"Paso demasiado corto o largo; impulsarse con la pierna de atrás."},{"id":"bulgara-inclinada","nombre":"Sentadilla búlgara con torso inclinado","musculo":"Glúteo · femoral","equipo":"mancuernas","tipo":"a","indirectos":["cuadriceps","aductor"],"patron":"zancada","dificultad":2,"orden":6,"unilateral":true,"requiere":["banco"],"instrucciones":"Pie trasero en el banco y tronco inclinado con la espalda recta. Baja con control y sube empujando con el pie delantero.","errores":"Redondear la espalda; perder el equilibrio por ir con prisa."},{"id":"zancadas-caminando","nombre":"Zancadas caminando","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["femoral","aductor"],"patron":"zancada","dificultad":2,"orden":3,"unilateral":true,"exige":["rodilla"],"instrucciones":"Da un paso largo, baja la rodilla trasera cerca del suelo y avanza con la otra pierna.","errores":"Pasos inestables; tronco que se cae adelante."},{"id":"zancada-atras-smith","nombre":"Zancada atrás en Smith","musculo":"Glúteo · femoral","equipo":"smith","tipo":"a","indirectos":["cuadriceps","aductor"],"patron":"zancada","dificultad":2,"orden":5,"unilateral":true,"instrucciones":"Da un paso atrás bajo la barra guiada, baja y vuelve empujando con el pie de delante.","errores":"Barra mal alineada; empujar con el pie trasero."},{"id":"extension-cuadriceps","nombre":"Extensión de cuádriceps","musculo":"Cuádriceps","equipo":"maquina","tipo":"i","patron":"extension-rodilla","dificultad":1,"orden":1,"exige":["rodilla"],"instrucciones":"Rodilla alineada con el eje de la máquina. Extiende, para un instante y baja despacio.","errores":"Levantar la cadera; dejar caer la carga."},{"id":"extension-rango-corto","nombre":"Extensión de cuádriceps en rango corto","musculo":"Cuádriceps","equipo":"maquina","tipo":"i","sustituye":false,"patron":"extension-rodilla","dificultad":1,"orden":9,"generador":false,"instrucciones":"Extensión con un recorrido corto y cómodo, carga ligera y sin bloquear.","errores":"Añadir carga por ser un recorrido más corto."},{"id":"sissy-squat","nombre":"Sissy squat asistida","musculo":"Cuádriceps","equipo":"corporal","tipo":"i","carga":"corporal","patron":"extension-rodilla","dificultad":3,"orden":3,"exige":["rodilla"],"instrucciones":"Sujétate a un apoyo, lleva las rodillas adelante y el tronco atrás en línea. Baja lo que controles y sube.","errores":"Doblar la cadera; bajar de golpe."},{"id":"biserie-ext-curl-sentado","nombre":"Biserie: extensión de cuádriceps + curl femoral sentado","musculo":"Cuádriceps · femoral","equipo":"maquina","tipo":"i","carga":"combinada","patron":"extension-rodilla","dificultad":2,"orden":9,"generador":false,"instrucciones":"Haz la extensión de cuádriceps y, sin descansar, el curl femoral sentado. Descansa después de los dos.","errores":"Usar tanto peso que se pierda el recorrido."},{"id":"ext-curl-acostado","nombre":"Extensión + curl femoral acostado","musculo":"Cuádriceps · femoral","equipo":"maquina","tipo":"i","carga":"combinada","patron":"extension-rodilla","dificultad":2,"orden":9,"generador":false,"instrucciones":"Extensión de cuádriceps seguida del curl femoral acostado, con descanso solo al terminar los dos.","errores":"Acortar el recorrido por la fatiga."},{"id":"curl-femoral-sentado","nombre":"Curl femoral sentado","musculo":"Femoral","equipo":"maquina","tipo":"i","patron":"curl-rodilla","dificultad":1,"orden":1,"instrucciones":"Cadera pegada al asiento. Flexiona llevando los talones atrás y vuelve despacio.","errores":"Levantar la cadera; soltar la vuelta."},{"id":"curl-femoral-acostado","nombre":"Curl femoral acostado","musculo":"Femoral","equipo":"maquina","tipo":"i","patron":"curl-rodilla","dificultad":1,"orden":2,"instrucciones":"Boca abajo con la cadera apoyada. Lleva los talones hacia los glúteos y baja controlando.","errores":"Despegar la cadera; impulso al empezar."},{"id":"curl-nordico","nombre":"Curl femoral nórdico asistido","musculo":"Femoral","equipo":"corporal","tipo":"c","indirectos":["gluteo"],"carga":"corporal","patron":"curl-rodilla","dificultad":3,"orden":5,"instrucciones":"Rodillas apoyadas y pies sujetos. Baja el tronco recto lo más despacio que puedas y ayúdate con las manos o una banda.","errores":"Doblar la cadera; dejarse caer."},{"id":"peso-muerto-rumano","nombre":"Peso muerto rumano","musculo":"Femoral · glúteo","equipo":"barra","tipo":"c","indirectos":["dorsal","trapecio","antebrazo"],"patron":"bisagra","dificultad":2,"orden":1,"riesgo":true,"exige":["lumbar"],"instrucciones":"Rodillas algo flexionadas y fijas. Lleva la cadera atrás con la barra pegada a las piernas hasta notar el femoral y vuelve.","errores":"Redondear la espalda; convertirlo en sentadilla; bajar más de lo que permite tu flexibilidad."},{"id":"rumano-mancuernas","nombre":"Rumano con mancuernas","musculo":"Femoral · glúteo","equipo":"mancuernas","tipo":"c","indirectos":["dorsal","trapecio","antebrazo"],"patron":"bisagra","dificultad":1,"orden":2,"exige":["lumbar"],"instrucciones":"Mancuernas cerca de las piernas, cadera atrás y espalda neutra. Baja hasta notar el femoral y sube.","errores":"Alejar las mancuernas; redondear la espalda."},{"id":"hip-thrust","nombre":"Hip thrust","musculo":"Glúteo mayor","equipo":"barra","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":1,"requiere":["banco"],"instrucciones":"Espalda alta en el banco y barra sobre la cadera. Sube hasta alinear tronco y muslos y baja con control.","errores":"Arquear la zona lumbar arriba; pies demasiado lejos o cerca."},{"id":"hip-thrust-maquina","nombre":"Hip thrust en máquina","musculo":"Glúteo mayor","equipo":"maquina","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":2,"instrucciones":"Ajusta el cinturón o apoyo, sube la cadera hasta alinear tronco y muslos y baja despacio.","errores":"Empujar con la zona lumbar; medias repeticiones."},{"id":"hip-thrust-ligero","nombre":"Hip thrust ligero","musculo":"Glúteo","equipo":"barra","tipo":"a","indirectos":["femoral"],"sustituye":false,"patron":"empuje-cadera","dificultad":1,"orden":9,"generador":false,"instrucciones":"El mismo gesto del hip thrust con una carga cómoda y control.","errores":"Aumentar la carga sin control del recorrido."},{"id":"puente-una-pierna","nombre":"Puente de glúteo a una pierna","musculo":"Glúteo","equipo":"corporal","tipo":"a","indirectos":["femoral"],"carga":"corporal","patron":"empuje-cadera","dificultad":1,"orden":4,"unilateral":true,"instrucciones":"Tumbado, un pie apoyado. Sube la cadera sin que gire la pelvis y baja despacio.","errores":"Dejar caer un lado de la pelvis; arquear la espalda."},{"id":"pantorrilla-pie","nombre":"Pantorrilla de pie","musculo":"Gastrocnemio","equipo":"maquina","tipo":"i","patron":"talon-recta","dificultad":1,"orden":1,"instrucciones":"Punta del pie en el apoyo y rodilla casi recta. Baja el talón, para un instante y sube todo lo que puedas.","errores":"Rebotar; recorrido corto."},{"id":"pantorrilla-prensa","nombre":"Pantorrilla en prensa","musculo":"Gastrocnemio","equipo":"maquina","tipo":"i","patron":"talon-recta","dificultad":1,"orden":2,"instrucciones":"En la prensa, apoya la punta del pie. Baja el talón con control y empuja sin doblar las rodillas.","errores":"Rebotar; soltar los topes de seguridad."},{"id":"pantorrilla-sentado","nombre":"Pantorrilla sentado","musculo":"Sóleo","equipo":"maquina","tipo":"i","patron":"talon-flexionada","dificultad":1,"orden":1,"instrucciones":"Sentado con la rodilla a 90°. Baja el talón, para un instante y sube.","errores":"Rebotar; levantar con las manos."},{"id":"curl-inclinado","nombre":"Curl inclinado con mancuernas","musculo":"Bíceps (cabeza larga)","equipo":"mancuernas","tipo":"i","patron":"curl","dificultad":1,"orden":2,"requiere":["banco"],"instrucciones":"Banco inclinado y brazos colgando. Flexiona el codo sin adelantarlo y baja hasta extender.","errores":"Adelantar los codos; balancear.","indirectos":["antebrazo"]},{"id":"curl-bayesiano","nombre":"Curl bayesiano en polea","musculo":"Bíceps (cabeza larga)","equipo":"polea","tipo":"i","patron":"curl","dificultad":1,"orden":3,"unilateral":true,"instrucciones":"De espaldas a la polea baja, brazo algo atrás. Flexiona el codo y vuelve despacio.","errores":"Adelantar el hombro; girar el tronco.","indirectos":["antebrazo"]},{"id":"curl-barra","nombre":"Curl con barra","musculo":"Bíceps","equipo":"barra","tipo":"i","patron":"curl","dificultad":1,"orden":4,"instrucciones":"De pie, codos junto al cuerpo. Sube la barra y baja en 2–3 segundos.","errores":"Balancear la espalda; codos que se van adelante.","indirectos":["antebrazo"]},{"id":"curl-barra-z","nombre":"Curl con barra Z","musculo":"Bíceps","equipo":"barra","tipo":"i","patron":"curl","dificultad":1,"orden":1,"instrucciones":"Codos fijos a los lados. Sube la barra Z y baja con control.","errores":"Impulso con la cadera; bajar a medias.","indirectos":["antebrazo"]},{"id":"curl-predicador-maquina","nombre":"Curl en máquina predicador","musculo":"Bíceps","equipo":"maquina","tipo":"i","patron":"curl","dificultad":1,"orden":5,"instrucciones":"Brazos apoyados en la almohadilla. Flexiona y baja despacio sin soltar abajo.","errores":"Despegar los brazos; extender de golpe.","indirectos":["antebrazo"]},{"id":"curl-martillo","nombre":"Curl martillo","musculo":"Braquial · antebrazo","equipo":"mancuernas","tipo":"i","patron":"curl-neutro","dificultad":1,"orden":1,"instrucciones":"Palmas enfrentadas y codos junto al cuerpo. Sube sin balanceo y baja con control.","errores":"Adelantar los codos; impulso."},{"id":"curl-martillo-polea","nombre":"Curl martillo en polea","musculo":"Braquial · antebrazo","equipo":"polea","tipo":"i","alias":["Curl martillo en polea con cuerda"],"patron":"curl-neutro","dificultad":1,"orden":2,"instrucciones":"Cuerda en la polea baja y palmas enfrentadas. Flexiona y vuelve despacio.","errores":"Separarse demasiado; tirar con la espalda."},{"id":"frances-barra-z","nombre":"Press francés con barra Z","musculo":"Tríceps (cabeza larga)","equipo":"barra","tipo":"i","patron":"extension-codo-cabeza","dificultad":2,"orden":3,"requiere":["banco"],"instrucciones":"Tumbado, baja la barra detrás de la cabeza moviendo solo los codos y extiende.","errores":"Abrir los codos; convertirlo en un press."},{"id":"frances-polea","nombre":"Press francés en polea","musculo":"Tríceps (cabeza larga)","equipo":"polea","tipo":"i","patron":"extension-codo-cabeza","dificultad":1,"orden":4,"requiere":["banco"],"instrucciones":"Con la polea detrás, extiende los codos y vuelve hasta notar el estiramiento.","errores":"Mover los hombros; codos abiertos."},{"id":"extension-cabeza-polea","nombre":"Extensión de tríceps sobre la cabeza en polea","musculo":"Tríceps (cabeza larga)","equipo":"polea","tipo":"i","alias":["Extensión sobre la cabeza en polea"],"patron":"extension-codo-cabeza","dificultad":1,"orden":1,"instrucciones":"De espaldas a la polea, codos junto a la cabeza. Extiende y vuelve despacio.","errores":"Arquear la espalda; codos que se abren."},{"id":"extension-mancuerna","nombre":"Extensión con mancuerna a dos manos","musculo":"Tríceps (cabeza larga)","equipo":"mancuernas","tipo":"i","alias":["Extensión con mancuerna"],"patron":"extension-codo-cabeza","dificultad":1,"orden":2,"instrucciones":"Una mancuerna con las dos manos sobre la cabeza. Baja por detrás y extiende.","errores":"Arquear la zona lumbar; bajar sin control."},{"id":"pushdown-cuerda","nombre":"Pushdown de tríceps con cuerda","musculo":"Tríceps (cabeza lateral)","equipo":"polea","tipo":"i","alias":["Pushdown con cuerda"],"patron":"extension-codo","dificultad":1,"orden":1,"instrucciones":"Codos pegados al cuerpo. Extiende separando la cuerda abajo y vuelve hasta 90°.","errores":"Mover los codos; empujar con el peso del cuerpo."},{"id":"pushdown-barra-v","nombre":"Pushdown con barra V","musculo":"Tríceps (cabeza lateral)","equipo":"polea","tipo":"i","patron":"extension-codo","dificultad":1,"orden":2,"instrucciones":"Codos fijos a los lados. Empuja la barra abajo y vuelve despacio.","errores":"Inclinarse sobre la barra; recorrido corto."},{"id":"fondos-maquina","nombre":"Fondos en máquina","musculo":"Tríceps","equipo":"maquina","tipo":"a","indirectos":["pecho","hombro"],"patron":"empuje-cerrado","dificultad":1,"orden":2,"instrucciones":"Tronco vertical y codos hacia atrás. Empuja las asas abajo y vuelve con control.","errores":"Encoger los hombros; rebotar."},{"id":"press-cerrado-smith","nombre":"Press cerrado en Smith","musculo":"Tríceps","equipo":"smith","tipo":"a","indirectos":["pecho","hombro"],"patron":"empuje-cerrado","dificultad":2,"orden":3,"requiere":["banco"],"instrucciones":"Manos a la anchura de los hombros. Baja la barra al pecho bajo con los codos cerca del cuerpo y empuja.","errores":"Agarre demasiado estrecho; codos abiertos."},{"id":"superserie-curl-extension","nombre":"Superserie: curl en polea + extensión de tríceps en polea","musculo":"Bíceps · tríceps","equipo":"polea","tipo":"i","carga":"combinada","patron":"curl","dificultad":1,"orden":9,"generador":false,"instrucciones":"Curl en polea y, sin descansar, extensión de tríceps en polea. Descansa al terminar los dos.","errores":"Usar demasiado peso y perder el recorrido."},{"id":"curl-extension-mancuernas","nombre":"Curl y extensión con mancuernas","musculo":"Bíceps · tríceps","equipo":"mancuernas","tipo":"i","carga":"combinada","patron":"curl","dificultad":1,"orden":9,"generador":false,"instrucciones":"Curl con mancuernas seguido de extensión de tríceps con mancuerna, con descanso al final de los dos.","errores":"Balancear por la fatiga."},{"id":"piernas-colgado","nombre":"Elevación de piernas colgado","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"corporal","patron":"flexion-tronco","dificultad":3,"orden":4,"requiere":["dominadas"],"instrucciones":"Colgado, eleva las piernas enrollando la pelvis hacia arriba y baja sin balancearte.","errores":"Usar impulso; mover solo las piernas sin enrollar la pelvis."},{"id":"rodillas-banco","nombre":"Elevación de rodillas en banco","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"corporal","patron":"flexion-tronco","dificultad":1,"orden":3,"requiere":["banco"],"instrucciones":"Sentado en el borde del banco o tumbado, lleva las rodillas al pecho enrollando la pelvis y vuelve.","errores":"Tirar solo de las piernas; arquear la zona lumbar."},{"id":"crunch-polea","nombre":"Crunch en polea alta","musculo":"Abdomen","equipo":"polea","tipo":"i","patron":"flexion-tronco","dificultad":1,"orden":1,"instrucciones":"De rodillas ante la polea, enrolla el tronco llevando los codos hacia las rodillas y vuelve.","errores":"Sentarse sobre los talones; tirar con los brazos."},{"id":"crunch-maquina","nombre":"Crunch en máquina","musculo":"Abdomen","equipo":"maquina","tipo":"i","patron":"flexion-tronco","dificultad":1,"orden":2,"instrucciones":"Ajusta el asiento, enrolla el tronco y vuelve despacio.","errores":"Tirar con los brazos; volver de golpe."},{"id":"rueda-abdominal","nombre":"Rueda abdominal","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"corporal","patron":"antiextension","dificultad":3,"orden":3,"exige":["lumbar"],"instrucciones":"De rodillas, avanza la rueda manteniendo el abdomen firme y vuelve antes de que se hunda la zona lumbar.","errores":"Dejar caer la cadera; avanzar más de lo que controlas."},{"id":"plancha-larga","nombre":"Plancha larga","musculo":"Abdomen","equipo":"corporal","tipo":"i","carga":"combinada","sustituye":false,"patron":"antiextension","dificultad":1,"orden":9,"generador":false,"instrucciones":"Plancha con los codos algo adelantados, cuerpo en línea y abdomen firme. Mantén el tiempo indicado.","errores":"Cadera hundida o muy alta; aguantar la respiración."},{"id":"press-banca","nombre":"Press de banca con barra","musculo":"Pecho medio","equipo":"barra","tipo":"c","indirectos":["hombro","triceps"],"alias":["Press banca","Press de banca","Press plano con barra"],"patron":"empuje-horizontal","dificultad":2,"orden":1,"riesgo":true,"exige":["hombro"],"requiere":["banco"],"instrucciones":"Tumbado, escápulas juntas y pies firmes. Baja la barra a la mitad del pecho con control y empuja. Usa topes o alguien que te ayude.","errores":"Rebotar la barra; despegar los glúteos; codos totalmente abiertos."},{"id":"press-banca-pausa","nombre":"Press de banca con pausa","musculo":"Pecho medio","equipo":"barra","tipo":"c","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":3,"orden":7,"riesgo":true,"exige":["hombro"],"requiere":["banco"],"instrucciones":"Igual que el press de banca, parando la barra un segundo quieta sobre el pecho antes de empujar.","errores":"Relajar el cuerpo en la pausa; hundir la barra."},{"id":"press-suelo-mancuernas","nombre":"Press de pecho en el suelo con mancuernas","musculo":"Pecho medio","equipo":"mancuernas","tipo":"c","indirectos":["triceps","hombro"],"alias":["Floor press con mancuernas"],"patron":"empuje-horizontal","dificultad":1,"orden":6,"instrucciones":"Tumbado en el suelo con las rodillas flexionadas. Baja hasta que los brazos toquen el suelo con suavidad y empuja.","errores":"Golpear el suelo con los codos; muñecas dobladas."},{"id":"press-smith-plano","nombre":"Press plano en Smith","musculo":"Pecho medio","equipo":"smith","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":1,"orden":6,"requiere":["banco"],"instrucciones":"Banco centrado para que la barra baje a la mitad del pecho. Baja con control y empuja.","errores":"Banco mal colocado; rebotar la barra."},{"id":"flexiones","nombre":"Flexiones","musculo":"Pecho medio","equipo":"corporal","tipo":"c","indirectos":["hombro","triceps","abs"],"alias":["Lagartijas","Push-ups"],"patron":"empuje-horizontal","dificultad":1,"orden":8,"carga":"corporal","instrucciones":"Manos algo más anchas que los hombros y cuerpo en línea. Baja el pecho cerca del suelo y sube.","errores":"Hundir la cadera; adelantar la cabeza; medio recorrido."},{"id":"flexiones-inclinadas","nombre":"Flexiones con manos elevadas","musculo":"Pecho medio","equipo":"corporal","tipo":"c","indirectos":["hombro","triceps"],"alias":["Flexiones inclinadas"],"patron":"empuje-horizontal","dificultad":1,"orden":9,"carga":"corporal","instrucciones":"Apoya las manos en un banco o una mesa firme. Cuerpo en línea, baja el pecho al borde y empuja.","errores":"Apoyo inestable; doblar la cadera."},{"id":"flexiones-pies-elevados","nombre":"Flexiones con pies elevados","musculo":"Pecho superior","equipo":"corporal","tipo":"c","indirectos":["hombro","triceps","abs"],"alias":["Flexiones declinadas"],"patron":"empuje-inclinado","dificultad":2,"orden":8,"carga":"corporal","instrucciones":"Pies en un banco o escalón y manos en el suelo. Baja el pecho con el cuerpo en línea y empuja.","errores":"Arquear la zona lumbar; subir la cadera."},{"id":"flexiones-banda","nombre":"Flexiones con banda elástica","musculo":"Pecho medio","equipo":"banda","tipo":"c","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":2,"orden":9,"carga":"corporal","instrucciones":"Pasa la banda por la espalda y sujétala con las manos. Haz la flexión con el cuerpo en línea.","errores":"Banda mal sujeta; perder la línea del cuerpo."},{"id":"press-banda","nombre":"Press de pecho con banda","musculo":"Pecho medio","equipo":"banda","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-horizontal","dificultad":1,"orden":9,"carga":"corporal","instrucciones":"Banda anclada detrás a la altura del pecho. Da un paso adelante, empuja al frente y vuelve despacio.","errores":"Anclaje inseguro; echar el tronco adelante."},{"id":"press-declinado-barra","nombre":"Press declinado con barra","musculo":"Pecho inferior","equipo":"barra","tipo":"c","indirectos":["triceps","hombro"],"patron":"empuje-declinado","dificultad":2,"orden":4,"riesgo":true,"exige":["hombro"],"requiere":["banco"],"instrucciones":"Banco declinado con las piernas sujetas. Baja la barra a la parte baja del pecho y empuja.","errores":"Levantar la barra sin ayuda ni topes; rebotar."},{"id":"press-declinado-mancuernas","nombre":"Press declinado con mancuernas","musculo":"Pecho inferior","equipo":"mancuernas","tipo":"a","indirectos":["triceps","hombro"],"patron":"empuje-declinado","dificultad":2,"orden":5,"requiere":["banco"],"instrucciones":"Banco declinado y piernas sujetas. Baja las mancuernas a los lados del pecho y empuja.","errores":"Entrar y salir del banco sin control; chocar las mancuernas."},{"id":"fondos-asistidos","nombre":"Fondos asistidos en máquina","musculo":"Pecho inferior · tríceps","equipo":"maquina","tipo":"a","indirectos":["hombro"],"patron":"empuje-declinado","dificultad":1,"orden":1,"carga":"asistida","instrucciones":"Elige la ayuda que te permita bajar con control. Baja con el tronco algo inclinado y sube.","errores":"Poca ayuda y medio recorrido; encoger los hombros."},{"id":"aperturas-planas","nombre":"Aperturas planas con mancuernas","musculo":"Pecho","equipo":"mancuernas","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":5,"requiere":["banco"],"instrucciones":"Tumbado, codos algo flexionados y fijos. Abre en arco hasta un estiramiento cómodo y cierra.","errores":"Demasiado peso; bajar más de lo que controlas."},{"id":"aperturas-banda","nombre":"Aperturas con banda","musculo":"Pecho","equipo":"banda","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"Banda anclada detrás a la altura del pecho. Cierra los brazos en arco y vuelve despacio.","errores":"Doblar los codos; banda floja en la parte abierta."},{"id":"cruce-unilateral","nombre":"Cruce en polea a una mano","musculo":"Pecho","equipo":"polea","tipo":"i","indirectos":["hombro"],"patron":"apertura","dificultad":1,"orden":6,"unilateral":true,"instrucciones":"Polea a la altura del hombro. Lleva la mano en arco hasta delante del pecho y vuelve.","errores":"Girar el tronco para ayudar."},{"id":"aperturas-maquina-inclinada","nombre":"Aperturas inclinadas en polea","musculo":"Pecho superior","equipo":"polea","tipo":"i","indirectos":["hombro"],"alias":["Cruces inclinados en banco"],"patron":"apertura","dificultad":2,"orden":8,"requiere":["banco"],"instrucciones":"Banco inclinado entre dos poleas bajas. Cierra en arco sobre la parte alta del pecho y abre despacio.","errores":"Convertirlo en un press; perder la posición del banco."},{"id":"press-inclinado-hammer","nombre":"Press inclinado en máquina de palancas","musculo":"Pecho superior","equipo":"maquina","tipo":"a","indirectos":["hombro","triceps"],"patron":"empuje-inclinado","dificultad":1,"orden":5,"instrucciones":"Asiento para que las asas queden en la parte alta del pecho. Empuja en diagonal y vuelve despacio.","errores":"Despegar la espalda; encoger los hombros."},{"id":"press-inclinado-barra-15","nombre":"Press con inclinación baja con barra","musculo":"Pecho superior","equipo":"barra","tipo":"c","indirectos":["hombro","triceps"],"patron":"empuje-inclinado","dificultad":2,"orden":6,"riesgo":true,"exige":["hombro"],"requiere":["banco"],"instrucciones":"Banco a unos 15°. Baja la barra entre el centro y la parte alta del pecho y empuja.","errores":"Rebotar; separar los glúteos del banco."},{"id":"dominadas","nombre":"Dominadas","musculo":"Dorsal ancho","equipo":"corporal","tipo":"c","indirectos":["biceps","trapecio","antebrazo"],"alias":["Dominadas pronas","Pull-ups"],"patron":"traccion-vertical","dificultad":2,"orden":4,"carga":"corporal","requiere":["dominadas"],"instrucciones":"Agarre algo más ancho que los hombros. Sube llevando el pecho hacia la barra y baja hasta casi extender los brazos.","errores":"Balancearse; encoger los hombros; medio recorrido."},{"id":"dominadas-supinas","nombre":"Dominadas supinas","musculo":"Dorsal ancho","equipo":"corporal","tipo":"c","indirectos":["biceps","trapecio","antebrazo"],"alias":["Chin-ups"],"patron":"traccion-vertical","dificultad":2,"orden":5,"carga":"corporal","requiere":["dominadas"],"instrucciones":"Palmas hacia ti, manos a la anchura de los hombros. Sube el pecho a la barra y baja con control.","errores":"Dejarse caer; tirar solo con los brazos."},{"id":"dominadas-negativas","nombre":"Dominadas negativas","musculo":"Dorsal ancho","equipo":"corporal","tipo":"a","indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":7,"carga":"corporal","requiere":["dominadas"],"instrucciones":"Súbete con un apoyo hasta la barra y baja lo más despacio que puedas, unos 3–5 segundos.","errores":"Dejarse caer; saltar sin control."},{"id":"dominadas-banda","nombre":"Dominadas asistidas con banda","musculo":"Dorsal ancho","equipo":"corporal","tipo":"a","indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":6,"carga":"corporal","requiere":["dominadas"],"instrucciones":"Banda colgada de la barra y un pie o rodilla en ella. Sube y baja con control.","errores":"Rebotar en la banda; banda en mal estado."},{"id":"jalon-ancho","nombre":"Jalón al pecho, agarre ancho","musculo":"Dorsal ancho","equipo":"polea","tipo":"c","indirectos":["biceps","trapecio","antebrazo"],"alias":["Jalón al pecho"],"patron":"traccion-vertical","dificultad":1,"orden":3,"instrucciones":"Agarre algo más ancho que los hombros. Lleva la barra a la parte alta del pecho y vuelve hasta estirar.","errores":"Tirar tras la nuca; echarse muy atrás."},{"id":"jalon-supino","nombre":"Jalón al pecho, agarre supino","musculo":"Dorsal ancho","equipo":"polea","tipo":"a","indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":6,"instrucciones":"Palmas hacia ti. Tira llevando los codos hacia las costillas y vuelve estirando.","errores":"Usar la inercia; muñecas dobladas."},{"id":"jalon-maquina","nombre":"Jalón en máquina de palancas","musculo":"Dorsal ancho","equipo":"maquina","tipo":"a","indirectos":["biceps","antebrazo"],"patron":"traccion-vertical","dificultad":1,"orden":4,"instrucciones":"Muslos sujetos y pecho alto. Tira de las palancas hacia los lados del pecho y vuelve despacio.","errores":"Soltar la vuelta; encoger los hombros."},{"id":"jalon-banda","nombre":"Jalón con banda","musculo":"Dorsal ancho","equipo":"banda","tipo":"a","indirectos":["biceps"],"patron":"traccion-vertical","dificultad":1,"orden":8,"carga":"corporal","instrucciones":"Banda anclada arriba. De rodillas, tira llevando los codos a las costillas y vuelve despacio.","errores":"Anclaje inseguro; tirar con la espalda."},{"id":"remo-invertido","nombre":"Remo invertido","musculo":"Dorsal · romboides","equipo":"corporal","tipo":"c","indirectos":["biceps","hombro","antebrazo"],"alias":["Remo australiano"],"patron":"traccion-horizontal","dificultad":1,"orden":7,"carga":"corporal","requiere":["paralelas"],"instrucciones":"Cuélgate bajo una barra baja con el cuerpo recto. Lleva el pecho a la barra y baja con control.","errores":"Hundir la cadera; adelantar la cabeza."},{"id":"remo-mancuernas-inclinado","nombre":"Remo inclinado con dos mancuernas","musculo":"Espalda media · dorsal","equipo":"mancuernas","tipo":"c","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":2,"orden":6,"exige":["lumbar"],"instrucciones":"Cadera atrás y espalda neutra. Lleva las mancuernas hacia la cadera y baja con control.","errores":"Redondear la espalda; dar tirones."},{"id":"remo-banco-inclinado","nombre":"Remo con mancuernas y pecho apoyado en banco","musculo":"Dorsal · romboides","equipo":"mancuernas","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":2,"requiere":["banco"],"instrucciones":"Tumbado boca abajo en un banco inclinado. Tira de las mancuernas juntando las escápulas y baja.","errores":"Despegar el pecho; encoger los hombros."},{"id":"remo-smith","nombre":"Remo en Smith","musculo":"Espalda media · dorsal","equipo":"smith","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":7,"exige":["lumbar"],"instrucciones":"Barra guiada a la altura de las rodillas, cadera atrás. Tira hacia el abdomen y baja con control.","errores":"Redondear la espalda; pies mal colocados."},{"id":"remo-banda","nombre":"Remo con banda","musculo":"Dorsal · romboides","equipo":"banda","tipo":"a","indirectos":["biceps","hombro"],"patron":"traccion-horizontal","dificultad":1,"orden":8,"carga":"corporal","instrucciones":"Banda anclada delante o en los pies. Tira hacia el abdomen juntando las escápulas y vuelve.","errores":"Banda mal sujeta; redondear la espalda."},{"id":"remo-polea-unilateral","nombre":"Remo en polea a una mano","musculo":"Dorsal ancho","equipo":"polea","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":5,"unilateral":true,"instrucciones":"Sentado o de pie, lleva el codo hacia la cadera y vuelve hasta estirar.","errores":"Girar el tronco; tirar con el bíceps."},{"id":"remo-polea-ancho","nombre":"Remo en polea con agarre ancho","musculo":"Espalda media · trapecio","equipo":"polea","tipo":"a","indirectos":["biceps","hombro","antebrazo"],"patron":"traccion-horizontal","dificultad":1,"orden":6,"instrucciones":"Agarre ancho, espalda larga. Lleva la barra al pecho bajo abriendo los codos y vuelve.","errores":"Balancear el tronco; encoger los hombros."},{"id":"remo-seal","nombre":"Remo tumbado con barra","musculo":"Espalda media · dorsal","equipo":"barra","tipo":"c","indirectos":["biceps","hombro","antebrazo"],"alias":["Seal row"],"patron":"traccion-horizontal","dificultad":2,"orden":4,"requiere":["banco"],"instrucciones":"Tumbado boca abajo en un banco alto. Tira de la barra hacia el banco y baja con control.","errores":"Banco inestable; medio recorrido."},{"id":"pullover-maquina","nombre":"Pullover en máquina","musculo":"Dorsal (aislado)","equipo":"maquina","tipo":"i","indirectos":["triceps"],"patron":"extension-hombro","dificultad":1,"orden":3,"instrucciones":"Codos en las almohadillas. Lleva los brazos abajo en arco y vuelve hasta un estiramiento cómodo.","errores":"Arquear la espalda; soltar la vuelta."},{"id":"pullover-banda","nombre":"Pullover con banda","musculo":"Dorsal (aislado)","equipo":"banda","tipo":"i","indirectos":["triceps"],"patron":"extension-hombro","dificultad":1,"orden":5,"carga":"corporal","instrucciones":"Banda anclada arriba y brazos casi rectos. Baja las manos hasta los muslos y vuelve.","errores":"Doblar los codos; balancearse."},{"id":"encogimientos-mancuernas","nombre":"Encogimientos con mancuernas","musculo":"Trapecio","equipo":"mancuernas","tipo":"i","indirectos":["antebrazo"],"patron":"encogimiento","dificultad":1,"orden":1,"instrucciones":"Brazos rectos. Eleva los hombros hacia las orejas, para un instante y baja despacio.","errores":"Girar los hombros; doblar los codos."},{"id":"encogimientos-barra","nombre":"Encogimientos con barra","musculo":"Trapecio","equipo":"barra","tipo":"i","indirectos":["antebrazo"],"patron":"encogimiento","dificultad":1,"orden":2,"instrucciones":"Barra delante de los muslos y brazos rectos. Eleva los hombros en vertical y baja con control.","errores":"Impulso con las piernas; cabeza adelantada."},{"id":"encogimientos-maquina","nombre":"Encogimientos en máquina","musculo":"Trapecio","equipo":"maquina","tipo":"i","indirectos":["antebrazo"],"patron":"encogimiento","dificultad":1,"orden":3,"instrucciones":"Sujeta las asas con los brazos rectos, eleva los hombros y baja despacio.","errores":"Recorrido mínimo con mucho peso."},{"id":"encogimientos-polea","nombre":"Encogimientos en polea","musculo":"Trapecio","equipo":"polea","tipo":"i","indirectos":["antebrazo"],"patron":"encogimiento","dificultad":1,"orden":4,"instrucciones":"Barra en la polea baja y brazos rectos. Eleva los hombros y baja con control.","errores":"Doblar los codos; balancearse."},{"id":"press-militar-barra","nombre":"Press militar con barra","musculo":"Deltoides anterior y lateral","equipo":"barra","tipo":"c","indirectos":["triceps","abs"],"alias":["Press militar","Press de hombro con barra"],"patron":"empuje-vertical","dificultad":2,"orden":2,"riesgo":true,"exige":["hombro","lumbar"],"instrucciones":"De pie, barra en la parte alta del pecho y abdomen firme. Empuja por encima de la cabeza y baja con control.","errores":"Arquear la zona lumbar; empujar la barra hacia delante."},{"id":"press-militar-smith","nombre":"Press militar sentado en Smith","musculo":"Deltoides anterior y lateral","equipo":"smith","tipo":"a","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":1,"orden":4,"requiere":["banco"],"instrucciones":"Banco casi vertical bajo la barra guiada. Baja hasta la altura del mentón y empuja.","errores":"Bajar por detrás de la cabeza; arquear la espalda."},{"id":"press-arnold","nombre":"Press con giro de mancuernas","musculo":"Deltoides anterior y lateral","equipo":"mancuernas","tipo":"a","indirectos":["triceps"],"alias":["Press Arnold"],"patron":"empuje-vertical","dificultad":2,"orden":5,"requiere":["banco"],"instrucciones":"Empieza con las palmas hacia ti y gíralas al empujar por encima de la cabeza. Baja con control.","errores":"Girar deprisa; arquear la espalda."},{"id":"press-banda-hombro","nombre":"Press de hombro con banda","musculo":"Deltoides anterior y lateral","equipo":"banda","tipo":"a","indirectos":["triceps"],"patron":"empuje-vertical","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"Pisa la banda y sujeta los extremos a la altura de los hombros. Empuja arriba y baja despacio.","errores":"Banda mal pisada; arquear la espalda."},{"id":"flexiones-pica","nombre":"Flexiones en pica","musculo":"Deltoides anterior","equipo":"corporal","tipo":"c","indirectos":["triceps"],"alias":["Pike push-ups"],"patron":"empuje-vertical","dificultad":2,"orden":6,"carga":"corporal","exige":["hombro"],"instrucciones":"Cadera alta formando una V invertida. Lleva la cabeza hacia el suelo entre las manos y empuja.","errores":"Doblar la cadera hacia abajo; apoyar la cabeza con peso."},{"id":"elevacion-frontal-mancuernas","nombre":"Elevación frontal con mancuernas","musculo":"Deltoides anterior","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"elevacion-frontal","dificultad":1,"orden":1,"instrucciones":"Eleva los brazos delante hasta la altura de los hombros y baja despacio.","errores":"Balancear el tronco; subir con impulso."},{"id":"elevacion-frontal-polea","nombre":"Elevación frontal en polea","musculo":"Deltoides anterior","equipo":"polea","tipo":"i","indirectos":[],"patron":"elevacion-frontal","dificultad":1,"orden":3,"instrucciones":"De espaldas a la polea baja, eleva el brazo delante hasta la altura del hombro y baja.","errores":"Inclinarse atrás; doblar los codos."},{"id":"laterales-banda","nombre":"Elevaciones laterales con banda","musculo":"Deltoides lateral","equipo":"banda","tipo":"i","indirectos":[],"patron":"elevacion-lateral","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"Pisa la banda y eleva los brazos a los lados hasta la altura de los hombros. Baja despacio.","errores":"Encoger el trapecio; banda demasiado dura."},{"id":"laterales-inclinado","nombre":"Elevación lateral tumbado de lado en banco inclinado","musculo":"Deltoides lateral","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"elevacion-lateral","dificultad":2,"orden":5,"unilateral":true,"requiere":["banco"],"instrucciones":"De lado sobre un banco inclinado. Eleva el brazo de fuera hasta la altura del hombro y baja con control.","errores":"Rodar el cuerpo; usar demasiado peso."},{"id":"laterales-polea-doble","nombre":"Elevaciones laterales en polea a dos manos","musculo":"Deltoides lateral","equipo":"polea","tipo":"i","indirectos":[],"patron":"elevacion-lateral","dificultad":1,"orden":4,"instrucciones":"Poleas bajas cruzadas. Eleva los dos brazos hasta la altura del hombro y baja despacio.","errores":"Balancearse; encoger los hombros."},{"id":"remo-menton-polea","nombre":"Remo al mentón en polea con agarre ancho","musculo":"Deltoides lateral","equipo":"polea","tipo":"i","indirectos":["trapecio","biceps"],"patron":"elevacion-lateral","dificultad":2,"orden":8,"exige":["hombro"],"instrucciones":"Agarre ancho. Sube la barra cerca del cuerpo solo hasta la altura del pecho y baja con control.","errores":"Subir los codos por encima del hombro; agarre muy estrecho."},{"id":"pajaros-banda","nombre":"Aperturas posteriores con banda","musculo":"Deltoides posterior","equipo":"banda","tipo":"i","indirectos":["trapecio"],"alias":["Pull-apart con banda"],"patron":"elevacion-posterior","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"Banda delante con los brazos casi rectos. Sepárala abriendo los brazos y vuelve despacio.","errores":"Arquear la espalda; doblar los codos."},{"id":"pajaros-banco","nombre":"Pájaros con pecho apoyado en banco inclinado","musculo":"Deltoides posterior","equipo":"mancuernas","tipo":"i","indirectos":["trapecio"],"patron":"elevacion-posterior","dificultad":1,"orden":2,"requiere":["banco"],"instrucciones":"Boca abajo en banco inclinado. Abre los brazos a los lados hasta la línea de los hombros y baja.","errores":"Despegar el pecho; dar tirones."},{"id":"face-pull-banda","nombre":"Face pull con banda","musculo":"Deltoides posterior","equipo":"banda","tipo":"i","indirectos":["trapecio"],"patron":"elevacion-posterior","dificultad":1,"orden":6,"carga":"corporal","instrucciones":"Banda anclada a la altura de la cara. Tira hacia la frente separando las manos y vuelve.","errores":"Tirar con la espalda; anclaje inseguro."},{"id":"remo-posterior-mancuerna","nombre":"Remo abierto con mancuernas para hombro posterior","musculo":"Deltoides posterior","equipo":"mancuernas","tipo":"a","indirectos":["trapecio","biceps"],"patron":"elevacion-posterior","dificultad":2,"orden":5,"requiere":["banco"],"instrucciones":"Pecho apoyado en banco inclinado. Tira con los codos abiertos hacia los lados y baja.","errores":"Cerrar los codos; encoger los hombros."},{"id":"sentadilla-barra-alta","nombre":"Sentadilla con barra","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"c","indirectos":["femoral","abs","aductor"],"alias":["Sentadilla","Sentadilla trasera","Back squat"],"patron":"sentadilla","dificultad":2,"orden":1,"riesgo":true,"exige":["rodilla","lumbar"],"instrucciones":"Barra sobre el trapecio, tronco firme. Baja con control hasta la profundidad que mantienes con buena postura y sube. Usa los topes.","errores":"Redondear la zona lumbar; levantar los talones; rodillas hacia dentro."},{"id":"sentadilla-frontal","nombre":"Sentadilla frontal","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"c","indirectos":["abs","aductor"],"alias":["Front squat"],"patron":"sentadilla","dificultad":3,"orden":7,"riesgo":true,"exige":["rodilla"],"instrucciones":"Barra sobre los hombros por delante y codos altos. Baja con el tronco vertical y sube.","errores":"Dejar caer los codos; redondear la espalda."},{"id":"sentadilla-caja","nombre":"Sentadilla a caja","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"c","indirectos":["femoral","aductor"],"alias":["Box squat"],"patron":"sentadilla","dificultad":2,"orden":8,"riesgo":true,"exige":["lumbar"],"instrucciones":"Baja con control hasta tocar un cajón sin relajarte y sube.","errores":"Dejarse caer sobre el cajón; perder la tensión del tronco."},{"id":"sentadilla-goblet","nombre":"Sentadilla goblet","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"c","indirectos":["abs","aductor"],"alias":["Sentadilla copa"],"patron":"sentadilla","dificultad":1,"orden":5,"instrucciones":"Mancuerna pegada al pecho. Baja entre las piernas con el tronco alto y sube empujando el suelo.","errores":"Redondear la espalda; talones en el aire."},{"id":"sentadilla-mancuernas","nombre":"Sentadilla con mancuernas","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"c","indirectos":["aductor"],"patron":"sentadilla","dificultad":1,"orden":6,"instrucciones":"Una mancuerna en cada mano a los lados. Baja con el tronco firme y sube.","errores":"Inclinarse demasiado; medio recorrido."},{"id":"sentadilla-ciclista","nombre":"Sentadilla ciclista con mancuernas","musculo":"Cuádriceps","equipo":"mancuernas","tipo":"a","indirectos":["gluteo","aductor"],"patron":"sentadilla","dificultad":2,"orden":9,"exige":["rodilla"],"instrucciones":"Talones elevados y pies juntos. Baja con el tronco vertical y sube con control.","errores":"Perder el equilibrio; rebotar abajo."},{"id":"sentadilla-corporal","nombre":"Sentadilla con peso corporal","musculo":"Cuádriceps · glúteo","equipo":"corporal","tipo":"c","indirectos":["aductor"],"patron":"sentadilla","dificultad":1,"orden":9,"carga":"corporal","instrucciones":"Pies a la anchura de los hombros. Baja con control y sube empujando con todo el pie.","errores":"Talones en el aire; rodillas hacia dentro."},{"id":"sentadilla-smith","nombre":"Sentadilla en Smith","musculo":"Cuádriceps · glúteo","equipo":"smith","tipo":"c","indirectos":["femoral","aductor"],"patron":"sentadilla","dificultad":1,"orden":5,"exige":["rodilla"],"instrucciones":"Pies algo adelantados bajo la barra guiada. Baja con control y sube.","errores":"Pies mal colocados; despegar los talones."},{"id":"sentadilla-cinturon","nombre":"Sentadilla con cinturón","musculo":"Cuádriceps · glúteo","equipo":"maquina","tipo":"c","indirectos":["aductor"],"alias":["Belt squat"],"patron":"sentadilla","dificultad":2,"orden":6,"exige":["rodilla"],"instrucciones":"Carga colgada del cinturón y tronco alto. Baja con control y sube sin tirar con los brazos.","errores":"Echarse adelante; recorrido corto."},{"id":"sentadilla-banda","nombre":"Sentadilla con banda","musculo":"Cuádriceps · glúteo","equipo":"banda","tipo":"c","indirectos":["aductor"],"patron":"sentadilla","dificultad":1,"orden":9,"carga":"corporal","instrucciones":"Pisa la banda y sujétala a la altura de los hombros. Baja con control y sube.","errores":"Banda mal pisada; redondear la espalda."},{"id":"sentadilla-pistola-asistida","nombre":"Sentadilla a una pierna asistida","musculo":"Cuádriceps · glúteo","equipo":"corporal","tipo":"a","indirectos":["aductor"],"alias":["Pistol asistida"],"patron":"zancada","dificultad":3,"orden":8,"carga":"corporal","unilateral":true,"exige":["rodilla"],"instrucciones":"Sujétate a un apoyo. Baja con una pierna hasta donde controles y sube empujando con todo el pie.","errores":"Dejarse caer; rodilla hacia dentro."},{"id":"subida-cajon","nombre":"Subida al cajón con mancuernas","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["femoral","aductor"],"alias":["Step-up"],"patron":"zancada","dificultad":1,"orden":4,"unilateral":true,"requiere":["banco"],"instrucciones":"Pie completo sobre el cajón. Sube empujando con esa pierna y baja despacio.","errores":"Impulsarse con la pierna de abajo; cajón demasiado alto."},{"id":"subida-cajon-corporal","nombre":"Subida al cajón con peso corporal","musculo":"Cuádriceps · glúteo","equipo":"corporal","tipo":"a","indirectos":["femoral","aductor"],"patron":"zancada","dificultad":1,"orden":7,"carga":"corporal","unilateral":true,"instrucciones":"Pie completo sobre un escalón firme. Sube con esa pierna y baja despacio.","errores":"Impulsarse con el pie de abajo; escalón inestable."},{"id":"zancada-atras","nombre":"Zancada atrás con mancuernas","musculo":"Cuádriceps · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["femoral","aductor"],"alias":["Zancada inversa"],"patron":"zancada","dificultad":1,"orden":1,"unilateral":true,"instrucciones":"Da un paso atrás, baja la rodilla cerca del suelo y vuelve empujando con la pierna de delante.","errores":"Paso demasiado corto; perder el equilibrio."},{"id":"zancada-atras-corporal","nombre":"Zancada atrás con peso corporal","musculo":"Cuádriceps · glúteo","equipo":"corporal","tipo":"a","indirectos":["femoral","aductor"],"patron":"zancada","dificultad":1,"orden":6,"carga":"corporal","unilateral":true,"instrucciones":"Paso atrás, baja con control y vuelve empujando con el pie de delante.","errores":"Tronco que se cae; rodilla hacia dentro."},{"id":"bulgara-corporal","nombre":"Sentadilla búlgara con peso corporal","musculo":"Cuádriceps · glúteo","equipo":"corporal","tipo":"a","indirectos":["femoral","aductor"],"patron":"zancada","dificultad":2,"orden":7,"carga":"corporal","unilateral":true,"exige":["rodilla"],"requiere":["banco"],"instrucciones":"Pie trasero en un banco. Baja en vertical con la pierna delantera y sube.","errores":"Impulsarse con la pierna de atrás; paso muy corto."},{"id":"zancada-barra","nombre":"Zancada atrás con barra","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"a","indirectos":["femoral","aductor"],"patron":"zancada","dificultad":3,"orden":8,"unilateral":true,"instrucciones":"Barra sobre el trapecio. Paso atrás, baja con control y vuelve.","errores":"Cargar de más y perder el equilibrio."},{"id":"prensa-una-pierna","nombre":"Prensa a una pierna","musculo":"Cuádriceps · glúteo","equipo":"maquina","tipo":"a","indirectos":["femoral"],"patron":"prensa","dificultad":1,"orden":3,"unilateral":true,"instrucciones":"Un pie en la plataforma y pelvis apoyada. Baja con control y empuja sin bloquear de golpe.","errores":"Girar la pelvis; rodilla hacia dentro."},{"id":"prensa-pies-altos","nombre":"Prensa con pies altos","musculo":"Glúteo · femoral","equipo":"maquina","tipo":"a","indirectos":["cuadriceps"],"patron":"prensa","dificultad":1,"orden":5,"instrucciones":"Pies en la parte alta de la plataforma. Baja manteniendo la pelvis apoyada y empuja.","errores":"Despegar la pelvis; bajar más de lo que controlas."},{"id":"extension-cuadriceps-unilateral","nombre":"Extensión de cuádriceps a una pierna","musculo":"Cuádriceps","equipo":"maquina","tipo":"i","indirectos":[],"patron":"extension-rodilla","dificultad":1,"orden":2,"unilateral":true,"exige":["rodilla"],"instrucciones":"Con una pierna, extiende, para un instante y baja despacio.","errores":"Girar la cadera; dejar caer la carga."},{"id":"extension-banda","nombre":"Extensión de rodilla con banda","musculo":"Cuádriceps","equipo":"banda","tipo":"i","indirectos":[],"patron":"extension-rodilla","dificultad":1,"orden":5,"carga":"corporal","unilateral":true,"instrucciones":"Sentado, banda anclada atrás y en el tobillo. Extiende la rodilla y vuelve despacio.","errores":"Anclaje inseguro; tirones."},{"id":"curl-femoral-unilateral","nombre":"Curl femoral a una pierna","musculo":"Femoral","equipo":"maquina","tipo":"i","indirectos":[],"patron":"curl-rodilla","dificultad":1,"orden":3,"unilateral":true,"instrucciones":"Una pierna cada vez. Flexiona sin levantar la cadera y vuelve despacio.","errores":"Girar la cadera; usar impulso."},{"id":"curl-femoral-pelota","nombre":"Curl femoral deslizante","musculo":"Femoral","equipo":"corporal","tipo":"i","indirectos":["gluteo"],"alias":["Curl deslizante con toalla"],"patron":"curl-rodilla","dificultad":2,"orden":4,"carga":"corporal","instrucciones":"Tumbado boca arriba con los talones sobre una toalla en suelo liso. Cadera alta, desliza los talones y vuelve.","errores":"Dejar caer la cadera; ir deprisa."},{"id":"curl-femoral-banda","nombre":"Curl femoral con banda","musculo":"Femoral","equipo":"banda","tipo":"i","indirectos":[],"patron":"curl-rodilla","dificultad":1,"orden":5,"carga":"corporal","instrucciones":"Boca abajo, banda anclada y en el tobillo. Lleva el talón al glúteo y vuelve despacio.","errores":"Levantar la cadera; anclaje inseguro."},{"id":"curl-femoral-mancuerna","nombre":"Curl femoral tumbado con mancuerna","musculo":"Femoral","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"curl-rodilla","dificultad":2,"orden":4,"requiere":["banco"],"instrucciones":"Boca abajo en un banco, mancuerna sujeta entre los pies. Flexiona despacio y baja con control.","errores":"Mancuerna mal sujeta; usar demasiado peso."},{"id":"peso-muerto","nombre":"Peso muerto convencional","musculo":"Femoral · glúteo","equipo":"barra","tipo":"c","indirectos":["dorsal","trapecio","cuadriceps","antebrazo"],"alias":["Peso muerto","Deadlift"],"patron":"bisagra","dificultad":3,"orden":4,"riesgo":true,"exige":["lumbar"],"instrucciones":"Barra pegada a las piernas, espalda neutra y tronco firme. Empuja el suelo y levántate; baja con control.","errores":"Redondear la espalda; tirones; alejar la barra."},{"id":"peso-muerto-sumo","nombre":"Peso muerto sumo","musculo":"Glúteo · femoral","equipo":"barra","tipo":"c","indirectos":["cuadriceps","dorsal","trapecio","aductor","antebrazo"],"patron":"bisagra","dificultad":3,"orden":6,"riesgo":true,"exige":["lumbar"],"instrucciones":"Pies anchos y puntas algo hacia fuera. Baja la cadera con la espalda neutra y empuja el suelo.","errores":"Rodillas hacia dentro; cadera que sube antes."},{"id":"peso-muerto-hexagonal","nombre":"Peso muerto con barra hexagonal","musculo":"Cuádriceps · glúteo","equipo":"barra","tipo":"c","indirectos":["femoral","trapecio","dorsal","antebrazo"],"alias":["Trap bar"],"patron":"bisagra","dificultad":2,"orden":5,"riesgo":true,"exige":["lumbar"],"instrucciones":"Dentro de la barra hexagonal, espalda neutra. Empuja el suelo hasta quedar de pie y baja con control.","errores":"Redondear la espalda; dar tirones."},{"id":"rumano-una-pierna","nombre":"Rumano a una pierna con mancuerna","musculo":"Femoral · glúteo","equipo":"mancuernas","tipo":"a","indirectos":["dorsal","antebrazo"],"patron":"bisagra","dificultad":2,"orden":4,"unilateral":true,"instrucciones":"Con apoyo si hace falta, lleva la cadera atrás sobre una pierna y vuelve sin girar la pelvis.","errores":"Abrir la cadera; redondear la espalda."},{"id":"rumano-smith","nombre":"Rumano en Smith","musculo":"Femoral · glúteo","equipo":"smith","tipo":"c","indirectos":["dorsal","trapecio","antebrazo"],"patron":"bisagra","dificultad":1,"orden":3,"exige":["lumbar"],"instrucciones":"Barra guiada pegada a los muslos. Lleva la cadera atrás con la espalda neutra y vuelve.","errores":"Redondear la espalda; pies demasiado adelantados."},{"id":"rumano-banda","nombre":"Rumano con banda","musculo":"Femoral · glúteo","equipo":"banda","tipo":"a","indirectos":[],"patron":"bisagra","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"Pisa la banda, cadera atrás y espalda neutra. Vuelve a estar de pie apretando los glúteos.","errores":"Doblar la espalda; banda floja."},{"id":"bisagra-corporal","nombre":"Bisagra a una pierna con peso corporal","musculo":"Femoral · glúteo","equipo":"corporal","tipo":"a","indirectos":[],"patron":"bisagra","dificultad":1,"orden":8,"carga":"corporal","unilateral":true,"instrucciones":"Sobre una pierna y con apoyo, lleva la cadera atrás con la espalda recta y vuelve.","errores":"Girar la pelvis; ir deprisa."},{"id":"pull-through","nombre":"Extensión de cadera en polea","musculo":"Glúteo · femoral","equipo":"polea","tipo":"a","indirectos":[],"alias":["Pull-through"],"patron":"bisagra","dificultad":1,"orden":6,"instrucciones":"De espaldas a la polea baja con la cuerda entre las piernas. Cadera atrás y vuelve de pie.","errores":"Tirar con los brazos; arquear la espalda arriba."},{"id":"extension-lumbar","nombre":"Extensión de cadera en banco romano","musculo":"Femoral · glúteo","equipo":"corporal","tipo":"a","indirectos":["dorsal"],"alias":["Hiperextensiones"],"patron":"bisagra","dificultad":1,"orden":5,"carga":"corporal","requiere":["banco-romano"],"instrucciones":"Apoyo en la cadera, baja con la espalda neutra y sube hasta alinear el cuerpo.","errores":"Hiperextender arriba; subir con impulso."},{"id":"buenos-dias","nombre":"Buenos días con barra","musculo":"Femoral · glúteo","equipo":"barra","tipo":"c","indirectos":["dorsal"],"patron":"bisagra","dificultad":3,"orden":8,"riesgo":true,"exige":["lumbar"],"instrucciones":"Barra ligera sobre el trapecio. Lleva la cadera atrás con la espalda neutra y vuelve.","errores":"Usar demasiado peso; redondear la espalda."},{"id":"puente-gluteo-barra","nombre":"Puente de glúteo con barra","musculo":"Glúteo mayor","equipo":"barra","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":3,"instrucciones":"Tumbado en el suelo y barra sobre la cadera. Sube la cadera y baja con control.","errores":"Arquear la zona lumbar; pies mal colocados."},{"id":"puente-gluteo","nombre":"Puente de glúteo","musculo":"Glúteo mayor","equipo":"corporal","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"Tumbado con las rodillas flexionadas. Sube la cadera apretando los glúteos y baja despacio.","errores":"Empujar con la zona lumbar."},{"id":"hip-thrust-mancuerna","nombre":"Hip thrust con mancuerna","musculo":"Glúteo mayor","equipo":"mancuernas","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":3,"requiere":["banco"],"instrucciones":"Espalda alta en el banco y mancuerna sobre la cadera. Sube hasta alinear tronco y muslos y baja.","errores":"Arquear la zona lumbar; mancuerna inestable."},{"id":"hip-thrust-smith","nombre":"Hip thrust en Smith","musculo":"Glúteo mayor","equipo":"smith","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":4,"requiere":["banco"],"instrucciones":"Barra guiada sobre la cadera con protección. Sube hasta alinear tronco y muslos y baja.","errores":"Pies demasiado cerca; arquear la espalda."},{"id":"hip-thrust-una-pierna","nombre":"Hip thrust a una pierna","musculo":"Glúteo mayor","equipo":"corporal","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":2,"orden":6,"carga":"corporal","unilateral":true,"requiere":["banco"],"instrucciones":"Espalda alta en el banco y un pie apoyado. Sube la cadera sin girarla y baja.","errores":"Dejar caer un lado; empujar con la espalda."},{"id":"hip-thrust-banda","nombre":"Puente de glúteo con banda","musculo":"Glúteo mayor","equipo":"banda","tipo":"a","indirectos":["femoral"],"patron":"empuje-cadera","dificultad":1,"orden":6,"carga":"corporal","instrucciones":"Banda sobre la cadera sujeta a los lados. Sube la cadera y baja despacio.","errores":"Banda mal sujeta; arquear la espalda."},{"id":"patada-gluteo-polea","nombre":"Patada de glúteo en polea","musculo":"Glúteo mayor","equipo":"polea","tipo":"i","indirectos":["femoral"],"patron":"patada-cadera","dificultad":1,"orden":1,"unilateral":true,"instrucciones":"Tobillera en la polea baja y tronco apoyado. Lleva la pierna atrás sin arquear la espalda y vuelve.","errores":"Arquear la zona lumbar; balancear la pierna."},{"id":"patada-gluteo-maquina","nombre":"Patada de glúteo en máquina","musculo":"Glúteo mayor","equipo":"maquina","tipo":"i","indirectos":["femoral"],"patron":"patada-cadera","dificultad":1,"orden":2,"unilateral":true,"instrucciones":"Pie en la plataforma y tronco apoyado. Empuja atrás y vuelve despacio.","errores":"Girar la cadera; arquear la espalda."},{"id":"patada-gluteo-suelo","nombre":"Patada de glúteo en el suelo","musculo":"Glúteo mayor","equipo":"corporal","tipo":"i","indirectos":["femoral"],"patron":"patada-cadera","dificultad":1,"orden":3,"carga":"corporal","unilateral":true,"instrucciones":"A cuatro apoyos, lleva el talón hacia el techo con la rodilla flexionada y baja.","errores":"Arquear la zona lumbar; ir con impulso."},{"id":"abduccion-maquina","nombre":"Abducción de cadera en máquina","musculo":"Glúteo medio","equipo":"maquina","tipo":"i","indirectos":[],"patron":"abduccion-cadera","dificultad":1,"orden":1,"instrucciones":"Sentado con la espalda apoyada. Separa las piernas, para un instante y vuelve despacio.","errores":"Rebotar; usar impulso del tronco."},{"id":"abduccion-polea","nombre":"Abducción de cadera en polea","musculo":"Glúteo medio","equipo":"polea","tipo":"i","indirectos":[],"patron":"abduccion-cadera","dificultad":1,"orden":2,"unilateral":true,"instrucciones":"Tobillera en la polea baja. Separa la pierna hacia fuera sin inclinar el tronco y vuelve.","errores":"Inclinarse al lado contrario; impulso."},{"id":"abduccion-banda","nombre":"Abducción de cadera con banda","musculo":"Glúteo medio","equipo":"banda","tipo":"i","indirectos":[],"patron":"abduccion-cadera","dificultad":1,"orden":3,"carga":"corporal","instrucciones":"Banda por encima de las rodillas. Separa las rodillas y vuelve despacio.","errores":"Dejar que la banda cierre de golpe."},{"id":"abduccion-suelo","nombre":"Abducción de cadera tumbado de lado","musculo":"Glúteo medio","equipo":"corporal","tipo":"i","indirectos":[],"patron":"abduccion-cadera","dificultad":1,"orden":4,"carga":"corporal","unilateral":true,"instrucciones":"Tumbado de lado, eleva la pierna de arriba sin girar la cadera y baja despacio.","errores":"Rodar la cadera atrás; subir con impulso."},{"id":"pantorrilla-smith","nombre":"Pantorrilla de pie en Smith","musculo":"Gastrocnemio","equipo":"smith","tipo":"i","indirectos":[],"patron":"talon-recta","dificultad":1,"orden":3,"instrucciones":"Punta de los pies en un disco o escalón. Baja los talones con control y sube.","errores":"Rebotar; doblar las rodillas."},{"id":"pantorrilla-mancuerna","nombre":"Pantorrilla de pie a una pierna con mancuerna","musculo":"Gastrocnemio","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"talon-recta","dificultad":1,"orden":4,"unilateral":true,"instrucciones":"Un pie en un escalón y una mano apoyada. Baja el talón, para y sube.","errores":"Rebotar; perder el equilibrio."},{"id":"pantorrilla-corporal","nombre":"Pantorrilla a una pierna con peso corporal","musculo":"Gastrocnemio","equipo":"corporal","tipo":"i","indirectos":[],"patron":"talon-recta","dificultad":1,"orden":5,"carga":"corporal","unilateral":true,"instrucciones":"Punta del pie en un escalón firme. Baja el talón, para un instante y sube.","errores":"Rebotar; recorrido corto."},{"id":"pantorrilla-banda","nombre":"Extensión de tobillo con banda","musculo":"Gastrocnemio","equipo":"banda","tipo":"i","indirectos":[],"patron":"talon-recta","dificultad":1,"orden":7,"carga":"corporal","unilateral":true,"instrucciones":"Sentado con la pierna estirada y la banda en la punta del pie. Empuja y vuelve despacio.","errores":"Banda que resbala; ir deprisa."},{"id":"pantorrilla-sentado-mancuernas","nombre":"Pantorrilla sentado con mancuernas","musculo":"Sóleo","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"talon-flexionada","dificultad":1,"orden":2,"requiere":["banco"],"instrucciones":"Sentado, mancuernas sobre las rodillas y punta de los pies elevada. Baja los talones y sube.","errores":"Empujar con las manos; rebotar."},{"id":"curl-mancuernas","nombre":"Curl alterno con mancuernas","musculo":"Bíceps","equipo":"mancuernas","tipo":"i","indirectos":["antebrazo"],"alias":["Curl con mancuernas"],"patron":"curl","dificultad":1,"orden":3,"instrucciones":"De pie, gira la palma hacia arriba al subir y baja despacio.","errores":"Balancearse; adelantar los codos."},{"id":"curl-concentrado","nombre":"Curl concentrado","musculo":"Bíceps","equipo":"mancuernas","tipo":"i","indirectos":["antebrazo"],"patron":"curl","dificultad":1,"orden":7,"unilateral":true,"requiere":["banco"],"instrucciones":"Sentado, codo apoyado en el muslo. Sube y baja sin mover el brazo.","errores":"Levantar el codo; girar el tronco."},{"id":"curl-predicador-z","nombre":"Curl predicador con barra Z","musculo":"Bíceps","equipo":"barra","tipo":"i","indirectos":["antebrazo"],"patron":"curl","dificultad":2,"orden":6,"requiere":["banco"],"instrucciones":"Brazos apoyados en el banco predicador. Sube y baja con control sin soltar abajo.","errores":"Extender de golpe; despegar los brazos."},{"id":"curl-polea","nombre":"Curl en polea baja","musculo":"Bíceps","equipo":"polea","tipo":"i","indirectos":["antebrazo"],"patron":"curl","dificultad":1,"orden":4,"instrucciones":"Codos junto al cuerpo. Flexiona y vuelve despacio con tensión constante.","errores":"Echarse atrás; mover los codos."},{"id":"curl-banda","nombre":"Curl con banda","musculo":"Bíceps","equipo":"banda","tipo":"i","indirectos":["antebrazo"],"patron":"curl","dificultad":1,"orden":8,"carga":"corporal","instrucciones":"Pisa la banda y flexiona los codos sin moverlos. Baja despacio.","errores":"Balancearse; banda mal pisada."},{"id":"curl-arana","nombre":"Curl con pecho apoyado en banco","musculo":"Bíceps","equipo":"mancuernas","tipo":"i","indirectos":["antebrazo"],"alias":["Curl araña"],"patron":"curl","dificultad":1,"orden":6,"requiere":["banco"],"instrucciones":"Boca abajo en banco inclinado con los brazos colgando. Flexiona y baja con control.","errores":"Mover los hombros; medio recorrido."},{"id":"curl-inverso","nombre":"Curl inverso con barra Z","musculo":"Braquial · antebrazo","equipo":"barra","tipo":"i","indirectos":[],"patron":"curl-neutro","dificultad":1,"orden":3,"instrucciones":"Palmas hacia abajo. Sube con las muñecas rectas y baja despacio.","errores":"Doblar las muñecas; balancear."},{"id":"curl-martillo-cruzado","nombre":"Curl martillo cruzado","musculo":"Braquial · antebrazo","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"curl-neutro","dificultad":1,"orden":4,"unilateral":true,"instrucciones":"Lleva la mancuerna en diagonal hacia el hombro contrario y baja despacio.","errores":"Girar el tronco; impulso."},{"id":"curl-martillo-banda","nombre":"Curl martillo con banda","musculo":"Braquial · antebrazo","equipo":"banda","tipo":"i","indirectos":[],"patron":"curl-neutro","dificultad":1,"orden":5,"carga":"corporal","instrucciones":"Pisa la banda, palmas enfrentadas. Flexiona y baja despacio.","errores":"Balancearse; banda mal pisada."},{"id":"pushdown-unilateral","nombre":"Pushdown a una mano","musculo":"Tríceps (cabeza lateral)","equipo":"polea","tipo":"i","indirectos":[],"patron":"extension-codo","dificultad":1,"orden":3,"unilateral":true,"instrucciones":"Codo pegado al cuerpo. Extiende con un brazo y vuelve despacio.","errores":"Mover el codo; girar el tronco."},{"id":"pushdown-banda","nombre":"Pushdown con banda","musculo":"Tríceps (cabeza lateral)","equipo":"banda","tipo":"i","indirectos":[],"patron":"extension-codo","dificultad":1,"orden":6,"carga":"corporal","instrucciones":"Banda anclada arriba y codos junto al cuerpo. Extiende y vuelve despacio.","errores":"Anclaje inseguro; mover los codos."},{"id":"patada-triceps","nombre":"Patada de tríceps con mancuerna","musculo":"Tríceps","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"extension-codo","dificultad":1,"orden":4,"unilateral":true,"requiere":["banco"],"instrucciones":"Tronco inclinado y brazo paralelo al suelo. Extiende el codo y vuelve despacio.","errores":"Balancear el brazo; bajar el codo."},{"id":"patada-triceps-polea","nombre":"Patada de tríceps en polea","musculo":"Tríceps","equipo":"polea","tipo":"i","indirectos":[],"patron":"extension-codo","dificultad":1,"orden":5,"unilateral":true,"instrucciones":"Tronco inclinado y codo fijo. Extiende hacia atrás y vuelve con control.","errores":"Mover el hombro; usar demasiado peso."},{"id":"extension-triceps-maquina","nombre":"Extensión de tríceps en máquina","musculo":"Tríceps","equipo":"maquina","tipo":"i","indirectos":[],"patron":"extension-codo","dificultad":1,"orden":4,"instrucciones":"Brazos apoyados. Extiende los codos y vuelve despacio.","errores":"Despegar los codos; soltar la vuelta."},{"id":"frances-mancuernas","nombre":"Press francés con mancuernas","musculo":"Tríceps (cabeza larga)","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"extension-codo-cabeza","dificultad":1,"orden":3,"requiere":["banco"],"instrucciones":"Tumbado, baja las mancuernas a los lados de la cabeza moviendo solo los codos y extiende.","errores":"Abrir los codos; mover los hombros."},{"id":"extension-cabeza-banda","nombre":"Extensión de tríceps sobre la cabeza con banda","musculo":"Tríceps (cabeza larga)","equipo":"banda","tipo":"i","indirectos":[],"patron":"extension-codo-cabeza","dificultad":1,"orden":6,"carga":"corporal","instrucciones":"Pisa la banda y extiende los codos sobre la cabeza. Vuelve despacio.","errores":"Arquear la espalda; codos abiertos."},{"id":"press-cerrado-barra","nombre":"Press cerrado con barra","musculo":"Tríceps","equipo":"barra","tipo":"c","indirectos":["pecho","hombro"],"patron":"empuje-cerrado","dificultad":2,"orden":1,"riesgo":true,"requiere":["banco"],"instrucciones":"Manos a la anchura de los hombros. Baja la barra al pecho bajo y empuja con los codos cerca del cuerpo.","errores":"Agarre muy estrecho; rebotar la barra."},{"id":"flexiones-cerradas","nombre":"Flexiones con manos juntas","musculo":"Tríceps","equipo":"corporal","tipo":"a","indirectos":["pecho","hombro"],"alias":["Flexiones diamante"],"patron":"empuje-cerrado","dificultad":1,"orden":5,"carga":"corporal","instrucciones":"Manos a la anchura del pecho o menos y codos cerca del cuerpo. Baja con el cuerpo en línea y sube.","errores":"Abrir los codos; hundir la cadera."},{"id":"press-cerrado-mancuernas","nombre":"Press cerrado con mancuernas","musculo":"Tríceps","equipo":"mancuernas","tipo":"a","indirectos":["pecho","hombro"],"patron":"empuje-cerrado","dificultad":1,"orden":4,"requiere":["banco"],"instrucciones":"Mancuernas juntas sobre el pecho y codos cerca del cuerpo. Baja y empuja.","errores":"Separar las mancuernas; codos abiertos."},{"id":"fondos-paralelas-triceps","nombre":"Fondos en paralelas, tronco vertical","musculo":"Tríceps","equipo":"corporal","tipo":"c","indirectos":["pecho","hombro"],"patron":"empuje-cerrado","dificultad":3,"orden":6,"carga":"corporal","exige":["hombro"],"requiere":["paralelas"],"instrucciones":"Tronco vertical y codos hacia atrás. Baja hasta donde controles y empuja.","errores":"Bajar de más; hombros encogidos."},{"id":"crunch-suelo","nombre":"Crunch en el suelo","musculo":"Abdomen","equipo":"corporal","tipo":"i","indirectos":[],"alias":["Crunch"],"patron":"flexion-tronco","dificultad":1,"orden":5,"carga":"corporal","instrucciones":"Tumbado con las rodillas flexionadas. Enrolla el tronco despegando los omóplatos y baja despacio.","errores":"Tirar del cuello; subir con impulso."},{"id":"crunch-invertido","nombre":"Crunch invertido","musculo":"Abdomen","equipo":"corporal","tipo":"i","indirectos":[],"patron":"flexion-tronco","dificultad":1,"orden":6,"carga":"corporal","instrucciones":"Tumbado, lleva las rodillas al pecho despegando la pelvis del suelo y baja con control.","errores":"Balancear las piernas; arquear la espalda."},{"id":"crunch-banda","nombre":"Crunch con banda","musculo":"Abdomen","equipo":"banda","tipo":"i","indirectos":[],"patron":"flexion-tronco","dificultad":1,"orden":7,"carga":"corporal","instrucciones":"De rodillas, banda anclada arriba. Enrolla el tronco y vuelve despacio.","errores":"Tirar con los brazos; anclaje inseguro."},{"id":"bicho-muerto","nombre":"Dead bug","musculo":"Abdomen","equipo":"corporal","tipo":"i","indirectos":[],"alias":["Bicho muerto"],"patron":"antiextension","dificultad":1,"orden":1,"carga":"corporal","instrucciones":"Boca arriba, zona lumbar apoyada. Extiende brazo y pierna contrarios sin que se despegue y alterna.","errores":"Arquear la espalda; ir deprisa."},{"id":"plancha-toques","nombre":"Plancha con toques de hombro","musculo":"Abdomen","equipo":"corporal","tipo":"i","indirectos":["hombro"],"patron":"antiextension","dificultad":1,"orden":2,"carga":"corporal","instrucciones":"En plancha alta, toca un hombro con la mano contraria sin mover la cadera y alterna.","errores":"Balancear la cadera; ir deprisa."},{"id":"press-pallof","nombre":"Press Pallof en polea","musculo":"Abdomen","equipo":"polea","tipo":"i","indirectos":[],"alias":["Pallof press"],"patron":"antirotacion","dificultad":1,"orden":1,"unilateral":true,"instrucciones":"De lado a la polea, manos en el pecho. Extiende los brazos sin girar el tronco y vuelve.","errores":"Girar hacia la polea; aguantar la respiración."},{"id":"press-pallof-banda","nombre":"Press Pallof con banda","musculo":"Abdomen","equipo":"banda","tipo":"i","indirectos":[],"patron":"antirotacion","dificultad":1,"orden":2,"carga":"corporal","unilateral":true,"instrucciones":"Banda anclada a un lado. Extiende los brazos sin girar el tronco y vuelve.","errores":"Anclaje inseguro; girar el tronco."},{"id":"elevacion-piernas-suelo","nombre":"Elevación de piernas en el suelo","musculo":"Abdomen","equipo":"corporal","tipo":"i","indirectos":[],"patron":"flexion-tronco","dificultad":2,"orden":7,"carga":"corporal","exige":["lumbar"],"instrucciones":"Tumbado, zona lumbar apoyada. Baja las piernas solo hasta donde no se despegue y sube.","errores":"Arquear la espalda; bajar de más."},{"id":"aductores-maquina","nombre":"Aducción de cadera en máquina","musculo":"Aductores","equipo":"maquina","tipo":"i","indirectos":[],"patron":"aduccion-cadera","dificultad":1,"orden":1,"instrucciones":"Sentado con la espalda apoyada, junta las piernas sin dar tirones y vuelve despacio hasta donde la abertura siga siendo cómoda.","errores":"Abrir más de lo que controlas; dejar que las placas golpeen; despegar la cadera."},{"id":"aductores-polea","nombre":"Aducción de cadera en polea","musculo":"Aductores","equipo":"polea","tipo":"i","indirectos":[],"patron":"aduccion-cadera","dificultad":2,"orden":2,"unilateral":true,"instrucciones":"De lado a la polea, con el tobillo más cercano sujeto. Cruza la pierna por delante de la otra sin girar la cadera y vuelve con control.","errores":"Inclinar el tronco para ayudar; girar la cadera; ir demasiado pesado."},{"id":"aductores-banda","nombre":"Aducción de cadera con banda","musculo":"Aductores","equipo":"banda","tipo":"i","indirectos":[],"patron":"aduccion-cadera","dificultad":1,"orden":3,"unilateral":true,"carga":"corporal","instrucciones":"Fija la banda a un punto bajo y al tobillo. Lleva la pierna hacia dentro, para un momento y vuelve despacio.","errores":"Dejar que la banda tire de la pierna; perder el equilibrio por ir deprisa."},{"id":"aductores-suelo","nombre":"Aducción de cadera tumbado de lado","musculo":"Aductores","equipo":"corporal","tipo":"i","indirectos":[],"patron":"aduccion-cadera","dificultad":1,"orden":4,"unilateral":true,"carga":"corporal","instrucciones":"Tumbado de lado, cruza la pierna de arriba por delante y sube la de abajo con la rodilla recta. Baja sin apoyar del todo.","errores":"Girar la cadera hacia atrás; usar impulso."},{"id":"plancha-copenhague","nombre":"Plancha Copenhague","musculo":"Aductores","equipo":"corporal","tipo":"i","indirectos":["abs"],"patron":"aduccion-cadera","dificultad":3,"orden":5,"unilateral":true,"carga":"corporal","requiere":["banco"],"instrucciones":"De lado, con la rodilla o el tobillo de arriba sobre un banco. Sube la cadera hasta alinear el cuerpo y baja con control. Con la rodilla apoyada es más fácil.","errores":"Empezar con la pierna recta sin haberlo probado con la rodilla; dejar caer la cadera."},{"id":"curl-muneca-barra","nombre":"Curl de muñeca con barra","musculo":"Antebrazo","equipo":"barra","tipo":"i","indirectos":[],"patron":"flexion-muneca","dificultad":1,"orden":1,"instrucciones":"Antebrazos apoyados en los muslos o en un banco, palmas hacia arriba. Baja la barra hacia los dedos y cierra subiendo solo la muñeca.","errores":"Levantar los antebrazos; usar tanto peso que el recorrido se quede a medias."},{"id":"curl-muneca-mancuerna","nombre":"Curl de muñeca con mancuernas","musculo":"Antebrazo","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"flexion-muneca","dificultad":1,"orden":2,"instrucciones":"Antebrazos apoyados y palmas hacia arriba. Deja que la muñeca baje despacio y súbela sin mover el codo.","errores":"Mover el codo; ir deprisa en la bajada."},{"id":"curl-muneca-polea","nombre":"Curl de muñeca en polea","musculo":"Antebrazo","equipo":"polea","tipo":"i","indirectos":[],"patron":"flexion-muneca","dificultad":1,"orden":3,"instrucciones":"Con la polea baja y los antebrazos apoyados, flexiona las muñecas y vuelve despacio. La tensión es constante.","errores":"Tirar con los brazos; recortar el recorrido."},{"id":"curl-muneca-banda","nombre":"Curl de muñeca con banda","musculo":"Antebrazo","equipo":"banda","tipo":"i","indirectos":[],"patron":"flexion-muneca","dificultad":1,"orden":4,"carga":"corporal","instrucciones":"Pisa la banda, apoya los antebrazos en los muslos con las palmas hacia arriba y flexiona las muñecas con control.","errores":"Tirar con los brazos; soltar la banda de golpe."},{"id":"extension-muneca-mancuerna","nombre":"Extensión de muñeca con mancuernas","musculo":"Antebrazo","equipo":"mancuernas","tipo":"i","indirectos":[],"patron":"extension-muneca","dificultad":1,"orden":1,"instrucciones":"Antebrazos apoyados y palmas hacia abajo. Sube el dorso de la mano y baja despacio. Se usa bastante menos peso que en el curl de muñeca.","errores":"Usar el mismo peso que en la flexión; levantar los antebrazos."},{"id":"extension-muneca-barra","nombre":"Extensión de muñeca con barra","musculo":"Antebrazo","equipo":"barra","tipo":"i","indirectos":[],"patron":"extension-muneca","dificultad":1,"orden":2,"instrucciones":"Antebrazos apoyados y palmas hacia abajo. Sube la barra moviendo solo la muñeca y baja con control.","errores":"Cargar de más; apretar los hombros."},{"id":"extension-muneca-polea","nombre":"Extensión de muñeca en polea","musculo":"Antebrazo","equipo":"polea","tipo":"i","indirectos":[],"patron":"extension-muneca","dificultad":1,"orden":3,"instrucciones":"Polea baja, palmas hacia abajo y antebrazos apoyados. Extiende las muñecas y vuelve despacio.","errores":"Ayudarse con los codos; ir deprisa."},{"id":"extension-muneca-banda","nombre":"Extensión de muñeca con banda","musculo":"Antebrazo","equipo":"banda","tipo":"i","indirectos":[],"patron":"extension-muneca","dificultad":1,"orden":4,"carga":"corporal","instrucciones":"Pisa la banda, apoya los antebrazos con las palmas hacia abajo y sube el dorso de la mano con control.","errores":"Doblar los codos; dejar que la banda tire."},{"id":"paseo-granjero","nombre":"Paseo del granjero","musculo":"Antebrazo · trapecio","equipo":"mancuernas","tipo":"a","indirectos":["abs"],"patron":"agarre","dificultad":1,"orden":1,"generador":false,"sustituye":false,"instrucciones":"Camina erguido con una mancuerna en cada mano y pasos cortos. Anota como repeticiones los pasos que das.","errores":"Inclinar el tronco; dar pasos largos; soltar el peso en vez de dejarlo en el suelo."},{"id":"suspension-barra","nombre":"Suspensión en barra","musculo":"Antebrazo","equipo":"corporal","tipo":"i","indirectos":["dorsal"],"patron":"agarre","dificultad":1,"orden":2,"generador":false,"sustituye":false,"carga":"corporal","requiere":["dominadas"],"instrucciones":"Cuélgate de la barra con los hombros activos y los brazos rectos. Anota como repeticiones los segundos que aguantas.","errores":"Encoger los hombros hacia las orejas; dejarse caer al terminar."}]);
// Generador de rutinas de FORJA (motor 2.0): reglas en tools/reglas.json y ejercicios en tools/ejercicios.json.
// Sin DOM, sin red, sin azar y sin reloj: el mismo perfil da siempre la misma rutina.
// forja-app/src/motor_rutinas.php es el equivalente en el servidor; tests/fase6b compara ambos resultado a resultado.
function crearGenerador(CATALOGO, R, PROGRAMAS) {
  'use strict';
  const V = R.volumen, C = R.carga, T = R.tiempo, NIVELES = Object.keys(R.niveles);
  const porId = {}; CATALOGO.forEach((x, i) => { porId[x.id] = Object.assign({ pos: i }, x); });
  const LISTA = CATALOGO.map(x => porId[x.id]);
  const grupos = et => { const m = String(et || '').toLowerCase(), g = []; R.claves_musculo.forEach(([k, v]) => { if (m.includes(k) && !g.includes(v)) g.push(v); }); return g; };
  LISTA.forEach(x => { x.g = grupos(x.musculo); x.indirectos = x.indirectos || []; });
  const pct = (n, p) => Math.floor((n * p + 50) / 100);
  const unicos = l => l.filter((x, i) => l.indexOf(x) === i);
  const cuenta = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  // ---------- equipo ----------
  // Una lista con «detalle» distingue banco, barra de dominadas y paralelas; las listas anteriores los daban por hechos.
  const EQUIPO = ['barra', 'mancuernas', 'maquina', 'polea', 'smith', 'banda', 'banco', 'dominadas', 'paralelas'];
  const CUBRE = { banco: ['banco', 'barra', 'smith', 'maquina'], 'banco-romano': ['maquina'], dominadas: ['dominadas'], paralelas: ['paralelas'] };
  function disponible(x, equipo) {
    if (!equipo) return true;
    if (x.equipo !== 'corporal' && !equipo.includes(x.equipo)) return false;
    if (!equipo.includes('detalle')) return true;
    return (x.requiere || []).every(q => CUBRE[q].some(k => equipo.includes(k)));
  }

  // ---------- perfil ----------
  const uno = (v, ops, d) => ops.includes(v) ? v : d;
  /** Convierte lo que llegue (formulario, perfil guardado, coach) en un perfil válido. */
  function perfil(o) {
    const p = o || {}, lista = v => Array.isArray(v) ? unicos(v.filter(x => typeof x === 'string')) : [];
    const dias = Math.max(2, Math.min(6, parseInt(p.dias, 10) || 4));
    const custom = Array.isArray(p.dias_custom) ? p.dias_custom.slice(0, 6).map(d => lista(d).filter(m => R.musculos[m])).filter(d => d.length) : [];
    return {
      nivel: uno(p.nivel, NIVELES, 'principiante'), objetivo: uno(p.objetivo, Object.keys(R.objetivos), 'masa'),
      dias: p.reparto === 'custom' && custom.length ? custom.length : dias, minutos: T.minutos.includes(parseInt(p.minutos, 10)) ? parseInt(p.minutos, 10) : T.defecto,
      equipo: Array.isArray(p.equipo) ? lista(p.equipo).filter(k => k === 'detalle' || EQUIPO.includes(k)) : null,
      prioridades: lista(p.prioridades).filter(m => R.musculos[m]).slice(0, 3), favoritos: lista(p.favoritos).filter(i => porId[i]).slice(0, 12), excluidos: lista(p.excluidos).filter(i => porId[i]).slice(0, 40),
      estilo: uno(p.estilo, ['mixto', 'maquinas', 'libres'], 'mixto'), tecnicas: lista(p.tecnicas).filter(t => R.tecnicas[t]), rendimiento: uno(p.rendimiento, ['progresa', 'lento', 'estancado'], 'progresa'),
      pausa: p.pausa === true, semanas: R.periodos[String(p.semanas)] ? parseInt(p.semanas, 10) : 6, reparto: uno(p.reparto, Object.keys(R.repartos), 'auto'), dias_custom: custom,
      les: uno(p.les, ['rodilla', 'hombro', 'lumbar'], 'ninguna'), recup: uno(p.recup, ['buena', 'media', 'baja'], 'sin')
    };
  }

  // ---------- reparto ----------
  const soloCasa = eq => !!eq && !eq.some(k => ['barra', 'maquina', 'polea', 'smith'].includes(k));
  const baseDe = (k, dias) => { const r = R.repartos[k]; return r.dias ? (r.dias[dias] ? k : null) : r.base ? r.base[dias] || null : null; };
  /** Qué reparto conviene y por qué. «privado» son motivos que salen de datos sensibles: van aparte. */
  function elegirReparto(p) {
    const m = [], privado = [];
    if (p.pausa) { m.push('Vienes de una pausa: conviene volver con menos series y más margen.'); return { clave: 'regreso', motivo: m, privado }; }
    if (soloCasa(p.equipo)) { m.push('Con el equipo que marcaste no hay barra, máquinas ni poleas: la rutina se arma con lo que tienes en casa.'); return { clave: 'casa', motivo: m, privado }; }
    if (p.objetivo === 'powerbuilding' && p.dias >= 3) { m.push('Tu objetivo combina fuerza y músculo: cada día abre con un básico pesado.'); return { clave: 'power', motivo: m, privado }; }
    if (p.recup === 'baja' && p.dias <= 4) { privado.push('Dijiste que te cuesta recuperarte: se elige un reparto con menos series.'); return { clave: 'bajo', motivo: m, privado }; }
    if (p.minutos <= 30 && p.dias <= 4) { m.push('Con 30 minutos por sesión rinde más hacer pocas series bien hechas.'); return { clave: 'bajo', motivo: m, privado }; }
    if (p.nivel === 'avanzado' && p.prioridades.length === 1 && p.dias >= 4) { m.push('Con experiencia y una sola prioridad (' + R.musculos[p.prioridades[0]].toLowerCase() + ') se puede dar un día más a ese músculo y mantener el resto.'); return { clave: 'especial', motivo: m, privado }; }
    if (p.dias <= 3) { m.push('Con ' + p.dias + ' días, el cuerpo completo permite repetir cada músculo en la semana.'); return { clave: 'full', motivo: m, privado }; }
    if (p.dias === 4) { m.push('Con 4 días, torso y pierna entrena cada músculo dos veces con descanso entre medias.'); return { clave: 'ul', motivo: m, privado }; }
    if (p.dias === 5) { m.push('Con 5 días, combinar torso/pierna con empuje/tirón/pierna deja cada músculo en dos sesiones.'); return { clave: 'ul_ppl', motivo: m, privado }; }
    if (p.prioridades.some(x => ['biceps', 'triceps', 'hombro'].includes(x))) { m.push('Con 6 días y prioridad en hombros o brazos, este reparto les da su propio día.'); return { clave: 'arnold', motivo: m, privado }; }
    m.push('Con 6 días, empuje/tirón/pierna repetido dos veces reparte bien el trabajo.'); return { clave: 'ppl', motivo: m, privado };
  }

  // ---------- volumen ----------
  function objetivos(p, clave) {
    const base = V.base[p.nivel], techo = V.techo[p.nivel], rep = R.repartos[clave], out = {};
    const suma = R.ajuste_objetivo[p.objetivo] || {}, mant = R.mantener_objetivo[p.objetivo] || [];
    Object.keys(R.musculos).forEach(m => {
      let v = base[m]; const prio = p.prioridades.includes(m);
      if (v === 0 && !prio && !(clave === 'custom' && p.dias_custom.some(d => d.includes(m)))) { out[m] = 0; return; }
      if (v === 0) v = 4;   // trapecio, aductores y antebrazos: solo si se piden
      v = pct(v, R.objetivos[p.objetivo].vol) + (suma[m] || 0);
      if (mant.includes(m) && !prio) v = pct(v, 60);
      if (rep.vol) v = pct(v, rep.vol);
      if (rep.resto && p.prioridades.length && !prio) v = pct(v, rep.resto);
      if (p.recup !== 'sin') v = pct(v, V.recuperacion[p.recup]);
      if (prio) v += V.extra_prioridad[p.nivel];
      out[m] = Math.max(2, Math.min(techo[m], v));
    });
    // Priorizar el pecho no puede dejar la espalda atrás: su objetivo es al menos el 80 % del de pecho
    out.dorsal = Math.min(techo.dorsal, Math.max(out.dorsal, pct(out.pecho, 80)));
    return out;
  }

  // ---------- elección de ejercicios ----------
  const DIF = { principiante: 2, intermedio: 3, avanzado: 3 };
  const apto = (x, p) => x.generador !== false && x.carga !== 'combinada' && disponible(x, p.equipo) && x.dificultad <= DIF[p.nivel] && !p.excluidos.includes(x.id) && !(p.les !== 'ninguna' && (x.exige || []).includes(p.les));
  function nota(x, p, cx) {
    // Un ejercicio que también trabaja otro músculo de forma directa no puede pasar el máximo de ese músculo
    if (x.g.some(g => (cx.hechas[g] || 0) + 2 > V.techo[p.nivel][g])) return -1000;
    let n = 100 - x.orden * 5;
    if (p.favoritos.includes(x.id)) n += 60;
    if (cx.semana.includes(x.id)) n -= 25;
    if (p.nivel === 'principiante' && x.dificultad === 1) n += 12;
    if (p.nivel === 'intermedio' && x.dificultad === 3) n -= 15;
    const libre = x.equipo === 'barra' || x.equipo === 'mancuernas', guiado = x.equipo === 'maquina' || x.equipo === 'polea' || x.equipo === 'smith';
    if (p.estilo === 'maquinas' && guiado) n += 25;
    if (p.estilo === 'libres' && libre) n += 25;
    if (x.unilateral && p.minutos <= 45) n -= 12;
    if (cx.principal && x.riesgo) n += 30;
    x.g.slice(1).forEach(g => { if ((cx.hechas[g] || 0) + cx.n > V.techo[p.nivel][g]) n -= 40; });
    return n;
  }
  function elegir(m, patron, p, cx) {
    let mejor = null, mn = -100;
    LISTA.forEach(x => {
      if (x.patron !== patron || x.g[0] !== m || cx.sesion.includes(x.id) || cx.sesion.filter(i => porId[i].patron === patron).length > 1 || !apto(x, p)) return;
      const n = nota(x, p, cx);
      if (mejor === null ? n > mn : n > mn || (n === mn && x.orden < mejor.orden)) { mejor = x; mn = n; }
    });
    return mejor;
  }
  const familia = (a, b) => R.familias.some(f => f.includes(a) && f.includes(b));
  /** Otros ejercicios que cumplen la misma función y se pueden hacer con el equipo indicado, del más al menos parecido. */
  function alternativas(id, p, evitar, n) {
    const x = porId[id]; if (!x) return [];
    const q = perfil(p), fuera = [id].concat(evitar || []); let out = [];
    // Si no queda ninguno del mismo movimiento o familia, vale otro que trabaje el mismo músculo antes que dejar el hueco
    for (const amplio of [false, true]) if (!out.length) LISTA.forEach(y => {
      if (fuera.includes(y.id) || y.g[0] !== x.g[0] || !apto(y, q)) return;
      const mismo = y.patron === x.patron; if (!mismo && !familia(x.patron, y.patron) && !(amplio && y.musculo === x.musculo)) return;
      out.push([(mismo ? 50 : 0) + (y.musculo === x.musculo ? 10 : 0) + (y.tipo === x.tipo ? 10 : 0) + (q.favoritos.includes(y.id) ? 20 : 0) - y.orden * 2, y.pos, y.id]);
    });
    out.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return out.slice(0, n || 3).map(y => y[2]);
  }

  // ---------- prescripción ----------
  const txtDesc = s => s < 120 ? s + ' s' : (s % 60 === 0 ? String(s / 60) : Math.floor(s / 60) + ',5') + ' min';
  const pesado = x => x.tipo === 'c' && ['barra', 'smith', 'maquina', 'polea'].includes(x.equipo);   // con mancuernas o peso corporal no se bajan las repeticiones
  function pauta(x, p, principal, suave) {
    const n = p.nivel, c = C[x.tipo], bajar = p.objetivo === 'bajar';
    const o = { reps: c.reps[n === 'principiante' ? 1 : 0], rir: c.rir[n], seg: c.desc[n], tempo: c.tempo };
    if (bajar) { o.seg = Math.min(o.seg, C.bajar.desc[x.tipo]); if (x.tipo === 'i') o.reps = C.bajar.reps_i; }
    if (x.riesgo) o.rir = C.rir_riesgo[n];
    if (principal && pesado(x)) { o.reps = C.principal[principal][n][0]; o.seg = C.principal.desc; if (n !== 'principiante' && !x.riesgo) o.rir = '1–2'; }
    if (p.minutos <= 45 && !principal) o.seg = Math.min(o.seg, C.bajar.desc[x.tipo]);
    if (suave) o.rir = '3';
    return o;
  }

  // ---------- duración ----------
  /** Segundos de una serie según sus repeticiones; si no se saben, un valor medio. */
  const segSerie = (reps, uni) => { const m = String(reps || '').match(/^(\d+)(?:[–-](\d+))?$/), t = m ? Math.max(T.trabajo_min, Math.min(T.trabajo_max, Math.floor((+m[1] + +(m[2] || m[1])) * T.por_rep / 2))) : T.trabajo; return uni ? t * 2 : t; };
  // El descanso va entre series: después de la última se cambia de ejercicio
  const segEj = (e, i) => { const x = porId[e.id], des = e.tech === 'ss' ? pct(e.seg, 50) : e.seg; return e.series * segSerie(e.reps, x && x.unilateral) + Math.max(0, e.series - 1) * des + (e.extra || 0) * 45 + T.cambio + (i && x && x.tipo === 'c' ? T.aproximacion_extra : 0); };
  /** Minutos estimados: calentamiento, series, descansos y cambios. Es una estimación, no un cronómetro. */
  const minutosDe = ej => ej.length ? Math.floor((T.calentamiento + T.aproximacion + ej.reduce((a, e, i) => a + segEj(e, i), 0) + 30) / 60) : 0;

  // ---------- recuento ----------
  function contar(dias) {
    const d = {}, i = {}, f = {};
    dias.forEach((dia, k) => dia.ejercicios.forEach(e => {
      const x = porId[e.id]; if (!x) return; const n = e.series + (e.extra || 0);
      x.g.forEach(g => { d[g] = (d[g] || 0) + n; (f[g] = f[g] || []).includes(k) || f[g].push(k); });
      x.indirectos.forEach(g => { if (!x.g.includes(g)) i[g] = (i[g] || 0) + n; });
    }));
    return { d, i, f };
  }
  function presupuesto(dias, meta, nivel) {
    const c = contar(dias);
    return Object.keys(R.musculos).filter(m => (meta[m] || 0) > 0 || c.d[m] || c.i[m]).map(m => ({ m, objetivo: meta[m] || 0, directas: c.d[m] || 0, indirectas: c.i[m] || 0, dias: (c.f[m] || []).length, techo: V.techo[nivel][m] }));
  }

  // ---------- generación ----------
  function diasDe(p, clave) {
    if (clave === 'custom') return p.dias_custom.map((ms, i) => ['Día ' + (i + 1), ms]);
    const b = baseDe(clave, p.dias), tabla = R.repartos[b].dias[p.dias].map(([t, ms]) => [t, ms.slice()]), tope = R.repartos[clave].prioridad;
    if (tope) p.prioridades.forEach(m => {   // especialización: la prioridad entra en un día más
      let veces = tabla.filter(d => d[1].includes(m)).length;
      for (let i = tabla.length - 1; i >= 0 && veces < tope; i--) if (!tabla[i][1].includes(m)) { tabla[i][1].push(m); veces++; }
    });
    // la prioridad que el reparto no incluye (trapecio, aductores, antebrazos) acompaña a su músculo afín, en dos días si se puede
    p.prioridades.forEach(m => { if (!tabla.some(d => d[1].includes(m))) { const con = tabla.filter(d => d[1].includes(R.acompana[m])); (con.length ? con.slice(0, 2) : [tabla[0]]).forEach(d => d[1].push(m)); } });
    return tabla;
  }
  const frase = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];

  function generar(o) {
    const p = perfil(o), avisos = [], notas = [];
    let sug = elegirReparto(p), clave = p.reparto === 'auto' ? sug.clave : p.reparto, manual = p.reparto !== 'auto';
    if (clave === 'custom' && !p.dias_custom.length) { avisos.push('La rutina personalizada necesita al menos un día con músculos: se usó el reparto sugerido.'); clave = sug.clave; manual = false; }
    if (clave !== 'custom' && !baseDe(clave, p.dias)) {
      const r = R.repartos[clave], admite = Object.keys(r.dias || r.base).map(Number), antes = p.dias;
      const abajo = admite.filter(n => n < p.dias);
      if (abajo.length) { p.dias = Math.max(...abajo); avisos.push(r.l + ' se organiza en ' + frase(admite.map(String)) + ' días: la rutina tiene ' + p.dias + ' en lugar de ' + antes + '.'); }
      else { avisos.push(r.l + ' necesita al menos ' + Math.min(...admite) + ' días y tienes ' + antes + ': se usó el reparto sugerido.'); clave = sug.clave; manual = false; }
    }
    const rep = R.repartos[clave];
    if (rep.equipo) p.equipo = ['detalle'].concat(p.equipo ? p.equipo.filter(k => rep.equipo.includes(k)) : rep.equipo);
    const suave = !!rep.suave, principal = rep.principal || (p.objetivo === 'fuerza' || p.objetivo === 'powerbuilding' ? p.objetivo : null);
    const meta = objetivos(p, clave), tabla = diasDe(p, clave), hechas = {}, semana = [], vez = {}, recortes = {}, sinEjercicio = [];
    const faltanDias = m => tabla.filter((d, i) => i >= actual && d[1].includes(m)).length;
    let actual = 0;
    if (clave === 'custom') Object.keys(meta).forEach(m => { if (!tabla.some(d => d[1].includes(m))) meta[m] = 0; });

    // Si el total no cabe en los minutos de la semana, se reduce todo en proporción en vez de dejar músculos a cero
    const plan = Object.assign({}, meta), total = Object.keys(meta).reduce((a, m) => a + (m === 'gluteo' && !p.prioridades.includes(m) ? 0 : meta[m]), 0);   // el glúteo ya trabaja en sentadillas y bisagras
    const caben = tabla.length * Math.min(V.sesion_series[p.nivel], Math.floor((p.minutos * 60 - T.calentamiento - T.aproximacion) / T.por_serie[p.nivel]));
    if (total > caben) {
      // La prioridad se respeta, pero sin comerse más del 40 % del tiempo disponible
      const pide = p.prioridades.reduce((a, m) => a + meta[m], 0), fijo = Math.min(pide, Math.floor(caben * 40 / 100)), f = Math.max(30, Math.floor(100 * Math.max(0, caben - fijo) / Math.max(1, total - pide)));
      if (pide) p.prioridades.forEach(m => { plan[m] = Math.max(2, Math.floor(meta[m] * fijo / pide)); });
      Object.keys(plan).forEach(m => { if (plan[m] && !p.prioridades.includes(m)) plan[m] = Math.max(2, pct(plan[m], f)); });
    }
    const dias = tabla.map(([nombre, ms], di) => {
      actual = di;
      const orden = ms.filter(m => p.prioridades.includes(m)).concat(ms.filter(m => !p.prioridades.includes(m)));
      const ej = [], sesion = [];
      orden.forEach(m => {
        const falta = plan[m] - (hechas[m] || 0); if (falta <= 0) return;
        const quedan = Math.max(1, faltanDias(m));
        // Sesión llena y el músculo aparece otro día: se deja para entonces
        if (quedan > 1 && ej.length >= 3 && !p.prioridades.includes(m) && (minutosDe(ej) + 6 > p.minutos || ej.length >= V.sesion_ejercicios[p.nivel])) return;
        const k = vez[m] = vez[m] === undefined ? 0 : vez[m] + 1;
        let cupo = Math.min(V.sesion_musculo[p.nivel], Math.ceil(falta / quedan));
        if (falta < 2) return;
        if (falta <= 3) cupo = falta; else if (cupo < 2) cupo = 2;
        const max = V.series_ejercicio[p.nivel], partes = cupo === max + 1 && plan[m] <= 6 ? 1 : Math.ceil(cupo / max), sec = R.secuencias[m][k % R.secuencias[m].length];
        const esPrincipal = !!principal && !ej.length && !!R.principales[m];
        let puestas = 0, patrones = esPrincipal ? unicos([R.principales[m]].concat(sec)) : sec.slice(), hueco = 0;
        for (let i = 0; i < partes; i++) {
          let n = Math.floor(cupo / partes) + (i < cupo % partes ? 1 : 0), x = null, cabeza = false;
          if (n < 2) n = 2;
          while (hueco < patrones.length && !x) { cabeza = esPrincipal && !ej.length; x = elegir(m, patrones[hueco++], p, { sesion, semana, hechas, n, principal: cabeza }); }
          // Sin más patrones con este equipo: otro ejercicio del mismo músculo antes que dejar el hueco
          if (!x) for (let q = 0; q < patrones.length && !x; q++) x = elegir(m, patrones[q], p, { sesion, semana, hechas, n, principal: false });
          if (!x) { if (!puestas && !sinEjercicio.includes(m)) sinEjercicio.push(m); break; }
          if (cabeza && pesado(x)) n = Math.max(n, C.principal[principal][p.nivel][1]);
          x.g.forEach(g => { n = Math.min(n, V.techo[p.nivel][g] - (hechas[g] || 0)); });
          if (n < 2) break;
          const r = pauta(x, p, cabeza ? principal : null, suave);
          ej.push({ id: x.id, m, tipo: x.tipo, series: n, extra: 0, reps: r.reps, rir: r.rir, seg: r.seg, tempo: r.tempo, tech: '', cabeza: cabeza ? 1 : 0 });
          x.g.forEach(g => { hechas[g] = (hechas[g] || 0) + n; });
          sesion.push(x.id); semana.push(x.id); puestas += n;
          if (puestas >= cupo) break;
        }
      });
      ajustarTope(ej, p, hechas, recortes);
      return { nombre, ms, sesion, ejercicios: ej };
    });
    completar(dias, p, meta, hechas, semana, principal, suave);
    if (equilibrar(dias, p, hechas)) avisos.push('Se pasaron series de empuje a tracción para que la espalda no se quede atrás.');
    if (pierna(dias, p, hechas)) avisos.push('Se repartieron las series de pierna para que el femoral no se quede atrás del cuádriceps.');
    nivelar(dias, p, clave).forEach(t => avisos.push(t));
    const fst = { puesto: false, m: null };
    dias.forEach(d => { tecnicas(d.ejercicios, p, hechas, avisos, fst); ajustarTope(d.ejercicios, p, hechas, recortes); });
    equilibrar(dias, p, hechas);
    if (fst.m && !fst.puesto) avisos.push('FST-7 no cabe en el volumen semanal de ' + R.musculos[fst.m].toLowerCase() + ': no se añadió.');
    for (let i = dias.length - 1; i >= 0; i--) if (!dias[i].ejercicios.length) { avisos.push('«' + dias[i].nombre + '» quedó sin ejercicios y se quitó de la rutina.'); dias.splice(i, 1); }

    if (sinEjercicio.length) avisos.push('Con tu equipo y tus exclusiones no hay ejercicio para ' + frase(unicos(sinEjercicio).map(m => R.musculos[m].toLowerCase())) + ': ese trabajo no está en la rutina.');
    if (balance(dias, p).mal) avisos.push('Con este tiempo y estas prioridades la tracción queda corta frente al empuje: añade un remo si un día te sobra tiempo.');
    const pres = presupuesto(dias, meta, p.nivel);
    const porTiempo = Object.keys(recortes.tiempo || {}), porTope = Object.keys(recortes.tope || {});
    const corto = l => frase(l.map(m => R.musculos[m].toLowerCase()));
    const quedan = pres.filter(x => x.directas < x.objetivo);
    if (total > caben) avisos.push('En ' + tabla.length + ' sesiones de ' + p.minutos + ' minutos caben unas ' + caben + ' series de las ' + total + ' de tu objetivo: se redujo todo en proporción' + (p.prioridades.length ? ', menos tu prioridad' : '') + '. Con más tiempo o un día más se recuperan.');
    const recortado = quedan.map(x => x.m).filter(m => porTiempo.includes(m) || porTope.includes(m));
    if (recortado.length) avisos.push('Para que las sesiones no se alarguen se recortaron series de ' + corto(recortado) + '.');
    if (quedan.length) avisos.push('Quedan por debajo de tu objetivo semanal: ' + frase(quedan.map(x => R.musculos[x.m].toLowerCase() + ' (' + x.directas + ' de ' + x.objetivo + ')')) + '.');
    dias.forEach(d => { d.minutos = minutosDe(d.ejercicios); if (d.minutos > p.minutos) avisos.push('«' + d.nombre + '» se estima en ' + d.minutos + ' minutos: con menos se quedaría en muy pocas series para que valga la pena.'); });

    if (p.les !== 'ninguna') notas.push('Por tu molestia en ' + { rodilla: 'la rodilla', hombro: 'el hombro', lumbar: 'la zona lumbar' }[p.les] + ' no se incluyen los ejercicios que suelen exigir más esa zona. No es una rutina de rehabilitación.');
    if (p.recup === 'baja') notas.push('Bajé el volumen porque dijiste que te cuesta recuperarte.');
    sug.privado.forEach(t => { if (clave === sug.clave) notas.push(t); });
    const motivo = manual ? ['Elegiste este reparto.'].concat(clave !== sug.clave ? ['Por tu perfil, la sugerencia era ' + R.repartos[sug.clave].l + '.'] : []) : sug.motivo.slice();
    motivo.push(rep.t);
    const consejos = ['Las series por músculo son una referencia orientativa, no una medida exacta de lo que tu cuerpo necesita.',
      'Al llegar al tope del rango en todas las series, la app te propondrá subir el peso; tú decides.'];
    if (p.rendimiento === 'estancado') consejos.push('Si llevas tiempo sin mejorar, mantén estos ejercicios al menos 4 semanas y anota cada serie: así se ve qué cambiar.');
    if (p.objetivo === 'bajar') consejos.push('El cardio suave va mejor lejos de los días de pierna y no se cuenta en estas series.');
    return armar({ nombre: rep.l.replace(/ \(.*\)$/, '') + ' · ' + p.dias + ' días', resumen: R.objetivos[p.objetivo].l + '. ' + R.objetivos[p.objetivo].t, dias, p, clave, motivo, avisos, notas, consejos, pres, origen: 'generador' });
  }

  /** Con el tiempo que sobra, acerca al objetivo los músculos que se quedaron más lejos. Nunca pasa del objetivo. */
  function completar(dias, p, meta, hechas, semana, principal, suave) {
    const enDia = (d, m) => d.ejercicios.filter(e => e.m === m).reduce((a, e) => a + e.series, 0), series = d => d.ejercicios.reduce((a, e) => a + e.series, 0);
    const sirve = (x, n) => x.g.every(g => (hechas[g] || 0) + n <= V.techo[p.nivel][g]), sinSitio = [];
    for (;;) {
      const falta = Object.keys(meta).filter(m => !sinSitio.includes(m) && meta[m] - (hechas[m] || 0) > 0)
        .sort((a, b) => Math.floor((hechas[a] || 0) * 1000 / meta[a]) - Math.floor((hechas[b] || 0) * 1000 / meta[b]))[0];
      if (!falta) return;
      const m = falta, resta = meta[m] - (hechas[m] || 0), cand = dias.filter(d => d.ms.includes(m) && enDia(d, m) < V.sesion_musculo[p.nivel] && series(d) < V.sesion_series[p.nivel]).sort((a, b) => enDia(a, m) - enDia(b, m) || minutosDe(a.ejercicios) - minutosDe(b.ejercicios));
      let puesto = false;
      for (const d of cand) {
        const e = d.ejercicios.find(y => y.m === m && !y.cabeza && y.series < V.series_ejercicio[p.nivel] && sirve(porId[y.id], 1));
        if (e) { e.series++; if (minutosDe(d.ejercicios) <= p.minutos) { porId[e.id].g.forEach(g => { hechas[g] = (hechas[g] || 0) + 1; }); puesto = true; break; } e.series--; }
        const n = Math.min(3, resta, V.sesion_musculo[p.nivel] - enDia(d, m), V.sesion_series[p.nivel] - series(d));
        if (n < 2 || d.ejercicios.length >= V.sesion_ejercicios[p.nivel]) continue;
        const usados = d.ejercicios.map(y => porId[y.id].patron), sec = R.secuencias[m][0].filter(k => !usados.includes(k)); let x = null;
        for (const k of sec) if ((x = elegir(m, k, p, { sesion: d.sesion, semana, hechas, n, principal: false }))) break;
        if (!x || !sirve(x, n)) continue;
        const q = pauta(x, p, null, suave), nuevo = { id: x.id, m, tipo: x.tipo, series: n, extra: 0, reps: q.reps, rir: q.rir, seg: q.seg, tempo: q.tempo, tech: '', cabeza: 0 };
        d.ejercicios.push(nuevo); if (minutosDe(d.ejercicios) > p.minutos) { d.ejercicios.pop(); continue; }
        x.g.forEach(g => { hechas[g] = (hechas[g] || 0) + n; }); d.sesion.push(x.id); semana.push(x.id); puesto = true; break;
      }
      if (!puesto) sinSitio.push(m);
    }
  }

  // ---------- equilibrio empuje / tracción ----------
  const EMPUJE = ['empuje-inclinado', 'empuje-horizontal', 'empuje-declinado', 'empuje-vertical'], TIRON = ['traccion-vertical', 'traccion-horizontal', 'extension-hombro', 'elevacion-posterior'];
  /** Series de empuje y de tracción y si la tracción se queda corta (menos del 60 %; 40 % si pecho u hombro son la prioridad). */
  function balance(dias, p) {
    let emp = 0, tir = 0;
    dias.forEach(d => (d.ejercicios || []).forEach(e => { const x = porId[e.id]; if (!x) return; if (EMPUJE.includes(x.patron)) emp += e.series; if (TIRON.includes(x.patron)) tir += e.series; }));
    const posible = LISTA.some(x => x.g[0] === 'dorsal' && apto(x, p));   // sin nada de donde tirar no se puede compensar: ya va en los avisos
    return { emp, tir, mal: posible && emp >= 8 && tir * 100 < emp * (p.prioridades.some(m => m === 'pecho' || m === 'hombro') ? 40 : 60) };
  }
  function equilibrar(dias, p, hechas) {
    let hubo = false; const pon = (e, n) => porId[e.id].g.forEach(g => { hechas[g] = (hechas[g] || 0) + n; });
    while (balance(dias, p).mal) {
      let hecho = false;
      for (const d of dias) {
        const a = d.ejercicios.filter(e => EMPUJE.includes(porId[e.id].patron) && e.series > 2 && !e.tech).pop(), b = d.ejercicios.find(e => TIRON.includes(porId[e.id].patron) && e.series < 5 && porId[e.id].g.every(g => (hechas[g] || 0) < V.techo[p.nivel][g]));
        if (a && b) { a.series--; pon(a, -1); b.series++; pon(b, 1); hecho = true; break; }
      }
      if (!hecho) for (const d of dias) {
        const l = d.ejercicios.filter(e => EMPUJE.includes(porId[e.id].patron) && !e.tech), a = l[l.length - 1]; if (!a) continue;
        if (a.series > 2) { a.series--; pon(a, -1); hecho = true; break; }
        // Un empuje que sobra deja su sitio a un ejercicio de espalda
        const x = ['traccion-horizontal', 'traccion-vertical', 'elevacion-posterior'].reduce((r, k) => r || elegir(k === 'elevacion-posterior' ? 'hombro' : 'dorsal', k, p, { sesion: d.sesion, semana: [], hechas, n: a.series, principal: false }), null);
        if (!x || (l.length < 2 && !p.prioridades.length && dias.length > 2 && !d.ms.includes('dorsal'))) continue;
        const q = pauta(x, p, null, false), i = d.ejercicios.indexOf(a); pon(a, -a.series);
        d.ejercicios[i] = { id: x.id, m: x.g[0], tipo: x.tipo, series: a.series, extra: 0, reps: q.reps, rir: q.rir, seg: q.seg, tempo: q.tempo, tech: '', cabeza: 0 }; pon(d.ejercicios[i], a.series); d.sesion.push(x.id); hecho = true; break;
      }
      if (!hecho) return hubo; hubo = true;
    }
    return hubo;
  }

  // ---------- equilibrio de pierna y duración pareja ----------
  /** El femoral llega al menos al porcentaje de referencia del cuádriceps, salvo que el cuádriceps sea la prioridad. */
  function pierna(dias, p, hechas) {
    const E = R.equilibrio, corto = () => (hechas.cuadriceps || 0) >= 6 && (hechas.femoral || 0) * 100 < hechas.cuadriceps * E.femoral_cuadriceps;
    const pon = (e, n) => porId[e.id].g.forEach(g => { hechas[g] = (hechas[g] || 0) + n; }), nv = p.nivel; let hubo = false;
    if (p.prioridades.includes('cuadriceps')) return false;
    while (corto()) {
      let hecho = false;
      for (const cambio of [false, true]) for (const d of dias) {
        if (hecho) break;
        const e = d.ejercicios.find(x => x.m === 'femoral' && x.series < V.series_ejercicio[nv] && porId[x.id].g.every(g => (hechas[g] || 0) < V.techo[nv][g])); if (!e) continue;
        if (d.ejercicios.reduce((n, x) => n + (x.m === 'femoral' ? x.series : 0), 0) >= V.sesion_musculo[nv]) continue;
        const a = cambio ? d.ejercicios.filter(x => x.m === 'cuadriceps' && !x.cabeza && x.series > 2).pop() : null; if (cambio && !a) continue;
        if (a) { a.series--; pon(a, -1); } e.series++; pon(e, 1);
        if (minutosDe(d.ejercicios) > p.minutos || d.ejercicios.reduce((n, x) => n + x.series, 0) > V.sesion_series[nv]) { e.series--; pon(e, -1); if (a) { a.series++; pon(a, 1); } continue; }
        hecho = true;
      }
      if (!hecho) return hubo; hubo = true;
    }
    return hubo;
  }
  /** Pasa trabajo de la sesión más larga a las cortas sin cambiar el total semanal ni la frecuencia de cada músculo. */
  function nivelar(dias, p, clave) {
    const E = R.equilibrio, nv = p.nivel, movidos = [], min = d => minutosDe(d.ejercicios), sum = (d, m) => d.ejercicios.reduce((n, e) => n + (!m || e.m === m ? e.series : 0), 0);
    const frecuencia = m => dias.filter(d => sum(d, m) > 0).length;
    const cabe = d => d.ejercicios.length <= V.sesion_ejercicios[nv] && sum(d) <= V.sesion_series[nv] && min(d) <= p.minutos;
    for (let vuelta = 0; vuelta < 40; vuelta++) {
      const orden = dias.filter(d => d.ejercicios.length).sort((a, b) => min(a) - min(b)), L = orden[orden.length - 1]; let hecho = false;
      if (orden.length < 2) return [];
      for (const S of orden.slice(0, -1)) {
        const l0 = min(L), s0 = min(S), dif = l0 - s0; if (dif <= E.minutos) break;
        const mejora = () => Math.abs(min(L) - min(S)) < dif && min(S) < l0;
        for (let i = L.ejercicios.length - 1; i > 0 && !hecho; i--) {
          const e = L.ejercicios[i], x = porId[e.id], propio = S.ms.includes(e.m), suelto = clave !== 'custom' && dif > E.minutos_ajeno && E.moviles.includes(e.m);
          if (e.cabeza || L.ejercicios.length <= 3 || !(propio || suelto) || S.ejercicios.some(y => y.id === e.id) || S.ejercicios.filter(y => porId[y.id].patron === x.patron).length > 1 || sum(S, e.m) + e.series > V.sesion_musculo[nv]) continue;
          const antes = frecuencia(e.m); L.ejercicios.splice(i, 1); S.ejercicios.push(e);
          if (cabe(S) && mejora() && frecuencia(e.m) >= Math.min(2, antes)) { hecho = true; if (!propio) { S.ms = S.ms.concat([e.m]); movidos.push([e.m, S.nombre]); } }
          else { S.ejercicios.pop(); L.ejercicios.splice(i, 0, e); }
        }
        // Si no se puede mover un ejercicio entero, se pasa una serie a otro del mismo músculo y los mismos grupos
        for (let i = L.ejercicios.length - 1; i >= 0 && !hecho; i--) {
          const e = L.ejercicios[i]; if (e.cabeza || e.series < 3) continue;
          const y = S.ejercicios.find(z => z.m === e.m && !z.cabeza && z.series < V.series_ejercicio[nv] && porId[z.id].g.join() === porId[e.id].g.join()); if (!y || sum(S, e.m) >= V.sesion_musculo[nv]) continue;
          e.series--; y.series++; if (cabe(S) && mejora()) hecho = true; else { e.series++; y.series--; }
        }
        if (hecho) break;
      }
      if (!hecho) break;
    }
    return movidos.map(([m, d]) => 'Para que las sesiones duren parecido, parte del trabajo de ' + R.musculos[m].toLowerCase() + ' va en «' + d + '».');
  }

  /** Técnicas avanzadas: solo las que la persona activó, con tope por sesión y contando sus series en el presupuesto. */
  function tecnicas(ej, p, hechas, avisos, fst) {
    let tope = R.tecnicas_por_sesion[p.nivel]; const nv = NIVELES.indexOf(p.nivel);
    if (!p.tecnicas.length) return;
    if (!tope) { const t = 'Las técnicas avanzadas quedan fuera en nivel principiante: primero conviene progresar con series normales.'; if (!avisos.includes(t)) avisos.push(t); return; }
    if (p.les !== 'ninguna') return;
    p.tecnicas.slice().sort((a, b) => R.tecnicas[b].fatiga - R.tecnicas[a].fatiga || Object.keys(R.tecnicas).indexOf(a) - Object.keys(R.tecnicas).indexOf(b)).forEach(t => {
      if (t === 'fst7' && fst.puesto) return;   // una vez por semana
      const q = R.tecnicas[t]; if (NIVELES.indexOf(q.min) > nv || (q.fatiga > 1 && tope < 1)) return;
      const libres = ej.filter(e => !e.tech && q.tipos.includes(e.tipo));
      if (t === 'top') { const e = ej.find(x => x.cabeza && !x.tech) || (ej[0] && ej[0].tipo === 'c' && !ej[0].tech ? ej[0] : null); if (e && e.series >= 3) e.tech = 'top'; return; }
      if (t === 'ss') { const a = libres.find(e => e.m === 'biceps'), b = libres.find(e => e.m === 'triceps'); if (a && b && a.series === b.series) { a.tech = b.tech = 'ss'; ej.splice(ej.indexOf(b), 1); ej.splice(ej.indexOf(a) + 1, 0, b); } return; }
      const c = libres.filter(e => !porId[e.id].riesgo && porId[e.id].equipo !== 'corporal' && porId[e.id].equipo !== 'banda' && e.m !== 'abs');
      const e = c.filter(x => p.prioridades.includes(x.m)).pop() || (t === 'fst7' ? null : c[c.length - 1]);
      if (!e) return;
      const cabe = n => porId[e.id].g.every(g => (hechas[g] || 0) + n <= V.techo[p.nivel][g]);
      if (t === 'fst7') {
        const mas = 7 - e.series, enSesion = ej.filter(x => x.m === e.m).reduce((a, x) => a + x.series + x.extra, 0);
        if (!cabe(mas) || enSesion + mas > V.sesion_musculo[p.nivel] + 2) { fst.m = e.m; return; }
        porId[e.id].g.forEach(g => { hechas[g] += mas; }); e.series = 7; e.tech = 'fst7'; e.reps = '10–15'; e.rir = '1–2'; e.seg = 40; tope = 0; fst.puesto = true; return;
      }
      if (e.series >= 3) { e.series--; e.extra = 1; } else if (cabe(1)) { e.extra = 1; porId[e.id].g.forEach(g => { hechas[g]++; }); } else return;
      e.tech = t; tope--;
    });
  }

  /** Recorta hasta los límites de tiempo, series y ejercicios, empezando por lo menos importante, y lo deja anotado. */
  function ajustarTope(ej, p, hechas, recortes) {
    const quita = (e, n, por) => { porId[e.id].g.forEach(g => { hechas[g] -= n; }); recortes[por] = recortes[por] || {}; recortes[por][e.m] = (recortes[por][e.m] || 0) + n; };
    const pasa = () => ej.length > V.sesion_ejercicios[p.nivel] || ej.reduce((a, e) => a + e.series + e.extra, 0) > V.sesion_series[p.nivel] ? 'tope' : minutosDe(ej) > p.minutos ? 'tiempo' : '';
    const prio = e => p.prioridades.includes(e.m) || e.cabeza;
    for (let por = pasa(); por; por = pasa()) {
      let k = -1; const busca = f => { for (let i = ej.length - 1; i >= 0 && k < 0; i--) if (f(ej[i], i)) k = i; };
      const repetido = (e, i) => ej.some((x, j) => j !== i && x.m === e.m);
      if (por === 'tope' && ej.length > V.sesion_ejercicios[p.nivel]) busca((e, i) => !prio(e) && repetido(e, i));
      if (k < 0 && por === 'tope' && ej.length > V.sesion_ejercicios[p.nivel]) busca(e => !prio(e));
      if (k >= 0) { quita(ej[k], ej[k].series + ej[k].extra, por); if (ej[k].tech === 'ss') ej.forEach(x => { if (x.tech === 'ss') x.tech = ''; }); ej.splice(k, 1); continue; }
      busca(e => !prio(e) && e.tipo === 'i' && e.series > 2 && e.tech !== 'ss');
      if (k < 0) busca(e => !prio(e) && e.series > 2);
      if (k >= 0) { ej[k].series--; quita(ej[k], 1, por); if (ej[k].tech === 'ss') ej.forEach(x => { if (x.tech === 'ss') x.tech = ''; }); continue; }
      if (ej.length > 3) { busca((e, i) => !prio(e) && repetido(e, i)); if (k < 0) busca(e => !prio(e) && e.tipo === 'i'); if (k < 0) busca(e => !prio(e)); }
      if (k >= 0) { quita(ej[k], ej[k].series + ej[k].extra, por); if (ej[k].tech === 'ss') ej.forEach(x => { if (x.tech === 'ss') x.tech = ''; }); ej.splice(k, 1); continue; }
      busca(e => e.series > (e.cabeza ? 3 : 2) && e.tech !== 'fst7');
      if (k >= 0) { ej[k].series--; quita(ej[k], 1, por); continue; }
      if (ej.length > 3) { k = ej.length - 1; quita(ej[k], ej[k].series + ej[k].extra, por); ej.splice(k, 1); continue; }
      break;
    }
  }

  const TEC_TXT = x => x.instrucciones;
  /** Forma final de la rutina: la misma que ya guardaba y mostraba la app, con campos nuevos. */
  function armar(b) {
    const p = b.p, dias = b.dias.map(d => {
      const ids = d.ejercicios.map(e => e.id);
      const ms = unicos(d.ejercicios.map(e => e.m)), primero = porId[d.ejercicios[0].id];
      return {
        nombre: d.nombre, minutos: d.minutos, prioridad: ms.some(m => p.prioridades.includes(m)), musculos: ms,
        calentamiento: ['5 min de movimiento suave'].concat(ms.slice(0, 3).map(m => R.calentamiento[m]), primero.carga === 'corporal' ? [] : ['Series de aproximación en ' + primero.nombre.toLowerCase() + ': 50 %×8 y 70 %×4 del peso de hoy']),
        ejercicios: d.ejercicios.map(e => {
          const x = porId[e.id], alt = alternativas(e.id, p, ids, 1)[0];
          return { id: x.id, nombre: x.nombre, musculo: x.musculo, tipo: x.tipo, series: e.series, extra: e.extra, reps: e.reps, rir: e.rir, tempo: e.tempo, descanso: txtDesc(e.seg), seg: e.seg, tecnica: TEC_TXT(x), alternativa: alt ? porId[alt].nombre : '—', tech: e.tech, mejora: p.prioridades.includes(e.m) };
        }), finisher: ''
      };
    });
    const r = { v: 2, origen: b.origen, nombre: b.nombre, nivel: p.nivel, objetivo: p.objetivo, reparto: b.clave, resumen: b.resumen, motivo: b.motivo, dias, semanas: p.semanas, presupuesto: b.pres, avisos: b.avisos, notas: b.notas.concat(b.consejos) };
    if (p.les !== 'ninguna') r.salud = true;
    if (p.recup !== 'sin') r.recup = true;
    return r;
  }

  // ---------- programas de la biblioteca ----------
  /** «id series [reps] [rir] [segundos]» → ejercicio. Lo que no se indica sale de la pauta del nivel. */
  function linea(t, p) {
    const [id, series, reps, rir, seg] = t.split(' '), x = porId[id]; if (!x) throw new Error('Ejercicio desconocido en un programa: ' + id);
    const q = pauta(x, p, null, false), g = v => v.replace(/-/g, '–'); return { id, series: +series, reps: reps ? g(reps) : q.reps, rir: rir ? g(rir) : q.rir, seg: seg ? +seg : q.seg };
  }
  const PROG = (PROGRAMAS || { programas: [] }).programas, TXT = (PROGRAMAS || { textos: {} }).textos;
  /** Convierte un programa de la biblioteca en rutina, adaptándolo al equipo y a las exclusiones. Lo que cambia queda en avisos. */
  function programa(pr, o) {
    const p = perfil(Object.assign({}, o, { nivel: pr.nivel, objetivo: pr.objetivo, dias: pr.dias.length, prioridades: pr.prioridades || [], tecnicas: [], reparto: 'auto', minutos: 75, semanas: pr.semanas })), avisos = [], semana = [];
    const dias = pr.dias.map(([nombre, ls]) => {
      const filas = ls.map(l => linea(l, p)), usados = filas.map(e => e.id), ej = [];
      filas.forEach(e => {
        let x = porId[e.id];
        if (!apto(x, p)) {
          const alt = alternativas(x.id, p, usados.concat(ej.map(y => y.id)), 1)[0];
          if (!alt) { avisos.push('«' + x.nombre + '» no se puede hacer con tu equipo y no hay sustituto: se quitó de ' + nombre + '.'); return; }
          avisos.push('«' + x.nombre + '» se cambió por «' + porId[alt].nombre + '» en ' + nombre + '.'); x = porId[alt];
        }
        semana.push(x.id);
        ej.push({ id: x.id, m: x.g[0], tipo: x.tipo, series: e.series, extra: 0, reps: e.reps, rir: x.riesgo && parseInt(e.rir, 10) < 2 ? C.rir_riesgo[p.nivel] : e.rir, seg: e.seg, tempo: C[x.tipo].tempo, tech: '', cabeza: 0 });
      });
      return { nombre, ejercicios: ej, minutos: minutosDe(ej) };
    }).filter(d => d.ejercicios.length);
    const c = contar(dias), meta = {}; Object.keys(R.musculos).forEach(m => { meta[m] = c.d[m] || 0; });
    const sin = Object.keys(R.musculos).filter(m => V.base[p.nivel][m] && !c.d[m]).map(m => R.musculos[m].toLowerCase());
    if (sin.length) avisos.push('Este programa no lleva ejercicio propio para ' + frase(sin) + '.');
    const notas = p.les !== 'ninguna' ? ['Por tu molestia se cambiaron los ejercicios que suelen exigir más esa zona. No es una rutina de rehabilitación.'] : [];
    const r = armar({ nombre: pr.nombre, resumen: pr.resumen, dias, p, clave: pr.reparto, motivo: [pr.para], avisos: p.les === 'ninguna' ? avisos : [], notas, consejos: [TXT[pr.progresion]].concat(pr.criterios.map(k => TXT[k])), pres: presupuesto(dias, meta, p.nivel), origen: 'programa' });
    r.programa = pr.id;
    return r;
  }

  // ---------- validación ----------
  /** Problemas de una rutina, venga de donde venga (generador, biblioteca o IA). Lista vacía = correcta. */
  function validar(r, o) {
    const p = perfil(o), out = [], mal = (tipo, texto) => out.push({ tipo, texto }), techo = V.techo[p.nivel], nv = NIVELES.indexOf(p.nivel), dias = Array.isArray(r && r.dias) ? r.dias : [];
    if (!dias.length) mal('forma', 'La rutina no tiene días.');
    if (dias.length > p.dias) mal('dias', 'Tiene ' + dias.length + ' días y puedes entrenar ' + p.dias + '.');
    dias.forEach(d => {
      const vistos = [], pats = {}; let fuertes = 0;
      (d.ejercicios || []).forEach(e => {
        const x = porId[e.id];
        if (!x) { mal('id', 'Ejercicio fuera del catálogo: ' + (e.nombre || e.id || '?') + '.'); return; }
        if (vistos.includes(x.id)) mal('repetido', '«' + x.nombre + '» aparece dos veces en ' + d.nombre + '.');
        vistos.push(x.id); pats[x.patron] = (pats[x.patron] || 0) + 1;
        if (!disponible(x, p.equipo)) mal('equipo', '«' + x.nombre + '» no se puede hacer con tu equipo.');
        if (p.excluidos.includes(x.id)) mal('excluido', 'Pediste no incluir «' + x.nombre + '».');
        if (x.dificultad > DIF[p.nivel]) mal('dificultad', '«' + x.nombre + '» es demasiado exigente para tu nivel.');
        if (p.les !== 'ninguna' && (x.exige || []).includes(p.les)) mal('molestia', '«' + x.nombre + '» suele exigir la zona que te molesta.');
        if (!(e.series >= 1 && e.series <= 7)) mal('series', '«' + x.nombre + '» tiene ' + e.series + ' series.');
        const rir = parseInt(e.rir, 10); if (x.riesgo && !(rir >= 2)) mal('fallo', '«' + x.nombre + '» no debe acercarse al fallo.');
        const t = R.tecnicas[e.tech];
        if (e.tech && (!t || NIVELES.indexOf(t.min) > nv || !p.tecnicas.includes(e.tech))) mal('tecnica', 'Técnica no pedida o no indicada para tu nivel en «' + x.nombre + '».');
        if (t && t.fatiga > 1) fuertes++;
      });
      Object.keys(pats).forEach(k => { if (pats[k] > 2) mal('redundante', d.nombre + ' repite ' + pats[k] + ' veces el mismo movimiento (' + R.patrones[k].toLowerCase() + ').'); });
      if (fuertes > R.tecnicas_por_sesion[p.nivel]) mal('tecnica', d.nombre + ' tiene demasiadas técnicas avanzadas.');
    });
    const c = contar(dias);
    Object.keys(c.d).forEach(m => { if (c.d[m] > techo[m]) mal('volumen', R.musculos[m] + ' suma ' + c.d[m] + ' series directas y el límite para tu nivel es ' + techo[m] + '.'); });
    const b = balance(dias, p); if (b.mal) mal('equilibrio', 'Hay ' + b.emp + ' series de empuje y solo ' + b.tir + ' de tracción.');
    return out;
  }

  // ---------- periodización ----------
  /** Semanas del plan: [número, nombre, texto, % para la gráfica, clave]. */
  function semanas(n, suave) {
    const fases = R.periodos[String(n)] || R.periodos['6'];
    return fases.map((k, i) => { const f = suave && i === 1 ? 'A' : k; return [i + 1, R.fases[f][0], R.fases[f][1], R.fases[f][2], f]; });
  }
  /** Cómo queda un ejercicio en una semana. Nunca añade series por calendario. */
  function enSemana(clave, series, rir) {
    const m = String(rir).match(/\d+/g) || ['1'], a = +m[0], b = +(m[1] || m[0]), txt = (x, y) => x === y ? String(x) : x + '–' + y;
    if (clave === 'D') return { series: Math.max(1, Math.ceil(series / 2)), rir: '3–4' };
    if (clave === 'A') return { series: series > 2 ? series - 1 : series, rir: txt(a + 1, b + 1) };
    return { series, rir: txt(a, b) };
  }

  // ---------- adaptación ----------
  /** Una sesión para el tiempo que hay hoy. No cambia nada: devuelve la propuesta y qué se deja fuera. */
  function sesionCorta(ejercicios, minutos, prioridades) {
    const ej = ejercicios.map((e, i) => ({ i, id: e.id, m: e.m, tipo: (porId[e.id] || {}).tipo || 'a', series: e.series, reps: e.reps, seg: e.seg, extra: 0 })), antes = minutosDe(ej), prio = e => (prioridades || []).includes(e.m) || e.i === 0;
    // Primero se acortan descansos de aislamientos y accesorios, que cuestan menos que perder series; el principal conserva el suyo
    const corto = { i: 60, a: 75 };
    for (const tipo of ['i', 'a']) for (let k = ej.length - 1; k > 0 && minutosDe(ej) > minutos; k--) if (ej[k].tipo === tipo && ej[k].seg > corto[tipo]) ej[k].seg = corto[tipo];
    while (minutosDe(ej) > minutos) {
      let k = -1; const busca = f => { for (let i = ej.length - 1; i >= 0 && k < 0; i--) if (f(ej[i])) k = i; };
      busca(e => !prio(e) && e.tipo === 'i' && e.series > 2); if (k < 0) busca(e => !prio(e) && e.series > 2);
      if (k >= 0) { ej[k].series--; continue; }
      if (ej.length > 2) { busca(e => !prio(e) && e.tipo === 'i'); if (k < 0) busca(e => !prio(e)); if (k >= 0) { ej.splice(k, 1); continue; } }
      busca(e => e.series > 2); if (k >= 0) { ej[k].series--; continue; }
      break;
    }
    const n = {}, r = {}, cambios = [], descansos = [];
    ejercicios.forEach((e, i) => { const x = ej.find(y => y.i === i), q = x ? x.series : 0; if (q !== e.series) { n[i] = q; cambios.push({ i, id: e.id, antes: e.series, ahora: q }); } if (x && x.seg !== e.seg) { r[i] = x.seg; descansos.push({ i, id: e.id, antes: e.seg, ahora: x.seg }); } });
    return { n, r, cambios, descansos, antes, minutos: minutosDe(ej), cabe: minutosDe(ej) <= minutos };
  }

  /**
   * Sesiones que faltan y días que quedan en la semana. No junta dos sesiones en una ni pide recuperar lo perdido.
   * pendientes: [{n, musculos, prioridad}] en orden del plan; entrenados: músculos ya hechos esta semana; ultima: los de la última sesión hecha.
   */
  function reorganizar(pendientes, diasLibres, entrenados, ultima) {
    if (!pendientes.length) return { orden: [], fuera: [], texto: 'No te queda ninguna sesión esta semana.' };
    if (diasLibres >= pendientes.length) return { orden: pendientes.map(d => d.n), fuera: [], texto: 'Te da tiempo a hacer las ' + pendientes.length + ' en su orden. No hace falta juntar sesiones.' };
    const vistos = (entrenados || []).slice(), quedan = pendientes.slice(), orden = []; let previa = ultima || [];
    while (orden.length < Math.max(0, diasLibres) && quedan.length) {
      let k = 0, mejor = -1;
      quedan.forEach((d, i) => { const n = d.musculos.filter(m => !vistos.includes(m)).length * 10 + (d.prioridad ? 5 : 0) - d.musculos.filter(m => previa.includes(m)).length * 3; if (n > mejor) { mejor = n; k = i; } });
      const d = quedan.splice(k, 1)[0]; orden.push(d.n); previa = d.musculos; d.musculos.forEach(m => { if (!vistos.includes(m)) vistos.push(m); });
    }
    return { orden, fuera: quedan.map(d => d.n), texto: orden.length ? 'Quedan menos días que sesiones: estas cubren primero los músculos que aún no entrenaste y evitan repetir los de la sesión anterior cuando se puede. Las demás se dejan pasar; no hace falta recuperarlas.' : 'Esta semana ya no quedan días libres. Sigue la próxima donde toque; no hace falta recuperar nada.' };
  }

  /** Días de la semana (1 = lunes) para n sesiones, lo más separadas posible. disp: días que la persona puede; vacío = cualquiera. */
  function calendario(n, disp) {
    const POR = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] };
    const l = unicos((disp || []).filter(d => d >= 1 && d <= 7)).sort(); if (l.length < n) return POR[n] || [];
    let mejor = null, mn = Infinity;
    const prueba = (i, e) => {
      if (e.length === n) { const c = e.reduce((a, d, k) => { const h = k + 1 < n ? e[k + 1] - d : e[0] + 7 - d; return a + h * h; }, 0); if (c < mn) { mn = c; mejor = e; } return; }
      for (let k = i; k < l.length; k++) prueba(k + 1, e.concat(l[k]));
    };
    prueba(0, []); return mejor;
  }

  /**
   * Cambios del programa que tus registros justifican: como mucho dos a la vez y siempre como propuesta.
   * o: { nivel, equipo, excluidos, recuperacion, plan:[{d,i,id,series,reps}], estados:{id:{estado,sesiones}}, vetados:[id] }
   */
  function proponerCambios(o) {
    const p = perfil(o), plan = (o.plan || []).filter(x => porId[x.id]), techo = V.techo[p.nivel], dias = [], propuestas = [], est = o.estados || {}, vet = o.vetados || [];
    plan.forEach(x => { (dias[x.d] = dias[x.d] || { ejercicios: [] }).ejercicios.push(x); });
    const c = contar(dias.filter(Boolean)), vistos = [], de = x => (est[x.id] || {}).sesiones || 0;
    plan.filter(x => (est[x.id] || {}).estado === 'estancado' && !vet.includes(x.id)).sort((a, b) => de(b) - de(a)).forEach(x => {
      if (propuestas.length >= 2 || vistos.includes(x.id)) return; vistos.push(x.id);
      const f = porId[x.id], n = de(x), pon = (tipo, patch, texto, motivo) => propuestas.push({ tipo, d: x.d, i: x.i, id: x.id, patch, texto: f.nombre + ': ' + texto, motivo });
      const base = 'Llevas ' + n + ' sesiones comparables y las 3 últimas no superan tu marca. ';
      if (o.recuperacion === 'baja') { if (x.series > 2) pon('menos', { n: x.series - 1 }, x.series + ' → ' + (x.series - 1) + ' series', base + 'Tus registros apuntan a poca recuperación: antes de añadir trabajo conviene quitar una serie.'); return; }
      if (n >= 8) {
        const alt = alternativas(x.id, p, plan.filter(y => y.d === x.d).map(y => y.id), 1)[0];
        if (alt) { pon('cambio', { nombre: porId[alt].nombre }, 'cambiar por ' + porId[alt].nombre.toLowerCase(), base + 'Ya son bastantes para probar otro ejercicio que haga la misma función.'); return; }
      }
      const cabe = f.g.every(g => (c.d[g] || 0) + 1 <= techo[g]) && x.series <= V.series_ejercicio[p.nivel];
      if (o.recuperacion === 'buena' && cabe) { pon('mas', { n: x.series + 1 }, x.series + ' → ' + (x.series + 1) + ' series', base + 'Te recuperas bien y sigues dentro del máximo semanal orientativo: una serie más puede ayudar.'); return; }
      const m = String(x.reps || '').match(/^(\d+)[–-](\d+)$/); if (!m) return;
      const a = +m[1], b = +m[2], s = b >= 15 ? -3 : 2; if (a + s < 5 || (f.riesgo && b + s > 10)) return;   // en básicos pesados, series largas no
      pon('reps', { reps: (a + s) + '–' + (b + s) }, 'repeticiones ' + a + '–' + b + ' → ' + (a + s) + '–' + (b + s), base + 'Cambiar el rango mantiene el ejercicio y da otro punto desde el que progresar.');
    });
    return { propuestas, siguen: unicos(plan.filter(x => (est[x.id] || {}).estado === 'progresa').map(x => x.id)) };
  }

  /** Qué cambia entre dos planes, contado en series directas por músculo y ejercicios. a y b: [{nombre, ejercicios:[{id, series, extra?}]}] */
  function comparar(a, b) {
    const ca = contar(a), cb = contar(b), ids = l => unicos(l.flatMap(d => d.ejercicios.map(e => e.id))), ia = ids(a), ib = ids(b);
    return { dias: [a.length, b.length], minutos: [a, b].map(l => l.length ? Math.floor(l.reduce((s, d) => s + minutosDe(d.ejercicios), 0) / l.length) : 0),
      musculos: Object.keys(R.musculos).filter(m => ca.d[m] || cb.d[m]).map(m => [m, ca.d[m] || 0, cb.d[m] || 0]), siguen: ia.filter(x => ib.includes(x)), salen: ia.filter(x => !ib.includes(x)), entran: ib.filter(x => !ia.includes(x)) };
  }

  /** Reglas para el coach IA: salen de los mismos números que usa este generador. */
  function reglasTexto(o) {
    const p = perfil(o), t = V.techo[p.nivel], b = V.base[p.nivel], rn = k => C[k].reps[p.nivel === 'principiante' ? 1 : 0] + ' reps, RIR ' + C[k].rir[p.nivel];
    return ['Series directas por músculo y semana (objetivo orientativo y máximo): ' + Object.keys(R.musculos).filter(m => b[m]).map(m => R.musculos[m] + ' ' + b[m] + ' (máx. ' + t[m] + ')').join(', ') + '.',
      'Compuestos ' + rn('c') + '; accesorios ' + rn('a') + '; aislamientos ' + rn('i') + '. Ejercicios con barra pesada: RIR 2 o más, nunca al fallo.',
      'Máximo ' + V.sesion_ejercicios[p.nivel] + ' ejercicios y ' + V.sesion_series[p.nivel] + ' series por sesión, y ' + V.sesion_musculo[p.nivel] + ' series por músculo y sesión. Cada sesión cabe en ' + p.minutos + ' minutos.',
      p.tecnicas.length && R.tecnicas_por_sesion[p.nivel] ? 'Técnicas permitidas porque las pidió: ' + p.tecnicas.map(x => R.tecnicas[x].l).join(', ') + '; máximo ' + R.tecnicas_por_sesion[p.nivel] + ' por sesión y sus series cuentan en el total.' : 'Sin técnicas avanzadas (drop set, rest-pause, myo-reps, FST-7): no las pidió o no corresponden a su nivel. "finisher" siempre vacío.',
      'Usa solo ejercicios del catálogo y del equipo disponible. Ninguna serie fuera de esos máximos.'].join('\n');
  }

  return { REGLAS: R, EQUIPO, perfil, elegirReparto, objetivos, generar, programa, validar, alternativas, minutosDe, contar, presupuesto, semanas, enSemana, sesionCorta, reorganizar, calendario, proponerCambios, comparar, reglasTexto, PROGRAMAS: PROG, TEXTOS: TXT, disponible: (id, eq) => !porId[id] || disponible(porId[id], eq), ficha: id => porId[id] || null };
}
  const GEN = crearGenerador(MOTOR.CATALOGO, {"version":4,"claves_musculo":[["pecho","pecho"],["deltoides","hombro"],["hombro","hombro"],["bíceps","biceps"],["braquial","biceps"],["tríceps","triceps"],["cuádriceps","cuadriceps"],["femoral","femoral"],["glúteo","gluteo"],["dorsal","dorsal"],["espalda","dorsal"],["trapecio","trapecio"],["romboides","trapecio"],["gastrocnemio","pantorrilla"],["sóleo","pantorrilla"],["pantorrilla","pantorrilla"],["abdomen","abs"],["aductores","aductor"],["antebrazo","antebrazo"]],"musculos":{"pecho":"Pecho","dorsal":"Dorsal","hombro":"Hombros","cuadriceps":"Cuádriceps","femoral":"Femoral","gluteo":"Glúteo","biceps":"Bíceps","triceps":"Tríceps","pantorrilla":"Pantorrillas","abs":"Abdomen","trapecio":"Trapecio","aductor":"Aductores","antebrazo":"Antebrazos"},"niveles":{"principiante":"Principiante","intermedio":"Intermedio","avanzado":"Avanzado"},"objetivos":{"masa":{"l":"Ganar masa muscular","vol":100,"t":"Volumen moderado y repeticiones de 6 a 15 con progresión de carga."},"bajar":{"l":"Perder grasa conservando músculo","vol":85,"t":"Algo menos de volumen para recuperar mejor mientras comes menos; se mantienen las cargas."},"fuerza":{"l":"Ganar fuerza","vol":80,"t":"El primer ejercicio de cada día va pesado, con pocas repeticiones y descansos largos."},"powerbuilding":{"l":"Fuerza y músculo (powerbuilding)","vol":90,"t":"Un básico pesado al empezar y después trabajo de hipertrofia."},"salud":{"l":"Salud y mantenimiento","vol":70,"t":"Lo suficiente para mantener y mejorar poco a poco, con sesiones llevaderas."},"classic":{"l":"Classic Physique","vol":100,"t":"Proporción: más hombro y pantorrilla."},"mens":{"l":"Men's Physique","vol":100,"t":"Más torso y hombro; la pierna queda a mantenimiento."}},"volumen":{"base":{"principiante":{"pecho":8,"dorsal":8,"hombro":6,"cuadriceps":8,"femoral":6,"gluteo":4,"biceps":4,"triceps":4,"pantorrilla":4,"abs":4,"trapecio":0,"aductor":0,"antebrazo":0},"intermedio":{"pecho":12,"dorsal":12,"hombro":10,"cuadriceps":11,"femoral":8,"gluteo":6,"biceps":8,"triceps":8,"pantorrilla":6,"abs":6,"trapecio":0,"aductor":0,"antebrazo":0},"avanzado":{"pecho":15,"dorsal":15,"hombro":13,"cuadriceps":13,"femoral":10,"gluteo":8,"biceps":10,"triceps":10,"pantorrilla":8,"abs":6,"trapecio":0,"aductor":0,"antebrazo":0}},"techo":{"principiante":{"pecho":12,"dorsal":12,"hombro":10,"cuadriceps":12,"femoral":10,"gluteo":12,"biceps":8,"triceps":8,"pantorrilla":8,"abs":8,"trapecio":10,"aductor":8,"antebrazo":8},"intermedio":{"pecho":18,"dorsal":18,"hombro":16,"cuadriceps":17,"femoral":14,"gluteo":17,"biceps":14,"triceps":14,"pantorrilla":12,"abs":12,"trapecio":14,"aductor":12,"antebrazo":12},"avanzado":{"pecho":22,"dorsal":22,"hombro":20,"cuadriceps":20,"femoral":17,"gluteo":21,"biceps":18,"triceps":18,"pantorrilla":16,"abs":14,"trapecio":18,"aductor":14,"antebrazo":14}},"extra_prioridad":{"principiante":2,"intermedio":4,"avanzado":5},"sesion_musculo":{"principiante":6,"intermedio":8,"avanzado":10},"sesion_series":{"principiante":18,"intermedio":24,"avanzado":28},"sesion_ejercicios":{"principiante":7,"intermedio":8,"avanzado":9},"series_ejercicio":{"principiante":3,"intermedio":4,"avanzado":4},"recuperacion":{"buena":100,"media":100,"baja":80}},"ajuste_objetivo":{"classic":{"hombro":2,"pantorrilla":2},"mens":{"hombro":2,"dorsal":2}},"mantener_objetivo":{"mens":["cuadriceps","femoral","gluteo","pantorrilla"]},"tiempo":{"calentamiento":300,"aproximacion":180,"aproximacion_extra":60,"cambio":120,"por_rep":4,"trabajo":40,"trabajo_min":25,"trabajo_max":90,"por_serie":{"principiante":155,"intermedio":175,"avanzado":180},"minutos":[30,45,60,75,90],"defecto":75},"carga":{"c":{"reps":["6–10","8–12"],"rir":{"principiante":"2–3","intermedio":"1–2","avanzado":"1–2"},"desc":{"principiante":120,"intermedio":150,"avanzado":150},"tempo":"3-1-1"},"a":{"reps":["8–12","10–12"],"rir":{"principiante":"2–3","intermedio":"1–2","avanzado":"1–2"},"desc":{"principiante":90,"intermedio":120,"avanzado":120},"tempo":"3-1-1"},"i":{"reps":["10–15","12–15"],"rir":{"principiante":"1–2","intermedio":"1–2","avanzado":"0–1"},"desc":{"principiante":60,"intermedio":75,"avanzado":75},"tempo":"2-1-2"},"rir_riesgo":{"principiante":"3","intermedio":"2–3","avanzado":"2"},"principal":{"fuerza":{"principiante":["5–8",3],"intermedio":["3–6",4],"avanzado":["3–5",5]},"powerbuilding":{"principiante":["6–8",3],"intermedio":["4–6",4],"avanzado":["4–6",4]},"desc":180},"bajar":{"desc":{"c":120,"a":90,"i":60},"reps_i":"12–20"}},"tecnicas":{"top":{"l":"Top set y back-off","extra":0,"fatiga":1,"min":"intermedio","tipos":["c"],"t":"Una primera serie más pesada, sin llegar al fallo, y el resto con un 10 % menos."},"ss":{"l":"Superserie","extra":0,"fatiga":1,"min":"intermedio","tipos":["i"],"t":"Dos ejercicios de músculos opuestos seguidos y descanso al terminar los dos. Ahorra tiempo."},"drop":{"l":"Drop set","extra":1,"fatiga":2,"min":"intermedio","tipos":["i"],"t":"Al acabar la última serie baja el peso un 20–25 % y sigue sin descansar."},"rp":{"l":"Rest-pause","extra":1,"fatiga":2,"min":"intermedio","tipos":["i"],"t":"Al acabar la última serie descansa 15–20 s y saca unas repeticiones más con el mismo peso."},"myo":{"l":"Myo-reps","extra":1,"fatiga":2,"min":"avanzado","tipos":["i"],"t":"Una serie de activación y después miniseries de 3–5 repeticiones con 15–20 s de descanso."},"fst7":{"l":"FST-7","extra":0,"fatiga":3,"min":"avanzado","tipos":["i"],"t":"Siete series de 10–15 con 30–45 s de descanso, dejando 1–2 repeticiones en reserva. Las siete cuentan en tu volumen."}},"tecnicas_por_sesion":{"principiante":0,"intermedio":1,"avanzado":2},"secuencias":{"pecho":[["empuje-inclinado","empuje-horizontal","apertura"],["empuje-horizontal","apertura","empuje-inclinado"],["apertura","empuje-declinado","empuje-inclinado"]],"dorsal":[["traccion-vertical","traccion-horizontal","extension-hombro"],["traccion-horizontal","traccion-vertical","extension-hombro"]],"hombro":[["elevacion-lateral","elevacion-posterior","empuje-vertical"],["elevacion-posterior","empuje-vertical","elevacion-lateral"],["empuje-vertical","elevacion-lateral","elevacion-posterior"]],"cuadriceps":[["sentadilla","prensa","extension-rodilla"],["prensa","zancada","extension-rodilla"],["zancada","extension-rodilla","sentadilla"]],"femoral":[["bisagra","curl-rodilla"],["curl-rodilla","bisagra"]],"gluteo":[["empuje-cadera","abduccion-cadera","patada-cadera"],["patada-cadera","abduccion-cadera","zancada"],["abduccion-cadera","empuje-cadera","patada-cadera"]],"biceps":[["curl","curl-neutro"],["curl-neutro","curl"]],"triceps":[["extension-codo-cabeza","extension-codo","empuje-cerrado"],["extension-codo","extension-codo-cabeza","empuje-cerrado"]],"pantorrilla":[["talon-recta","talon-flexionada"],["talon-flexionada","talon-recta"]],"abs":[["flexion-tronco","antiextension"],["antiextension","antirotacion","flexion-tronco"],["antirotacion","flexion-tronco","antiextension"]],"trapecio":[["encogimiento"]],"aductor":[["aduccion-cadera"]],"antebrazo":[["flexion-muneca","extension-muneca"],["extension-muneca","flexion-muneca"]]},"acompana":{"trapecio":"dorsal","aductor":"cuadriceps","antebrazo":"biceps"},"familias":[["flexion-muneca","extension-muneca"],["empuje-inclinado","empuje-horizontal","empuje-declinado"],["sentadilla","prensa","zancada"],["curl","curl-neutro"],["extension-codo","extension-codo-cabeza","empuje-cerrado"],["traccion-vertical","extension-hombro"],["traccion-horizontal","extension-hombro"],["empuje-cadera","patada-cadera","abduccion-cadera"],["talon-recta","talon-flexionada"],["flexion-tronco","antiextension","antirotacion"],["bisagra","curl-rodilla"]],"patrones":{"empuje-inclinado":"Empuje inclinado","empuje-horizontal":"Empuje horizontal","empuje-declinado":"Empuje declinado","empuje-vertical":"Empuje vertical","empuje-cerrado":"Empuje de tríceps","apertura":"Apertura de pecho","traccion-vertical":"Tracción vertical","traccion-horizontal":"Tracción horizontal","extension-hombro":"Extensión de hombro","encogimiento":"Encogimiento","elevacion-lateral":"Elevación lateral","elevacion-posterior":"Hombro posterior","elevacion-frontal":"Elevación frontal","sentadilla":"Sentadilla","prensa":"Prensa","zancada":"Zancada","extension-rodilla":"Extensión de rodilla","bisagra":"Bisagra de cadera","curl-rodilla":"Flexión de rodilla","empuje-cadera":"Empuje de cadera","patada-cadera":"Patada de cadera","abduccion-cadera":"Abducción de cadera","aduccion-cadera":"Aducción de cadera","flexion-muneca":"Flexión de muñeca","extension-muneca":"Extensión de muñeca","agarre":"Agarre","talon-recta":"Talón, rodilla recta","talon-flexionada":"Talón, rodilla flexionada","curl":"Flexión de codo","curl-neutro":"Flexión de codo, agarre neutro","extension-codo":"Extensión de codo","extension-codo-cabeza":"Extensión de codo sobre la cabeza","flexion-tronco":"Flexión de tronco","antiextension":"Estabilidad del tronco","antirotacion":"Antirrotación"},"repartos":{"full":{"l":"Cuerpo completo (Full Body)","t":"Todo el cuerpo en cada sesión: cada músculo se repite varios días con poca fatiga por sesión.","dias":{"2":[["Cuerpo completo A",["cuadriceps","pecho","dorsal","femoral","hombro","triceps","abs"]],["Cuerpo completo B",["femoral","dorsal","pecho","cuadriceps","hombro","biceps","pantorrilla"]]],"3":[["Cuerpo completo A",["cuadriceps","pecho","dorsal","hombro","femoral","triceps","abs"]],["Cuerpo completo B",["femoral","dorsal","pecho","cuadriceps","hombro","biceps","pantorrilla"]],["Cuerpo completo C",["pecho","dorsal","cuadriceps","gluteo","hombro","biceps","triceps","abs"]]],"4":[["Cuerpo completo A",["cuadriceps","pecho","dorsal","triceps","abs"]],["Cuerpo completo B",["femoral","dorsal","hombro","biceps","pantorrilla"]],["Cuerpo completo C",["pecho","cuadriceps","dorsal","hombro","abs"]],["Cuerpo completo D",["gluteo","femoral","pecho","biceps","triceps","pantorrilla"]]]}},"ul":{"l":"Torso / Pierna (Upper/Lower)","t":"Alterna torso y pierna: cada músculo se entrena dos veces por semana con descanso entre medias.","dias":{"2":[["Torso",["pecho","dorsal","hombro","triceps","biceps"]],["Pierna",["cuadriceps","femoral","gluteo","pantorrilla","abs"]]],"3":[["Torso A",["pecho","dorsal","hombro","triceps","biceps"]],["Pierna",["cuadriceps","femoral","gluteo","pantorrilla","abs"]],["Torso B y pierna",["dorsal","cuadriceps","pecho","femoral","hombro","abs"]]],"4":[["Torso A",["pecho","dorsal","hombro","triceps","biceps"]],["Pierna A",["cuadriceps","femoral","gluteo","pantorrilla","abs"]],["Torso B",["dorsal","pecho","hombro","biceps","triceps"]],["Pierna B",["femoral","cuadriceps","gluteo","pantorrilla","abs"]]]}},"ppl":{"l":"Empuje / Tirón / Pierna (PPL)","t":"Agrupa los músculos que trabajan juntos. Con seis días cada uno se repite dos veces.","dias":{"3":[["Empuje",["pecho","hombro","triceps"]],["Tirón",["dorsal","hombro","biceps","abs"]],["Pierna",["cuadriceps","femoral","gluteo","pantorrilla"]]],"6":[["Empuje A",["pecho","hombro","triceps"]],["Tirón A",["dorsal","hombro","biceps","abs"]],["Pierna A",["cuadriceps","femoral","gluteo","pantorrilla"]],["Empuje B",["pecho","hombro","triceps"]],["Tirón B",["dorsal","hombro","biceps","abs"]],["Pierna B",["femoral","cuadriceps","gluteo","pantorrilla"]]]}},"arnold":{"l":"Pecho y espalda / Hombro y brazos / Pierna (Arnold Split)","t":"Junta músculos opuestos en la misma sesión y da un día propio a hombros y brazos.","dias":{"3":[["Pecho y espalda",["pecho","dorsal"]],["Hombro y brazos",["hombro","biceps","triceps","abs"]],["Pierna",["cuadriceps","femoral","gluteo","pantorrilla"]]],"6":[["Pecho y espalda A",["pecho","dorsal"]],["Hombro y brazos A",["hombro","biceps","triceps","abs"]],["Pierna A",["cuadriceps","femoral","gluteo","pantorrilla"]],["Pecho y espalda B",["dorsal","pecho"]],["Hombro y brazos B",["hombro","triceps","biceps","abs"]],["Pierna B",["femoral","cuadriceps","gluteo","pantorrilla"]]]}},"ul_ppl":{"l":"Torso / Pierna + Empuje / Tirón / Pierna","t":"Cinco días: dos generales y tres por tipo de movimiento. Cada músculo queda en dos sesiones.","dias":{"5":[["Torso",["pecho","dorsal","hombro","biceps","triceps"]],["Pierna A",["cuadriceps","femoral","gluteo","pantorrilla","abs"]],["Empuje",["pecho","hombro","triceps"]],["Tirón",["dorsal","hombro","biceps","abs"]],["Pierna B",["femoral","cuadriceps","gluteo","pantorrilla"]]]}},"especial":{"l":"Especialización muscular","t":"Más series y un día más para tu prioridad; el resto baja a mantenimiento para poder recuperarte.","base":{"3":"full","4":"ul","5":"ul_ppl","6":"ppl"},"resto":65,"prioridad":3},"bajo":{"l":"Bajo volumen","t":"Pocas series bien hechas, para semanas con poco tiempo o cuando te cuesta recuperarte.","base":{"2":"full","3":"full","4":"ul"},"vol":55},"casa":{"l":"Entrenamiento en casa","t":"Solo mancuernas, bandas, banco, barra de dominadas o tu peso corporal, según lo que tengas.","base":{"2":"full","3":"full","4":"ul","5":"ul_ppl","6":"ppl"},"equipo":["mancuernas","banda","banco","dominadas","paralelas"]},"regreso":{"l":"Regreso al entrenamiento","t":"Menos series y más margen durante las primeras semanas para volver a acostumbrarte.","base":{"2":"full","3":"full","4":"ul"},"vol":60,"suave":true},"power":{"l":"Powerbuilding","t":"Cada día abre con un básico pesado y sigue con trabajo de hipertrofia.","base":{"3":"full","4":"ul","5":"ul_ppl","6":"ppl"},"principal":"powerbuilding"},"custom":{"l":"Rutina personalizada","t":"Tú eliges qué músculos van cada día y la app reparte las series y los ejercicios."}},"equilibrio":{"femoral_cuadriceps":70,"minutos":8,"minutos_ajeno":15,"moviles":["abs","pantorrilla","biceps","triceps"]},"principales":{"pecho":"empuje-horizontal","dorsal":"traccion-vertical","hombro":"empuje-vertical","cuadriceps":"sentadilla","femoral":"bisagra","gluteo":"empuje-cadera"},"periodos":{"4":["A","P","P","R"],"6":["A","P","P","P","P","R"],"8":["A","P","P","P","M","P","P","R"],"12":["A","P","P","P","R","P","P","P","M","P","P","R"]},"fases":{"A":["Adaptación","Una serie menos en los ejercicios de 3 o más y una repetición más en reserva. Encuentra tus pesos.",45],"P":["Progresión","Series completas. Sube repeticiones y, al llegar al tope del rango, el peso si tú lo decides.",75],"M":["Mantener","Mismas series y pesos. Busca repetir lo hecho con mejor técnica, sin perseguir marcas.",65],"R":["Revisión","Semana normal. Si tus registros muestran fatiga, aquí te propondremos una descarga; tú decides.",70],"D":["Descarga","La mitad de las series y más margen. Mismo peso o un poco menos.",35]},"calentamiento":{"pecho":"Aperturas con banda o flexiones fáciles: 2×10","hombro":"Círculos de brazos y rotaciones suaves: 2×12","dorsal":"Retracciones de escápulas o jalón ligero: 2×12","trapecio":"Elevaciones de hombros sin peso: 1×15","biceps":"Curl ligero: 1×15","triceps":"Extensión ligera de codo: 1×15","cuadriceps":"Sentadillas sin peso: 2×10","femoral":"Bisagra de cadera sin peso: 2×10","gluteo":"Puente de glúteo sin peso: 2×12","pantorrilla":"Elevaciones de talón: 1×15","abs":"Dead bug lento: 1×8 por lado","aductor":"Balanceos suaves de pierna hacia los lados: 1×10","antebrazo":"Círculos de muñeca: 1×15 por lado"}}, {"textos":{"doble":"Doble progresión: suma repeticiones con el mismo peso y, al completar el tope del rango en todas las series, la app te propone subir el peso mínimo disponible. Tú decides.","tecnica":"Mantén el mismo peso hasta que todas las series se vean iguales. Después suma una repetición por serie y solo entonces un poco de peso.","corporal":"Suma repeticiones hasta el tope del rango. Después pasa a una versión más difícil del mismo movimiento o baja más despacio.","banda":"Suma repeticiones hasta el tope del rango. Después usa una banda más dura o colócate un paso más lejos.","fuerza":"En el básico pesado suma una repetición por serie antes de subir el peso, y sube el mínimo posible. En el resto, doble progresión.","faltan":"Si dos semanas seguidas no llegas al mínimo del rango en un ejercicio, baja el peso un 5–10 % y vuelve a subir.","sobra":"Si terminas todas las series con más de 3 repeticiones en reserva, el peso se quedó corto.","cansancio":"Si varias sesiones salen peor y llegas cansado, haz una semana con la mitad de las series antes de seguir.","cambio":"Mantén los ejercicios todo el programa; cambia uno solo si no lo puedes hacer cómodo o lleva cuatro sesiones sin mejorar."},"programas":[{"id":"primeros-pasos","nombre":"Primeros pasos","cat":"general","nivel":"principiante","objetivo":"masa","reparto":"full","semanas":8,"resumen":"Tres días de cuerpo completo con máquinas y mancuernas para aprender los movimientos sin prisa.","para":"Para tus primeros meses en el gimnasio: ejercicios estables y fáciles de aprender.","progresion":"tecnica","criterios":["sobra","cambio"],"dias":[["Día A",["prensa-45 3","press-plano-maquina 3","jalon-neutro 3","curl-femoral-sentado 2","laterales-mancuernas 2","bicho-muerto 2 8-12"]],["Día B",["rumano-mancuernas 3","remo-maquina-apoyo 3","press-hombro-maquina 2","extension-cuadriceps 3","curl-mancuernas 2","pushdown-cuerda 2"]],["Día C",["sentadilla-goblet 3","press-inclinado-mancuernas 3","remo-polea 3","hip-thrust-maquina 2","pajaros-maquina 2","pantorrilla-prensa 3"]]]},{"id":"base-con-barra","nombre":"Base con barra","cat":"fuerza","nivel":"principiante","objetivo":"fuerza","reparto":"full","semanas":12,"resumen":"Aprende sentadilla, press y peso muerto rumano con cargas ligeras y mucha práctica.","para":"Para quien quiere aprender los básicos con barra desde el principio, a ser posible con alguien que revise la técnica.","progresion":"tecnica","criterios":["faltan","cansancio"],"dias":[["Sentadilla y press",["sentadilla-caja 3 5-8 3 180","press-banca 3 5-8 3 180","remo-polea 3 8-12","plancha-toques 3 8-12"]],["Rumano y press militar",["peso-muerto-rumano 3 6-8 3 180","press-militar-barra 3 5-8 3 180","jalon-ancho 3 8-12","curl-barra-z 2","pantorrilla-pie 3"]],["Sentadilla y banca ligera",["sentadilla-barra-alta 3 6-8 3 180","press-plano-mancuernas 3","remo-apoyo-pecho 3","curl-femoral-acostado 2","crunch-polea 3"]]]},{"id":"dos-dias-bastan","nombre":"Dos días bastan","cat":"general","nivel":"principiante","objetivo":"salud","reparto":"full","semanas":8,"resumen":"Dos sesiones completas a la semana, para quien no puede ir más.","para":"Para semanas apretadas: todo el cuerpo dos veces, sin necesidad de recuperar días.","progresion":"doble","criterios":["sobra","cambio"],"dias":[["Sesión 1",["sentadilla-hack 3","press-plano-mancuernas 3","jalon-ancho 3","curl-femoral-sentado 3","laterales-polea-doble 2","pushdown-barra-v 2","crunch-maquina 2"]],["Sesión 2",["rumano-smith 3","press-inclinado-maquina 3","remo-t-apoyo 3","prensa-horizontal 3","pajaros-polea 2","curl-polea 2","pantorrilla-sentado 3"]]]},{"id":"casa-mancuernas","nombre":"En casa con mancuernas","cat":"casa","nivel":"principiante","objetivo":"masa","reparto":"casa","semanas":8,"equipo":["detalle","mancuernas"],"resumen":"Tres días con un par de mancuernas y el suelo. No hace falta banco.","para":"Para entrenar en casa con lo mínimo.","progresion":"doble","criterios":["sobra","cambio"],"dias":[["Casa A",["sentadilla-goblet 3","press-suelo-mancuernas 3","remo-mancuerna 3","laterales-mancuernas 2","crunch-suelo 2"]],["Casa B",["rumano-mancuernas 3","flexiones-inclinadas 3 8-15","remo-mancuernas-inclinado 3","extension-mancuerna 3","pantorrilla-mancuerna 3"]],["Casa C",["zancada-atras 3","press-militar-mancuernas 3","puente-una-pierna 3 10-15","curl-martillo 3","pajaros-mancuernas 2","bicho-muerto 2 8-12"]]]},{"id":"parque-peso-corporal","nombre":"Peso corporal en el parque","cat":"casa","nivel":"principiante","objetivo":"masa","reparto":"full","semanas":8,"equipo":["detalle","dominadas","paralelas"],"resumen":"Barra de dominadas, barras bajas y tu propio peso, con versiones que se pueden ir haciendo más difíciles.","para":"Para entrenar al aire libre sin material.","progresion":"corporal","criterios":["sobra","cambio"],"dias":[["Parque A",["flexiones 3 6-15","remo-invertido 3 6-12","sentadilla-corporal 3 12-20","puente-una-pierna 2 10-15","crunch-invertido 2 8-15"]],["Parque B",["dominadas-negativas 3 3-5 2 120","zancada-atras-corporal 3 10-15","flexiones-inclinadas 3 10-20","bisagra-corporal 2 10-15","pantorrilla-corporal 3 12-20"]],["Parque C",["dominadas-supinas 3 3-8 2 120","flexiones-pica 3 5-10","subida-cajon-corporal 2 10-15","flexiones-cerradas 2 6-12","plancha-toques 3 8-12"]]]},{"id":"segundo-escalon","nombre":"Segundo escalón","cat":"general","nivel":"principiante","objetivo":"masa","reparto":"ul","semanas":8,"resumen":"El paso de tres a cuatro días: torso y pierna, con el mismo volumen mejor repartido.","para":"Para cuando el cuerpo completo ya se queda largo y puedes ir cuatro días.","progresion":"doble","criterios":["faltan","cambio"],"dias":[["Torso 1",["press-plano-mancuernas 3","remo-maquina-apoyo 3","press-militar-maquina 2","jalon-supino 3","extension-triceps-maquina 2"]],["Pierna 1",["sentadilla-hack 3","curl-femoral-sentado 3","extension-cuadriceps 2","pantorrilla-pie 3","crunch-polea 3"]],["Torso 2",["jalon-ancho 3","press-inclinado-smith 3","remo-polea-ancho 3","aperturas-peck-deck 2","laterales-maquina 3","curl-predicador-maquina 3"]],["Pierna 2",["rumano-mancuernas 3","prensa-45 3","hip-thrust-maquina 2","pantorrilla-sentado 3","press-pallof 2"]]]},{"id":"gluteo-inicio","nombre":"Glúteo y pierna: inicio","cat":"gluteo","nivel":"principiante","objetivo":"masa","reparto":"full","semanas":8,"prioridades":["gluteo"],"resumen":"Tres días que abren con glúteo y no descuidan espalda ni hombros.","para":"Para empezar dando prioridad al glúteo sin dejar el torso.","progresion":"doble","criterios":["sobra","cambio"],"dias":[["Glúteo y empuje",["hip-thrust-maquina 3","prensa-45 3","press-inclinado-maquina 3","remo-polea 3","abduccion-maquina 2"]],["Glúteo y tirón",["rumano-mancuernas 3","jalon-neutro 3","press-convergente 3","extension-cuadriceps 3","laterales-mancuernas 3","crunch-maquina 3"]],["Glúteo y pierna",["hip-thrust-smith 3","prensa-horizontal 3","curl-femoral-sentado 2","remo-apoyo-pecho 3","press-hombro-maquina 2","pantorrilla-prensa 2"]]]},{"id":"volver-al-gimnasio","nombre":"Volver al gimnasio","cat":"regreso","nivel":"principiante","objetivo":"salud","reparto":"regreso","semanas":4,"resumen":"Cuatro semanas de sesiones cortas y con mucho margen para retomar el hábito.","para":"Para volver después de semanas o meses sin entrenar. No es una rutina de rehabilitación: si paraste por una lesión, consulta antes.","progresion":"tecnica","criterios":["sobra","cansancio"],"dias":[["Retomar A",["prensa-horizontal 2 10-15 3","press-convergente 2 10-15 3","remo-maquina-apoyo 2 10-15 3","curl-femoral-sentado 2 12-15 3","laterales-maquina 2 12-15 3"]],["Retomar B",["sentadilla-smith 2 10-15 3","jalon-maquina 2 10-15 3","press-hombro-maquina 2 10-15 3","hip-thrust-maquina 2 10-15 3","crunch-maquina 2 12-15 3"]],["Retomar C",["rumano-smith 2 10-12 3","press-inclinado-maquina 2 10-15 3","remo-polea 2 10-15 3","extension-cuadriceps 2 12-15 3","pantorrilla-pie 2 12-15 3"]]]},{"id":"bandas-viaje","nombre":"Bandas en cualquier sitio","cat":"casa","nivel":"principiante","objetivo":"salud","reparto":"full","semanas":4,"equipo":["detalle","banda"],"resumen":"Tres sesiones de cuerpo completo con bandas elásticas, para viajes o para casa.","para":"Para no parar cuando no hay gimnasio.","progresion":"banda","criterios":["sobra","cambio"],"dias":[["Bandas A",["sentadilla-banda 3 12-20","press-banda 3 12-20","remo-banda 3 12-20","pajaros-banda 2 15-20","crunch-banda 2 12-20"]],["Bandas B",["rumano-banda 3 12-20","jalon-banda 3 12-20","press-banda-hombro 3 12-20","curl-banda 2 12-20","pantorrilla-banda 3 12-20"]],["Bandas C",["hip-thrust-banda 3 12-20","extension-banda 3 12-20","flexiones-inclinadas 3 8-15","pullover-banda 3 12-20","pushdown-banda 2 12-20","press-pallof-banda 2 10-15"]]]},{"id":"torso-pierna-clasico","nombre":"Torso y pierna clásico","cat":"general","nivel":"intermedio","objetivo":"masa","reparto":"ul","semanas":8,"resumen":"Cuatro días equilibrados: cada músculo dos veces, una más pesada y otra con más repeticiones.","para":"Para quien ya progresa y quiere un plan completo sin complicaciones.","progresion":"doble","criterios":["faltan","cansancio","cambio"],"dias":[["Torso pesado",["press-banca 4 6-8","remo-barra 4 6-8","press-inclinado-mancuernas 3","jalon-neutro 3","laterales-mancuernas 3","frances-barra-z 3"]],["Pierna pesada",["sentadilla-barra-alta 4 6-8","peso-muerto-rumano 3 6-10","prensa-45 3","pantorrilla-pie 3","rodillas-banco 3"]],["Torso con más repeticiones",["dominadas-neutras 3 6-10","press-hombro-maquina 3 8-12","remo-apoyo-pecho 3 10-12","cruces-polea-baja 3","pajaros-maquina 3","curl-inclinado 3","curl-martillo 2","pushdown-cuerda 3"]],["Pierna con más repeticiones",["bulgara 3 8-12","curl-femoral-sentado 4","extension-cuadriceps 3","hip-thrust 2 8-12","pantorrilla-sentado 3","crunch-polea 3"]]]},{"id":"ppl-tres-dias","nombre":"Empuje, tirón y pierna en 3 días","cat":"general","nivel":"intermedio","objetivo":"masa","reparto":"ppl","semanas":6,"resumen":"Tres sesiones largas y ordenadas, una por tipo de movimiento.","para":"Para quien prefiere concentrar cada zona en un día y tiene tres días fijos.","progresion":"doble","criterios":["faltan","cambio"],"dias":[["Empuje",["press-inclinado-smith 4","press-plano-mancuernas 4","laterales-polea-doble 4","aperturas-peck-deck 2","extension-cabeza-polea 3","pushdown-barra-v 3"]],["Tirón",["jalon-pesado 4","remo-t-apoyo 4","pullover-polea 2","face-pull 4","curl-barra-z 4","curl-martillo-polea 3"]],["Pierna",["sentadilla-hack 4","peso-muerto-rumano 4 6-10","extension-cuadriceps 4","curl-femoral-acostado 3","pantorrilla-prensa 4","crunch-polea 3"]]]},{"id":"hibrido-cinco","nombre":"Híbrido de 5 días","cat":"general","nivel":"intermedio","objetivo":"masa","reparto":"ul_ppl","semanas":8,"resumen":"Dos días generales y tres por movimiento: frecuencia dos con sesiones más cortas.","para":"Para quien puede ir cinco días y prefiere sesiones de alrededor de una hora.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Torso",["press-plano-maquina 3","remo-polea 3","press-militar-sentado 3","jalon-supino 3","aperturas-inclinadas 2"]],["Pierna, cuádriceps",["prensa-45 4","sentadilla-smith-talones 3","curl-femoral-sentado 3","pantorrilla-pie 3"]],["Empuje",["press-inclinado-hammer 4","cruces-polea-alta 3","laterales-maquina 4","frances-polea 3","pushdown-unilateral 3"]],["Tirón",["dominadas-asistidas 4","remo-unilateral-maquina 3","pajaros-polea 3","curl-bayesiano 3","curl-martillo 3","crunch-maquina 3"]],["Pierna, cadena posterior",["rumano-mancuernas 4","hip-thrust-maquina 3","extension-cuadriceps-unilateral 3","curl-femoral-unilateral 2","pantorrilla-sentado 3","press-pallof 3"]]]},{"id":"completo-cuatro","nombre":"Cuerpo completo en 4 días","cat":"general","nivel":"intermedio","objetivo":"masa","reparto":"full","semanas":6,"resumen":"Pocas series por músculo cada día y mucha frecuencia: nada se queda sin entrenar más de dos días.","para":"Para quien rinde mejor con sesiones variadas y sin agujetas fuertes.","progresion":"doble","criterios":["cansancio","sobra"],"dias":[["Completo 1",["sentadilla-barra-alta 3 6-8","press-plano-mancuernas 3","jalon-neutro 3","laterales-mancuernas 3","extension-mancuerna 2"]],["Completo 2",["peso-muerto-rumano 3 6-10","press-hombro-maquina 3","remo-apoyo-pecho 3","curl-barra-z 3","pantorrilla-pie 4"]],["Completo 3",["prensa-45 3","press-inclinado-mancuernas 3","remo-polea-unilateral 3","curl-femoral-sentado 3","pajaros-maquina 3","crunch-polea 3"]],["Completo 4",["zancada-atras 3","jalon-pesado 3","aperturas-peck-deck 3","hip-thrust-smith 2","curl-martillo 3","pushdown-cuerda 3","bicho-muerto 2 8-12"]]]},{"id":"fuerza-tres-basicos","nombre":"Fuerza en tres básicos","cat":"fuerza","nivel":"intermedio","objetivo":"fuerza","reparto":"full","semanas":8,"resumen":"Sentadilla, banca y peso muerto una vez pesados y otra ligeros, con accesorios justos.","para":"Para subir tus marcas en los tres levantamientos con tres días.","progresion":"fuerza","criterios":["faltan","cansancio"],"dias":[["Sentadilla pesada",["sentadilla-barra-alta 5 3-5 2-3 180","press-banca-pausa 3 5-7 2-3 180","remo-pendlay 3 6-8 2-3","rueda-abdominal 3 6-12"]],["Banca pesada",["press-banca 5 3-5 2-3 180","sentadilla-frontal 3 5-7 2-3 180","dominadas 3 5-8","pajaros-polea 3","frances-mancuernas 2"]],["Peso muerto pesado",["peso-muerto 4 3-5 2-3 180","press-militar-barra 3 5-7 2-3 180","press-cerrado-barra 3 6-8 2-3","remo-t-apoyo 3 8-10","curl-femoral-acostado 2"]]]},{"id":"fuerza-y-musculo-cuatro","nombre":"Fuerza y músculo en 4 días","cat":"fuerza","nivel":"intermedio","objetivo":"powerbuilding","reparto":"power","semanas":8,"resumen":"Cada día abre con un básico pesado y termina con trabajo de hipertrofia.","para":"Para quien quiere subir marcas y verse más fuerte a la vez.","progresion":"fuerza","criterios":["faltan","cansancio","cambio"],"dias":[["Banca y torso",["press-banca 4 4-6 2-3 180","remo-t 4 6-10","press-inclinado-neutro 3","laterales-polea-doble 3","extension-cabeza-polea 3"]],["Sentadilla y pierna",["sentadilla-libre-profunda 4 4-6 2-3 180","curl-femoral-sentado 4","extension-cuadriceps 3","pantorrilla-smith 4","crunch-polea 3"]],["Press militar y espalda",["press-militar-barra 4 4-6 2-3 180","dominadas-neutras 4 5-8","press-convergente 3 8-12","face-pull 3","curl-barra 3","pushdown-barra-v 3"]],["Peso muerto y pierna",["peso-muerto-hexagonal 4 4-6 2-3 180","prensa-horizontal 3 8-12","curl-femoral-acostado 2","curl-martillo-cruzado 3","press-pallof 3"]]]},{"id":"gluteo-prioritario","nombre":"Glúteo prioritario","cat":"gluteo","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":8,"prioridades":["gluteo"],"resumen":"Glúteo en tres de los cuatro días, con empuje de cadera, bisagra y abducción; el resto a mantenimiento.","para":"Para un bloque de dos meses centrado en el glúteo.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Glúteo, empuje de cadera",["hip-thrust 4 6-10","bulgara-inclinada 3","abduccion-maquina 3","curl-femoral-sentado 3","crunch-polea 3"]],["Torso A",["press-inclinado-mancuernas 4","jalon-ancho 4","laterales-mancuernas 3","curl-polea 3","pushdown-cuerda 3"]],["Glúteo, bisagra",["peso-muerto-rumano 4 6-10","patada-gluteo-polea 3","extension-cuadriceps 4","pantorrilla-pie 4"]],["Torso B y cuádriceps",["remo-polea-ancho 4","press-plano-maquina 3","pajaros-maquina 3","prensa-45 4","curl-martillo 2","frances-polea 2"]]]},{"id":"pecho-prioritario","nombre":"Pecho prioritario","cat":"pecho","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":6,"prioridades":["pecho"],"resumen":"Tres sesiones con pecho desde ángulos distintos y la espalda a la par para compensar.","para":"Para un bloque de seis semanas con el pecho por delante.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Pecho y espalda",["press-banca-inclinado 4 6-8","remo-apoyo-pecho 4","cruces-polea-baja 3","jalon-neutro 3","laterales-polea 2"]],["Pierna",["sentadilla-hack 4","rumano-mancuernas 4","extension-cuadriceps 3","pantorrilla-pie 4","crunch-polea 3"]],["Pecho y brazos",["press-plano-mancuernas 4","aperturas-peck-deck 3","curl-inclinado 4","extension-cabeza-polea 3","pajaros-polea 3"]],["Torso y pierna ligera",["jalon-pesado 4","press-declinado-maquina 3","remo-mancuerna 3","press-hombro-maquina 2","prensa-una-pierna 2","curl-femoral-acostado 2"]]]},{"id":"espalda-prioritaria","nombre":"Espalda ancha y densa","cat":"espalda","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":8,"prioridades":["dorsal"],"resumen":"Jalones para la anchura, remos para el grosor y un día extra de espalda con poca fatiga.","para":"Para quien ve su espalda por detrás del pecho.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Espalda, tracción vertical",["dominadas-neutras 4 6-10","jalon-unilateral 3","remo-maquina-apoyo 3","curl-barra-z 3","pajaros-mancuernas 2"]],["Pierna",["prensa-45 4","peso-muerto-rumano 3 6-10","extension-cuadriceps 3","curl-femoral-sentado 2","pantorrilla-prensa 4"]],["Espalda, remos",["remo-t-apoyo 4","pullover-maquina 2","press-plano-mancuernas 4","laterales-maquina 3","extension-triceps-maquina 3"]],["Torso y pierna ligera",["press-inclinado-maquina 4","jalon-supino 2","press-militar-sentado 2","sentadilla-goblet 3","curl-martillo-polea 3","crunch-maquina 3"]]]},{"id":"hombros-primer-plano","nombre":"Hombros en primer plano","cat":"hombros","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":6,"prioridades":["hombro"],"resumen":"Lateral y posterior tres veces por semana; el press se mantiene para no cargar la articulación.","para":"Para ganar anchura de hombros sin añadir más press.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Hombro y pecho",["press-militar-sentado 3","laterales-polea 3","press-inclinado-maquina 4","aperturas-maquina-inclinada 2","pushdown-cuerda 3"]],["Pierna A",["sentadilla-smith 4","curl-femoral-sentado 4","extension-cuadriceps 3","pantorrilla-pie 3"]],["Hombro posterior y espalda",["face-pull 3","jalon-ancho 4","remo-polea 3","remo-posterior-mancuerna 2","curl-bayesiano 3"]],["Pierna B",["rumano-smith 4","prensa-horizontal 4","pantorrilla-sentado 3","crunch-polea 4"]],["Hombro lateral y torso",["laterales-mancuernas 4","press-hammer 3","remo-apoyo-pecho 3","curl-martillo 3","frances-polea 3"]]]},{"id":"brazos-en-foco","nombre":"Brazos en foco","cat":"brazos","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":6,"prioridades":["biceps","triceps"],"resumen":"Bíceps y tríceps tres veces por semana, empezando la sesión cuando están frescos.","para":"Para un bloque corto en el que los brazos van primero.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Brazos y pecho",["curl-barra-z 4","frances-barra-z 4","press-inclinado-smith 4","aperturas-peck-deck 2","laterales-maquina 3"]],["Pierna",["sentadilla-hack 4","curl-femoral-acostado 4","extension-cuadriceps 3","hip-thrust-maquina 2","pantorrilla-pie 4"]],["Brazos y espalda",["curl-inclinado 3","pushdown-unilateral 3","jalon-neutro 4","remo-maquina-apoyo 4","pajaros-maquina 3"]],["Torso y pierna ligera",["press-plano-maquina 3","remo-polea 2","curl-martillo 4","extension-mancuerna 4","prensa-45 3","crunch-maquina 3"]]]},{"id":"cuarenta-y-cinco","nombre":"Sesiones de 45 minutos","cat":"tiempo","nivel":"intermedio","objetivo":"masa","reparto":"ul","semanas":8,"minutos":45,"resumen":"Cuatro días cortos: cuatro ejercicios por sesión, descansos de 90 segundos y nada de relleno.","para":"Para quien tiene poco tiempo pero puede ir cuatro días.","progresion":"doble","criterios":["sobra","cambio"],"dias":[["Torso A",["press-convergente 3 8-12 1-2 90","jalon-neutro 3 8-12 1-2 90","laterales-polea-doble 3 12-15 1-2 60","pushdown-barra-v 3 10-15 1-2 60"]],["Pierna A",["prensa-45 3 8-12 1-2 120","curl-femoral-sentado 3 10-15 1-2 60","extension-cuadriceps 3 10-15 1-2 60","pantorrilla-prensa 3 10-15 1-2 60"]],["Torso B",["remo-apoyo-pecho 3 8-12 1-2 90","press-inclinado-maquina 3 8-12 1-2 90","pajaros-maquina 3 12-15 1-2 60","curl-predicador-maquina 3 10-15 1-2 60"]],["Pierna B",["rumano-smith 3 8-12 2 120","sentadilla-smith 3 8-12 1-2 120","abduccion-maquina 2 12-15 1-2 60","crunch-maquina 3 10-15 1-2 60"]]]},{"id":"mancuernas-y-banco","nombre":"Solo mancuernas y banco","cat":"casa","nivel":"intermedio","objetivo":"masa","reparto":"casa","semanas":8,"equipo":["detalle","mancuernas","banco"],"resumen":"Cuatro días de torso y pierna con mancuernas ajustables y un banco regulable.","para":"Para un gimnasio en casa pequeño pero completo.","progresion":"doble","criterios":["faltan","cambio"],"dias":[["Torso A",["press-plano-mancuernas 4","remo-banco-inclinado 4","press-militar-sentado 3","pullover-mancuerna 2","curl-inclinado 3"]],["Pierna A",["sentadilla-mancuernas 4","rumano-mancuernas 4","subida-cajon 2","pantorrilla-mancuerna 3","rodillas-banco 3"]],["Torso B",["remo-mancuernas-inclinado 4","press-inclinado-neutro 3","aperturas-planas 3","laterales-mancuernas 4","frances-mancuernas 3","curl-concentrado 2"]],["Pierna B",["bulgara 3","curl-femoral-mancuerna 3","hip-thrust-mancuerna 3","sentadilla-ciclista 2","pantorrilla-sentado-mancuernas 3","crunch-invertido 3"]]]},{"id":"conserva-musculo","nombre":"Conserva músculo perdiendo grasa","cat":"definicion","nivel":"intermedio","objetivo":"bajar","reparto":"ul","semanas":8,"resumen":"Mantiene las cargas con menos series, para recuperarte aunque comas menos.","para":"Para una etapa de pérdida de grasa. El descenso de peso lo marca la comida, no la rutina.","progresion":"doble","criterios":["cansancio","faltan"],"dias":[["Torso A",["press-inclinado-mancuernas 3 6-10 1-2 120","remo-t-apoyo 3 6-10 1-2 120","press-plano-maquina 2 8-12 1-2 90","laterales-mancuernas 3 12-20 1-2 60","curl-barra-z 3 10-15 1-2 60"]],["Pierna A",["sentadilla-hack 3 6-10 1-2 120","curl-femoral-sentado 3 10-15 1-2 60","extension-cuadriceps 2 12-20 1-2 60","pantorrilla-pie 3 12-20 1-2 60","crunch-polea 3 12-20 1-2 60"]],["Torso B",["jalon-pesado 3 6-10 1-2 120","press-convergente 3 8-12 1-2 90","remo-polea 2 8-12 1-2 90","pajaros-maquina 3 12-20 1-2 60","pushdown-cuerda 3 12-20 1-2 60"]],["Pierna B",["rumano-mancuernas 3 8-12 2 120","prensa-45 3 8-12 1-2 120","hip-thrust-maquina 2 10-15 1-2 90","pantorrilla-sentado 3 12-20 1-2 60","press-pallof 2 10-15 1-2 60"]]]},{"id":"cuadriceps-prioritario","nombre":"Cuádriceps al frente","cat":"piernas","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":8,"prioridades":["cuadriceps"],"resumen":"Sentadilla, prensa y extensión repartidas en tres días, con el femoral cubierto.","para":"Para dar más volumen al cuádriceps sin sesiones de pierna interminables.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Cuádriceps A",["sentadilla-libre-profunda 4 6-8","prensa-45 3","curl-femoral-acostado 3","pantorrilla-pie 3"]],["Torso A",["press-plano-mancuernas 4","remo-polea 4","press-hombro-maquina 3","curl-mancuernas 3","pushdown-barra-v 3"]],["Cuádriceps B",["sentadilla-perfecta-inversa 3","extension-cuadriceps 3","rumano-mancuernas 3","pantorrilla-sentado 3","crunch-polea 3"]],["Torso B y cuádriceps ligero",["jalon-neutro 4","press-inclinado-maquina 3","laterales-polea-doble 3","extension-cuadriceps-unilateral 3","curl-martillo 2","frances-polea 2"]]]},{"id":"cadena-posterior","nombre":"Cadena posterior","cat":"piernas","nivel":"intermedio","objetivo":"masa","reparto":"especial","semanas":8,"prioridades":["femoral","gluteo"],"resumen":"Femoral y glúteo con bisagra y flexión de rodilla en días distintos para que la zona lumbar descanse.","para":"Para equilibrar unas piernas con mucho cuádriceps y poco femoral.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Bisagra",["peso-muerto-rumano 4 6-8","curl-femoral-sentado 3","abduccion-maquina 3","pantorrilla-pie 3"]],["Torso A",["press-inclinado-mancuernas 4","remo-apoyo-pecho 4","laterales-mancuernas 3","curl-bayesiano 3","pushdown-cuerda 3"]],["Flexión de rodilla y cuádriceps",["curl-femoral-acostado 4","prensa-horizontal 4","hip-thrust 3 8-12","extension-cuadriceps 3","crunch-maquina 3"]],["Torso B",["jalon-ancho 4","press-plano-maquina 4","remo-maquina-apoyo 2","pajaros-polea 3","curl-martillo 2","extension-triceps-maquina 2"]]]},{"id":"solo-maquinas","nombre":"Solo máquinas","cat":"general","nivel":"intermedio","objetivo":"salud","reparto":"full","semanas":8,"equipo":["detalle","maquina"],"resumen":"Tres días en máquinas: estable, rápido de preparar y fácil de medir.","para":"Para quien no se siente cómodo con pesos libres o entrena sin compañía.","progresion":"doble","criterios":["sobra","cambio"],"dias":[["Máquinas A",["prensa-45 3","press-convergente 3","remo-maquina-apoyo 3","curl-femoral-acostado 3","laterales-maquina 3","crunch-maquina 3"]],["Máquinas B",["sentadilla-hack 3","jalon-maquina 3","press-hombro-maquina 2","hip-thrust-maquina 3","curl-predicador-maquina 3","fondos-maquina 2"]],["Máquinas C",["press-inclinado-hammer 3","remo-t-apoyo 3","extension-cuadriceps 3","curl-femoral-sentado 3","pajaros-maquina 3","pantorrilla-pie 3"]]]},{"id":"garaje-con-barra","nombre":"Garaje con barra","cat":"casa","nivel":"intermedio","objetivo":"masa","reparto":"full","semanas":8,"equipo":["detalle","barra","banco"],"resumen":"Una barra, discos y un banco: tres días completos sin máquinas ni poleas.","para":"Para quien entrena en un garaje o en un gimnasio muy básico.","progresion":"doble","criterios":["faltan","cansancio"],"dias":[["Barra A",["sentadilla-barra-alta 4 6-8","press-banca 4 6-8","remo-barra 3 8-10","curl-barra-z 3","crunch-suelo 3"]],["Barra B",["peso-muerto-rumano 4 6-10","press-militar-barra 4 6-8","remo-seal 4 8-10","frances-barra-z 3","pantorrilla-corporal 3 12-20"]],["Barra C",["sentadilla-frontal 3 6-8","press-banca-inclinado 3 8-10","hip-thrust 3 8-12","remo-pendlay 3 6-8","curl-inverso 3","press-cerrado-barra 2 8-10"]]]},{"id":"mantenimiento-dos","nombre":"Mantenimiento en 2 días","cat":"tiempo","nivel":"intermedio","objetivo":"salud","reparto":"bajo","semanas":6,"resumen":"El mínimo razonable para conservar lo ganado en épocas de mucho trabajo o viajes.","para":"Para no perder el ritmo durante unas semanas complicadas.","progresion":"doble","criterios":["sobra","cambio"],"dias":[["Mantener A",["sentadilla-hack 3 6-10","press-plano-mancuernas 3 6-10","jalon-pesado 3 6-10","curl-femoral-sentado 2","laterales-polea-doble 2"]],["Mantener B",["peso-muerto-rumano 3 6-10","press-hombro-maquina 2 8-12","remo-t-apoyo 3 8-12","extension-cuadriceps 3","curl-polea 2","extension-cabeza-polea 2"]]]},{"id":"ppl-seis-dias","nombre":"Empuje, tirón y pierna × 2","cat":"general","nivel":"avanzado","objetivo":"masa","reparto":"ppl","semanas":8,"resumen":"Seis días con dos versiones de cada sesión: una de fuerza de base y otra de más repeticiones.","para":"Para quien lleva años entrenando y se recupera bien con seis días.","progresion":"doble","criterios":["cansancio","faltan","cambio"],"dias":[["Empuje A",["press-banca 4 5-8","press-inclinado-mancuernas 4","laterales-polea 3","extension-cabeza-polea 3"]],["Tirón A",["dominadas-lastradas 4 5-8","remo-t-apoyo 4","pajaros-maquina 4","curl-inclinado 3"]],["Pierna A",["sentadilla-libre-profunda 4 5-8","curl-femoral-sentado 4","extension-cuadriceps 3","pantorrilla-pie 4","crunch-polea 3"]],["Empuje B",["press-inclinado-smith 4 8-12","cruces-polea-alta 3","press-militar-sentado 3 8-12","laterales-maquina 4","pushdown-cuerda 4"]],["Tirón B",["remo-maquina-apoyo 4 8-12","jalon-unilateral 3","face-pull 3","curl-barra-z 3","curl-martillo-polea 3"]],["Pierna B",["peso-muerto-rumano 4 6-10","prensa-45 4 10-12","curl-femoral-acostado 2","pantorrilla-sentado 4","press-pallof 3"]]]},{"id":"pecho-espalda-brazos","nombre":"Opuestos en 6 días","cat":"brazos","nivel":"avanzado","objetivo":"masa","reparto":"arnold","semanas":8,"prioridades":["biceps","triceps"],"resumen":"Pecho con espalda, hombros con brazos y pierna aparte, dos veces por semana.","para":"Para quien quiere más frecuencia de brazos y hombros con experiencia de sobra.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Pecho y espalda A",["press-inclinado-hammer 4","jalon-pesado 4","press-plano-mancuernas 4","remo-apoyo-pecho 4"]],["Hombro y brazos A",["laterales-mancuernas 4","press-hombro-maquina 3","curl-barra-z 4","frances-barra-z 4","curl-martillo 3","pushdown-unilateral 3"]],["Pierna A",["sentadilla-hack-pendulo 4","rumano-mancuernas 4","extension-cuadriceps 3","pantorrilla-pie 4","crunch-polea 3"]],["Pecho y espalda B",["remo-unilateral-maquina 4","fondos-asistidos 3","pullover-polea 3","aperturas-peck-deck 4"]],["Hombro y brazos B",["pajaros-polea 4","laterales-polea 3","curl-bayesiano 4","extension-cabeza-polea 4","curl-inverso 2","press-cerrado-smith 3"]],["Pierna B",["prensa-horizontal 4","curl-femoral-sentado 4","hip-thrust-maquina 3","pantorrilla-sentado 4","elevacion-piernas-suelo 3"]]]},{"id":"fuerza-ondulada","nombre":"Fuerza ondulada","cat":"fuerza","nivel":"avanzado","objetivo":"fuerza","reparto":"ul","semanas":12,"resumen":"Cada levantamiento tiene un día pesado y otro de volumen dentro de la misma semana.","para":"Para quien ya domina los básicos y su progreso semanal es pequeño.","progresion":"fuerza","criterios":["faltan","cansancio"],"dias":[["Sentadilla pesada, banca de volumen",["sentadilla-barra-alta 5 3-5 2 180","press-banca 4 6-8 2 180","remo-seal 4 6-8","rueda-abdominal 3 6-12"]],["Banca pesada, peso muerto de volumen",["press-banca-pausa 5 3-5 2 180","peso-muerto-rumano 4 6-8 2 180","dominadas-lastradas 4 5-8","pajaros-polea 3","frances-mancuernas 3"]],["Peso muerto pesado, press militar",["peso-muerto 4 2-4 2 180","press-militar-barra 4 5-7 2 180","remo-t-apoyo 3 8-10","curl-martillo 3","press-pallof 3"]],["Sentadilla de volumen, banca inclinada",["sentadilla-caja 4 6-8 2 180","press-banca-inclinado 4 6-8 2 180","curl-femoral-sentado 3","press-cerrado-barra 3 6-8 2","jalon-neutro 3 8-12"]]]},{"id":"fuerza-y-musculo-cinco","nombre":"Fuerza y músculo en 5 días","cat":"fuerza","nivel":"avanzado","objetivo":"powerbuilding","reparto":"power","semanas":12,"resumen":"Tres días encabezados por un básico y dos de volumen para lo que los básicos no cubren.","para":"Para quien quiere competir consigo mismo en los básicos sin dejar la estética.","progresion":"fuerza","criterios":["faltan","cansancio","cambio"],"dias":[["Sentadilla",["sentadilla-libre-profunda 4 4-6 2 180","prensa-45 3 8-12","curl-femoral-acostado 4","pantorrilla-pie 4"]],["Banca",["press-banca 5 4-6 2 180","press-inclinado-neutro 4 8-10","remo-maquina-apoyo 4 8-10","laterales-polea 3","extension-cabeza-polea 3"]],["Peso muerto",["peso-muerto-sumo 4 3-5 2 180","jalon-pesado 4 6-10","remo-polea 3 8-12","curl-barra 3","piernas-colgado 3"]],["Volumen de torso",["press-militar-maquina 3 8-12","aperturas-peck-deck 4","dominadas-supinas 3 6-10","laterales-maquina 4","pajaros-maquina 3","pushdown-barra-v 4"]],["Volumen de pierna y brazos",["bulgara-inclinada 3 8-12","extension-cuadriceps 4","curl-femoral-sentado 3","curl-inclinado 4","frances-polea 3","pantorrilla-sentado 4"]]]},{"id":"piernas-completas","nombre":"Piernas completas","cat":"piernas","nivel":"avanzado","objetivo":"masa","reparto":"especial","semanas":8,"prioridades":["cuadriceps","femoral"],"resumen":"Tres días de pierna con objetivos distintos y dos de torso para mantener.","para":"Para un bloque de dos meses en el que las piernas mandan.","progresion":"doble","criterios":["cansancio","faltan","cambio"],"dias":[["Pierna, cuádriceps",["sentadilla-libre-profunda 4 6-10","sentadilla-hack-pendulo 3","extension-cuadriceps 4","pantorrilla-pie 4"]],["Torso A",["press-inclinado-smith 4","jalon-neutro 4","press-hombro-maquina 3","remo-polea 3","pushdown-cuerda 3"]],["Pierna, femoral y glúteo",["peso-muerto-rumano 4 6-10","curl-femoral-sentado 4","hip-thrust 3 8-12","crunch-polea 4"]],["Torso B",["press-plano-mancuernas 4","remo-apoyo-pecho 4","laterales-mancuernas 4","curl-barra-z 4","frances-barra-z 3"]],["Pierna mixta",["prensa-45 4 10-15","curl-femoral-acostado 4","sentadilla-ciclista 3","pantorrilla-sentado 4"]]]},{"id":"espalda-avanzada","nombre":"Espalda, tres ángulos","cat":"espalda","nivel":"avanzado","objetivo":"classic","reparto":"especial","semanas":8,"prioridades":["dorsal"],"resumen":"Anchura, grosor y un tercer día con ejercicios de poca fatiga lumbar.","para":"Para quien ya tiene base y quiere que la espalda destaque.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Anchura",["dominadas-lastradas 4 6-8","jalon-neutro 3","pullover-polea 2","curl-inclinado 4"]],["Pecho y hombro",["press-inclinado-mancuernas 4","press-convergente 4","laterales-polea 4","press-militar-smith 3","pushdown-cuerda 4"]],["Pierna A",["sentadilla-hack 4","rumano-mancuernas 4","extension-cuadriceps 3","pantorrilla-pie 4","crunch-polea 3"]],["Grosor",["remo-pendlay 4 6-8","remo-unilateral-maquina 3","pajaros-maquina 4","curl-martillo-polea 3","aperturas-peck-deck 3"]],["Pierna B y espalda ligera",["prensa-horizontal 4","curl-femoral-sentado 4","jalon-unilateral 3","laterales-maquina 3","extension-cabeza-polea 3","pantorrilla-sentado 4"]]]},{"id":"torso-en-v","nombre":"Torso en V","cat":"hombros","nivel":"avanzado","objetivo":"mens","reparto":"ul_ppl","semanas":8,"prioridades":["hombro","dorsal"],"resumen":"Hombro lateral y dorsal en primer lugar; la pierna, un día completo de mantenimiento.","para":"Para dar prioridad a la silueta del torso manteniendo la pierna.","progresion":"doble","criterios":["cansancio","cambio"],"dias":[["Hombro y pecho",["laterales-polea 4","press-inclinado-smith 4","press-hombro-maquina 3","cruces-polea-baja 3","pushdown-barra-v 3"]],["Espalda A",["jalon-ancho 4","remo-apoyo-pecho 4","pullover-maquina 3","curl-barra-z 4"]],["Pierna",["sentadilla-hack 4","curl-femoral-sentado 4","extension-cuadriceps 3","rumano-mancuernas 2","pantorrilla-prensa 4"]],["Hombro posterior y pecho",["pajaros-polea 4","laterales-mancuernas 4","press-plano-maquina 4","frances-polea 4","elevacion-piernas-suelo 3"]],["Espalda B",["dominadas-neutras 4 6-10","remo-polea-unilateral 4","face-pull 3","curl-bayesiano 4","crunch-maquina 3"]]]},{"id":"poco-volumen","nombre":"Pocas series, bien hechas","cat":"tiempo","nivel":"avanzado","objetivo":"masa","reparto":"bajo","semanas":6,"resumen":"Tres días con dos o tres series por ejercicio, más cerca del límite en los ejercicios seguros.","para":"Para quien se recupera mal con mucho volumen o quiere sesiones cortas sin perder intensidad.","progresion":"doble","criterios":["cansancio","sobra"],"dias":[["Empuje y cuádriceps",["press-inclinado-maquina 3 6-10 1","prensa-45 3 8-12 1","press-hombro-maquina 2 8-12 1","extension-cuadriceps 2 10-15 0-1","extension-triceps-maquina 3 10-15 0-1"]],["Tirón y femoral",["jalon-pesado 3 6-10 1","remo-t-apoyo 3 8-12 1","curl-femoral-sentado 3 8-12 0-1","pajaros-maquina 3 10-15 0-1","curl-predicador-maquina 3 8-12 0-1"]],["Completo",["sentadilla-hack 3 6-10 1-2","press-hammer 3 8-12 1","jalon-unilateral 2 10-12 1","rumano-smith 2 8-10 2","laterales-maquina 3 12-15 0-1","pantorrilla-pie 3 10-15 0-1"]]]}]});
  const { MUS_KEYS, MUS_LABEL } = MOTOR, e1rm = MOTOR.e1rm, groupsOf = MOTOR.gruposDe;
  const hoyISO = () => { const d = new Date(), p = n => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); };
  const kgTxt = n => String(Math.round(n*100)/100).replace('.',',');

  // ----- método clásico y planes nuevos -----
  // Clásico: 6 semanas con series extra, variantes, técnicas y finishers por calendario. Quien ya entrenaba así lo conserva;
  // en lo nuevo nada cambia por calendario: cargas, volumen y descarga se proponen con lo que anotas y tú decides.
  const conSeries = () => Object.values(S.prog).some(w => w && Object.keys(w).some(k => { const v = w[k]; return +k.split('|')[1] < 90 && v && (v.ok || v.kg || v.r); }));
  const planNuevo = () => !!CUSTOM && CUSTOM.v === 2;
  const clasico = () => !planNuevo() && ('metodo' in S.over ? !!S.over['metodo'].c : conSeries());
  function ponerSemanas(){
    const per = planNuevo() ? CUSTOM.per || {} : S.over['metodo'] || {};
    SEM = clasico() ? SEM_BASE : GEN.semanas(per.n || 6, !!per.suave);
    if (S.week > SEM.length) S.week = SEM.length;
  }
  const isDeload = w => { const o = S.over['desc|'+w]; return o ? !!o.a : /descarga/i.test((SEM[w-1] || [])[1] || ''); };
  const setsFor = (w, s) => isDeload(w) ? Math.max(1, Math.ceil(s/2)) : s;
  // Cómo cambia cada ejercicio con la semana: reps, variante, serie extra y ejercicio añadido
  const VAR_WHY = {
    'Sentadilla hack o péndulo':['Sentadilla perfecta inversa: de cara a la máquina, la rodilla avanza más.','Carga el vasto medial y cambia la curva de resistencia.'],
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
  const BLOQUE_NUEVO = { name:'mismos ejercicios', off:0, swap:false, txt:'Se mantienen los ejercicios para poder comparar tu progreso de un bloque a otro.' };
  const blockDef = (n) => clasico() ? BLOQUES[((n || blockNum()) - 1) % BLOQUES.length] : BLOQUE_NUEVO;
  const memReady = {};   // sin autorización, lo que marques al llegar solo dura esta visita
  const readyOf = (w, dn) => (RECUP ? S.over : memReady)['ready|'+w+'|'+dn] || '';
  const shiftReps = (r, off) => off ? r.replace(/\d+/g, m => String(Math.max(3, parseInt(m,10)+off))) : r;
  function rirFor(w, base, heavy){
    if (isDeload(w)) return '3–4';
    const [lo, hi] = rirRange(base), add = [2, 1, 0, 0, heavy ? 0 : -1][w-1] || 0;
    const a = Math.max(heavy ? 1 : 0, lo + add), b = Math.max(a, hi + add);
    return a === b ? String(a) : a + '–' + b;
  }
  // Series del plan de ejemplo por encima del máximo semanal orientativo: solo cambian fuera del método clásico
  const AJUSTE_BASE = { '1|3':3, '3|3':2, '4|3':3, '6|2':2 };
  // Dorsal: de 23 series a 18, el máximo orientativo de nivel intermedio. Quien ya usaba el plan conserva sus series y decide con un botón (d:1).
  const AJUSTE_DORSAL = { '3|0':3, '3|2':2, '3|3':2, '6|0':3, '6|2':2 };
  const dorsalLigero = () => !CUSTOM && !clasico() && (!('metodo' in S.over) || !!S.over['metodo'].d);
  const ajusteBase = (d, i) => CUSTOM || clasico() ? 0 : dorsalLigero() && AJUSTE_DORSAL[d+'|'+i] || AJUSTE_BASE[d+'|'+i] || 0;
  /** Ejercicios de una sesión tal y como tocan esta semana, con los cambios que la persona aceptó solo para ese día. */
  function exFor(w, d){ return conSesion(w, d, clasico() ? exClasico(w, d) : exNuevo(w, d)); }
  function conSesion(w, d, lista){
    const t = S.over['ses|'+w+'|'+d.n]; if (!t) return lista;
    return lista.filter(x => !(t.n && t.n[x.i] === 0)).map(x => {
      if (t.n && t.n[x.i] > 0) x = Object.assign({}, x, { n: Math.min(x.n, t.n[x.i]), tag: x.tag || 'Solo hoy' });
      if (t.r && t.r[x.i] > 0) x = Object.assign({}, x, { rest: t.r[x.i] + ' s' });
      const otro = t.sub && t.sub[x.i]; if (!otro) return x;
      const e = MOTOR.ejercicio(otro), f = GEN.ficha(e.id) || {};
      return Object.assign({}, x, { id: e.id, name: e.nombre, mus: e.musculo || x.mus, tec: f.instrucciones || x.tec, alt: x.name, tag: 'Solo hoy', vr: null });
    });
  }
  function exNuevo(w, d){
    const deload = isDeload(w), fase = deload ? 'D' : (SEM[w-1] || [])[4] || 'P', tired = readyOf(w, d.n) === 'mal' && !deload;
    return d.ex.map((x, i) => {
      let [name, mus, series, reps, rir, tempo, rest, tec, alt] = x, tag = '', note = '';
      const ov = S.over[d.n+'|'+i] || {}, base = ajusteBase(d.n, i); if (base) series = base;
      if (ov.swap && alt && alt !== '—') { [name, alt] = [alt, name]; tag = 'Alternativa'; }
      if (ov.nombre) { alt = name; name = ov.nombre; tag = 'Sustituido'; mus = MOTOR.ejercicio(name).musculo || mus; }
      if (tag) { const f = GEN.ficha(MOTOR.ejercicio(name).id); if (f) tec = f.instrucciones; }
      const q = GEN.enSemana(fase, +ov.n || +series, rir); let n = ov.n && fase !== 'D' ? +ov.n : q.series; rir = q.rir;
      if (fase === 'A') note = n < series ? 'Adaptación: una serie menos y más margen para encontrar tu peso.' : 'Adaptación: más margen para encontrar tu peso.';
      if (tired) { n = Math.max(2, n - 1); const [a, b] = rirRange(rir); rir = a === b ? String(a+1) : (a+1)+'–'+(b+1); note = 'Hoy llegas cansado: una serie menos y una repetición más en reserva.'; }
      return { i, id: MOTOR.ejercicio(name).id, name, mus, n, reps: ov.reps || reps, rir, tempo, rest, tec, alt, tag, note, vr: null };
    });
  }
  function exClasico(w, d){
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
  const mia = (v, x) => !v || !v.ej || MOTOR.canon(v.ej) === x.id;
  const dato = (w, d, x, j) => { const v = wk(w)[key(d, x.i, j)]; return v && mia(v, x) ? v : {}; };
  function huecos(w){
    const porHueco = {}, out = [];
    Object.keys(S.prog['w'+w] || {}).forEach(k => { const [d,i] = k.split('|').map(Number); if (i >= 90 || !S.prog['w'+w][k]) return; (porHueco[d+'|'+i] = porHueco[d+'|'+i] || []).push(k); });
    PLAN.forEach(d => { let xs = null; Object.keys(porHueco).forEach(h => { const [dn,i] = h.split('|').map(Number); if (dn !== d.n) return; xs = xs || exFor(w, d); const x = xs.find(y => y.i === i); if (!x) return;
      out.push({ w, d: dn, i, b: blockNum(), nombre: x.name, musculo: x.mus, reps: x.reps, rir: x.rir, n: x.n, descarga: isDeload(w), cansado: RECUP && readyOf(w, dn) === 'mal',
        sets: porHueco[h].sort((a, b) => +a.split('|')[2] - +b.split('|')[2]).map(k => S.prog['w'+w][k]) }); }); });
    return out;
  }
  const vivas = () => MOTOR.entradas(SEM.reduce((a, [w]) => a.concat(huecos(w)), []));
  // Historial completo = lo archivado + lo que hay ahora en el registro. Se recalcula tras cada cambio.
  let HC = null;
  const histTodo = () => HC || (HC = Object.assign({}, S.hist, vivas()));
  // Índice por ejercicio de ese mismo historial: se rehace solo cuando HC es otro objeto. Con años de registro, filtrar cada vez era lo más lento al abrir.
  let HI = null, HIde = null;
  const porEj = id => { const h = histTodo(); if (HIde !== h) { HI = new Map(); Object.values(h).forEach(e => { const l = HI.get(e.ej); if (l) l.push(e); else HI.set(e.ej, [e]); }); HIde = h; } return (HI.get(id) || []).slice(); };
  /** Ejercicios que ahora están en el catálogo: sus sesiones pasan al identificador estable sin perder nada. */
  let histVisto = -1;
  function histCanon(){
    const claves = Object.keys(S.hist); if (claves.length === histVisto) return; const cambios = {};
    claves.forEach(k => { const e = S.hist[k], id = e && MOTOR.canon(e.ej); if (!e || id === e.ej) return;
      const nueva = id + k.slice(k.indexOf('|')), y = Object.assign({}, e, { ej: id });
      if (!S.hist[nueva]) { S.hist[nueva] = y; cambios[nueva] = y; } delete S.hist[k]; cambios[k] = null; });
    histVisto = Object.keys(S.hist).length; histPoner(cambios);
  }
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
    if (!planNuevo() && !('metodo' in S.over)) { S.over['metodo'] = clasico() ? { c: 1 } : { c: 0, d: 1 }; persistPlan(); }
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
    for (let w = 1; w <= SEM.length; w++) {
      const x = exFor(w, d).find(y => y.i === i), sem = S.prog['w'+w]; if (!x || !sem) continue;
      let cambio = false;
      Object.keys(sem).forEach(k => { const [dn, q] = k.split('|').map(Number); if (dn === d.n && q === i && sem[k] && !sem[k].ej) { sem[k] = Object.assign({}, sem[k], { ej: x.id }); cambio = true; } });
      if (cambio) { HC = null; persist(w); }
    }
  }
  const conservar = over => Object.keys(over).filter(k => ['motor','meta','aviso','perfil','metodo','lugares','inicio'].includes(k) || /^(rec|dolor|metaf)\|/.test(k)).reduce((o, k) => { o[k] = over[k]; return o; }, {});

  function setPlan(c){ CUSTOM = c && c.dias && c.dias.length ? c : null; PLAN = CUSTOM ? SEGURIDAD.todo(CUSTOM.dias) : BASE_PLAN; if (S.day > PLAN.length) S.day = 1; ponerSemanas(); }
  // ---------- guardado en el servidor (solo app PHP; build.py lo inserta en app.js) ----------
  // Se envían SOLO los cambios. Lo pendiente se guarda en el dispositivo y se reintenta hasta que llega.
  const UID = window.FORJA_UID || 'x', PKEY = 'rir-pend-' + UID;
  const copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const vacio = () => ({ gen: null, reset: null, w: {}, over: {}, body: {}, hist: {}, nom: {}, bloque: null, lleno: {}, base: {}, llenoBody: {}, maxBody: 0 });
  // Claves de «over» que el servidor combina entre dispositivos (la misma lista que src/progreso.php)
  const fusionable = k => /^(nota\|.*|\d{1,2}\|\d{1,2}|motor|meta|aviso|perfil|metodo|lugares|inicio|desc\|\d{1,2}|(ses|orden)\|[\d|]{1,5}|metaf\|[a-z0-9-]+|dec\|[a-z0-9-]+)$/.test(k);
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
      S.prog = prog; S.over = copy(p0.over) || {}; if (Array.isArray(S.over)) S.over = {}; S.body = Array.isArray(p0.body) ? p0.body : []; if (pos) { S.week = pos.week || 1; S.day = pos.day || 1; pos = null; } setPlan(p0.custom);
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
  // Semana y día en los que estabas. Se aplican al tener el plan: hasta entonces no se sabe cuántas semanas dura el bloque
  let pos = null;
  async function initStore(){
    try { pos = JSON.parse(localStorage.getItem('forja-pos') || 'null'); if (pos) { S.week = pos.week || 1; S.day = pos.day || 1; } } catch(e){}
    aplicarHist(); if (hayPendiente()) aplicarPendiente();
    renderAll(); pintarRec();
    window.addEventListener('online', () => programar(0));
    // La sesión se cerró en otra pestaña: no se vuelve a escribir nada de esa cuenta en el dispositivo
    window.addEventListener('storage', e => {
      if (e.key !== 'rir-salio' || !String(e.newValue).startsWith(UID + ':')) return;
      salido = true; clearTimeout(timer); pend = vacio();
      try { localStorage.removeItem(PKEY); localStorage.removeItem('rir-descartado-' + UID); localStorage.removeItem(CKEY); MODB.salir(); } catch(x){}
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
  // ---------- módulos en la app con cuenta: cola propia de cambios (api/modulos.php). Lo que no llega queda en el dispositivo y se reintenta ----------
  const MQKEY = 'rir-modpend-' + UID;
  const MODB = (() => {
    let Q = {}; try { Q = JSON.parse(localStorage.getItem(MQKEY) || '{}') || {}; } catch (e) {}
    const q = m => Q[m] = Q[m] || { marca: null, c: {} }, lleno = {}, ocupado = {}, reloj = {}, fallo = {}, tope = {};
    const hay = m => Object.keys(q(m).c).length > 0;
    const anota = () => { if (salido) return; try { if (Object.keys(MOD).some(hay)) localStorage.setItem(MQKEY, JSON.stringify(Q)); else localStorage.removeItem(MQKEY); } catch (e) {} };
    const pide = async url => { const r = await fetch('api/modulos.php?' + url, { headers: { Accept: 'application/json' }, cache: 'no-store' }); if (r.status === 401) { location.href = 'entrar.php'; throw new Error(401); } if (!r.ok) throw new Error(r.status); return r.json(); };
    async function rango(m, desde, hasta){ const R = {}; let d = desde, p, uno; do { p = await pide('m=' + m + '&desde=' + encodeURIComponent(d) + (hasta ? '&hasta=' + encodeURIComponent(hasta) : '')); uno = uno || p; Object.assign(R, Array.isArray(p.registros) ? {} : p.registros); d = p.sigue; } while (d); return [R, uno]; }
    const encima = m => { const c = q(m).c; for (const k in c) if (c[k].v === null) delete MOD[m].R[k]; else MOD[m].R[k] = copy(c[k].v); };
    const luego = (m, ms) => { clearTimeout(reloj[m]); reloj[m] = setTimeout(() => envia(m), ms); };
    function texto(m){ const n = Object.keys(q(m).c).length; MOD[m].aviso = lleno[m] && Object.keys(lleno[m]).length ? 'Llegaste al límite de ' + tope[m] + ' registros. Lo nuevo sigue en este dispositivo: borra algo antiguo para que quepa.' : fallo[m] && n ? 'Sin conexión: ' + plural(n, 'cambio espera', 'cambios esperan') + ' en este dispositivo y se enviará solo.' : MOD[m].aviso2 || ''; }
    async function envia(m, extra){
      if (salido || !MOD[m].si || q(m).marca === null) return; if (ocupado[m]) { ocupado[m] = 2; return; }
      lleno[m] = lleno[m] || {}; const c = q(m).c, manda = {}; let tam = 0; for (const k of Object.keys(c)) { if (lleno[m][k]) continue; const t = JSON.stringify(c[k]).length; if (Object.keys(manda).length >= 100 || (tam += t) > 300000) break; manda[k] = copy(c[k]); }
      if (!Object.keys(manda).length) return; ocupado[m] = 1; setSave('Guardando…', false); let sigue = false;
      try {
        const r = await fetch('api/modulos.php', Object.assign({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': window.FORJA_CSRF }, body: JSON.stringify({ m, marca: q(m).marca, cambios: manda }) }, extra || {}));
        if (r.status === 401) { location.href = 'entrar.php'; return; } const d = await r.json().catch(() => ({}));
        if (r.status === 409 || d.sin_permiso) { q(m).c = {}; anota(); ocupado[m] = 0; await modCargar(m); setSave(d.error || 'Se cargó la versión actual.', false); return; }
        if (!r.ok) throw new Error(r.status);
        fallo[m] = 0; tope[m] = d.max; const act = d.actuales || {}, no = new Set(d.sin_sitio || []); MOD[m].aviso2 = (d.invalidas || []).length ? 'Un dato no se pudo guardar porque no era válido.' : '';
        for (const k in manda) { if (no.has(k)) { lleno[m][k] = 1; continue; } if (!c[k]) continue; if (igual(c[k].v, manda[k].v)) { delete c[k]; if (act[k]) MOD[m].R[k] = act[k]; else if ((d.invalidas || []).includes(k)) delete MOD[m].R[k]; } else c[k].b = act[k] || manda[k].v; }
        if (Object.keys(manda).some(k => manda[k].v === null)) lleno[m] = {};   // se liberó sitio
        anota(); texto(m); sigue = Object.keys(c).some(k => !lleno[m][k]); if (!sigue && !hayPendiente()) setSave('Guardado en tu cuenta', true); modPintar(m);
      } catch (e) { fallo[m] = (fallo[m] || 0) + 1; texto(m); setSave('Sin conexión: lo que anotes se guarda en este dispositivo y se enviará solo.', false); modPintar(m); luego(m, Math.min(60000, 2000 * 2 ** Math.min(fallo[m], 5))); }
      finally { const otra = ocupado[m] === 2; ocupado[m] = 0; if (otra || sigue) luego(m, 50); }
    }
    window.addEventListener('online', () => Object.keys(MOD).forEach(m => { if (!MOD[m].listo) modCargar(m); else if (hay(m)) luego(m, 0); }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Object.keys(MOD).forEach(m => { if (hay(m)) envia(m, { keepalive: true }); }); });
    return {
      async cargar(m){
        const x = MOD[m]; if (window.FORJA_MODULOS && !window.FORJA_MODULOS[m] && !x.pedido) { x.si = false; x.R = {}; if (hay(m)) { q(m).c = {}; anota(); } return; }
        const corte = m === 'nutri' ? NUT.masDias(hoyISO(), -62) : '', partes = m === 'nutri' ? [['', 'd|'], ['d|' + corte, 'd}'], ['d}', '']] : [['', '']], R = {}; let uno;
        for (const [a, b] of partes) { const [r, p] = await rango(m, a, b); uno = uno || p; if (!p.permitido) { x.si = false; x.R = {}; q(m).c = {}; anota(); return; } Object.assign(R, r); }
        if (q(m).marca !== null && q(m).marca !== uno.borrado) q(m).c = {};   // se borró desde otro dispositivo: lo pendiente también
        q(m).marca = uno.borrado; tope[m] = uno.max; lleno[m] = {}; x.si = true; x.R = R; x.desde = corte; encima(m); anota(); texto(m); if (hay(m)) luego(m, 0);
      },
      async atras(m, f){ const [R] = await rango(m, 'd|' + f, 'd|' + MOD[m].desde); MOD[m].R = Object.assign(R, MOD[m].R); encima(m); },
      guardar(m, c){ const p = q(m).c; for (const k in c) { p[k] = { v: copy(c[k].v), b: p[k] ? p[k].b : copy(c[k].b) }; if (lleno[m]) delete lleno[m][k]; } anota(); texto(m); setSave('Guardando…', false); luego(m, 700); },
      async permitir(m){ const r = await fetch('api/modulos.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': window.FORJA_CSRF }, body: JSON.stringify({ m, accion: 'permitir', acepto: true }) }); if (!r.ok) throw new Error(r.status); MOD[m].pedido = true; },
      salir(){ Q = {}; try { localStorage.removeItem(MQKEY); } catch (e) {} }
    };
  })();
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
  /** Duración estimada con las series que tocan esa semana. */
  const durDe = (w, d) => '≈ ' + GEN.minutosDe(exFor(w, d).map(x => ({ id: x.id, series: x.n, reps: x.reps, seg: parseRest(x.rest) }))) + ' min';
  /** Días de la semana en el orden en que tocan. Si se reorganizó, los que se dejaron pasar no cuentan como pendientes. */
  function diasEnOrden(w){ const o = S.over['orden|'+w]; if (!o) return PLAN; const de = n => PLAN.find(d => d.n === n);
    return (o.o || []).map(de).concat(PLAN.filter(d => !(o.o || []).includes(d.n) && !(o.f || []).includes(d.n))).filter(Boolean); }
  function nextDay(w){ for (const d of diasEnOrden(w)) { const s = dayStats(w, d.n); if (s.tot && s.done < s.tot) return d; } return null; }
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
    for (let q = w+1; q <= SEM.length; q++) Object.keys(MOTOR.entradas(huecos(q))).forEach(k => despues.add(k));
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
    if (hn) { hn.replaceChildren(); if (nd) { const ds = dayStats(S.week, nd.n); hn.append(el('span',null,ds.done ? 'Sesión a medias' : 'Hoy toca'), el('b',null,'Día '+nd.n+' · '+nd.t), el('span',null,(ds.tot-ds.done)+' series · '+nd.dur)); } else hn.append(el('span',null,'Semana '+S.week), el('b',null,'Semana completa'), el('span',null, S.week < SEM.length ? 'Pasa a la semana '+(S.week+1)+' cuando quieras' : 'Terminaste las '+SEM.length+' semanas')); }
    const ct = $('#ctaToday'); if (ct) ct.textContent = nd ? (dayStats(S.week, nd.n).done ? 'Seguir con el día '+nd.n : 'Entrenar hoy: día '+nd.n) : 'Ver el plan';
  }
  { const ct = $('#ctaToday'); if (ct) ct.addEventListener('click', () => { const nd = nextDay(S.week); if (nd && nd.n !== S.day) { S.day = nd.n; persistState(); renderDays(); renderSession(); } }); }

  /** Trabajo opcional del final. El FST-7 va aparte: son cuatro series más y no es para todo el mundo. */
  function finisher(w, d){
    const clas = clasico(), f = el(clas ? 'div' : 'details', 'fin' + (clas ? '' : ' fin-op')); f.append(el(clas ? 'b' : 'summary', null, clas ? 'Finisher' : 'Finisher opcional'));
    if (isDeload(w)) { f.append(el('p', null, 'Semana de descarga: hoy no hay finisher.')); return f; }
    f.append(el('p', null, (clas && w === 1 ? 'Semana 1: sin finisher. Empieza en la semana 2. ' : '') + d.fin));
    if (d.fst) { const x = el('details', 'fst'); x.append(el('summary', null, 'Versión FST-7 (avanzada)'), el('p', null, d.fst + ' Son 4 series más para ese músculo: hazla solo si tienes experiencia, te recuperas bien y no te molesta nada.')); f.append(x); }
    f.append(el('p', 'tnote', 'No está incluido en tus series de la semana: si lo haces, súmalas. Mejor sin él si estás empezando o te cuesta recuperarte.'));
    return f;
  }
  // ---------- render: plan ----------
  const WEEK_GUIDE = [
    ['Usa esta semana para encontrar el peso de cada ejercicio: termina cada serie sabiendo que te quedaban 2–3.','Anota peso y repeticiones de todo: es la marca que vas a superar.','Si un ejercicio te molesta, cámbialo ahora por su alternativa y mantenlo todo el bloque.'],
    ['Mismo peso que la semana 1 con una repetición más, o el mismo número de reps con un poco más de peso.','Entran los finishers: hazlos con 30–45 s de descanso, sin llegar al fallo.','Cuida el sueño: a partir de aquí la fatiga se acumula.'],
    ['Doble progresión: cuando llegues al tope del rango en todas las series, sube 2,5–5 %.','Las técnicas de intensidad van solo en la última serie del ejercicio marcado.','Si una marca baja dos semanas seguidas, revisa sueño y comida antes de forzar.'],
    ['Una serie más en el primer ejercicio de cada músculo: es la semana de más trabajo útil.','Los accesorios cambian por su variante para dar un estímulo nuevo.','Come en ligero superávit; si el rendimiento cae mucho, quita la serie extra.'],
    ['Pico de esfuerzo: aislamientos al fallo técnico; compuestos siguen a RIR 1–2.','Los días prioritarios suman un ejercicio extra; la última serie del día lleva drop set.','Es normal terminar la semana cansado: la descarga viene justo después.'],
    ['La mitad de las series y RIR 3–4: el músculo crece mientras se recupera.','Mantén el peso o bájalo un 10 %; nada de técnicas ni finishers.','Al terminar, empieza el bloque siguiente: cambia el rango de repeticiones y te propone el peso de cada ejercicio a partir de tus mejores series.']
  ];
  const GUIA_NUEVA = {
    A:['Busca el peso de cada ejercicio: termina cada serie con 2–4 repeticiones de sobra.','Anota kilos y repeticiones: es lo que la app compara después.','Si un ejercicio te molesta, cámbialo por otro que no moleste nada.'],
    P:['Primero suma repeticiones; al llegar al tope del rango en todas las series, la app te propone subir el peso.','No hace falta subir cada semana: mantener también cuenta.','Si una marca baja dos sesiones seguidas, mira sueño y comida antes de forzar.'],
    M:['Repite los pesos de la semana pasada con mejor técnica.','Es buena semana para revisar el recorrido y las pausas.'],
    R:['Semana normal. Mira «Progreso»: si hay señales de fatiga verás la propuesta de descarga; si no, sigue igual.','Al terminar puedes empezar otro bloque con los mismos ejercicios y comparar.'],
    D:['La mitad de las series y RIR 3–4.','Mantén el peso o bájalo un poco. Sin técnicas avanzadas.']
  };
  function ponerDescarga(w, si){ S.over['desc|'+w] = { a: si ? 1 : 0 }; persistPlan(); renderAll(); }
  function renderWeeks(){
    const box = $('#weeks'); box.replaceChildren(); box.dataset.n = SEM.length;
    SEM.forEach(([n, fase0]) => {
      const fase = isDeload(n) ? 'Descarga' : /descarga/i.test(fase0) ? 'Normal' : fase0;
      const b = el('button','wk'); b.type='button'; b.setAttribute('aria-pressed', String(n===S.week));
      if (isDeload(n)) b.classList.add('deload');
      b.append(el('b',null,'S'+n), el('small',null,fase));
      const s = weekStats(n), bar = el('span','bar'); bar.style.width = (s.tot? s.done/s.tot*100:0)+'%'; b.append(bar);
      b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); });
      box.append(b);
    });
    const ph = $('#phase'); ph.replaceChildren();
    const n = S.week, nuevo = !clasico(), clave = isDeload(n) ? 'D' : SEM[n-1][4] || 'P', [fase, det] = nuevo && clave === 'D' ? GEN.REGLAS.fases.D : [SEM[n-1][1], SEM[n-1][2]];
    const t = el('span','tag','Semana '+n+': '+fase); const p = el('p',null,det); p.style.fontSize='14px';
    const bk = el('div','blk-line'); bk.append(el('b',null,'Bloque '+blockNum()+' · '+blockDef().name), el('span',null,blockDef().txt));
    ph.append(bk, t, p);
    { // cifras de la semana y curva del bloque
      const tots = SEM.map(([k]) => weekStats(k).tot), cur = tots[n-1], prev = n > 1 ? tots[n-2] : null, dl = isDeload(n);
      const facts = el('dl','wk-facts');
      const fact = (k, v, sub) => { const d = el('div'); d.append(el('dt',null,k), el('dd',null,v)); if (sub) d.append(el('dd','sub',sub)); facts.append(d); };
      fact('Series de la semana', String(cur), prev === null ? 'Punto de partida' : (cur - prev === 0 ? 'Igual que la semana '+(n-1) : (cur > prev ? '+' : '−')+Math.abs(cur - prev)+' frente a la semana '+(n-1)));
      if (nuevo) {
        const minutos = PLAN.map(d => GEN.minutosDe(exFor(n, d).map(x => ({ id: x.id, series: x.n, reps: x.reps, seg: parseRest(x.rest) })))), media = Math.round(minutos.reduce((a, b) => a + b, 0) / (minutos.length || 1));
        fact('Margen', clave === 'D' ? 'RIR 3–4' : clave === 'A' ? 'RIR +1' : 'RIR del plan', clave === 'P' ? 'El de cada ejercicio' : clave === 'M' ? 'Sin buscar marcas' : clave === 'A' ? 'Una repetición más de sobra' : '');
        fact('Peso', clave === 'D' ? 'Igual o menos' : clave === 'A' ? 'Por encontrar' : 'Según tus series', 'Nunca sube solo');
        fact('Por sesión', '≈ '+media+' min', 'Estimado');
      } else {
      fact('RIR en compuestos', rirFor(n, '1–2', true), dl ? 'Muy lejos del fallo' : n < 3 ? 'Con margen' : 'Cerca, nunca al fallo');
      fact('RIR en aislamientos', rirFor(n, '0–1', false), n === 5 ? 'Al fallo técnico' : '');
      fact('Repeticiones', REPS_OFF[n-1] > 0 ? '+'+REPS_OFF[n-1]+' sobre el rango' : REPS_OFF[n-1] < 0 ? REPS_OFF[n-1]+' (más carga)' : 'Rango base', REPS_OFF[n-1] < 0 ? 'Con más peso solo si completaste el rango' : '');
      fact('Técnicas y finishers', n === 1 || dl ? 'No' : 'Sí', n === 1 || dl ? 'Solo series rectas' : 'Técnica en la última serie');
      }
      const curve = el('div','wk-curve'); curve.style.gridTemplateColumns = 'repeat('+tots.length+',minmax(0,1fr))'; curve.setAttribute('role','img'); curve.setAttribute('aria-label','Series por semana: '+tots.map((v, i) => 'semana '+(i+1)+' '+v).join(', '));
      const mx = Math.max(...tots, 1);
      tots.forEach((v, i) => { const c = el('div','wc'); if (i === n-1) c.classList.add('on'); if (isDeload(i+1)) c.classList.add('dl'); const bar = el('i'); bar.style.height = Math.round(Math.max(6, v/mx*80))+'px'; c.append(el('b',null,String(v)), bar, el('span',null,'S'+(i+1))); curve.append(c); });
      const g = el('ul','wk-guide'); (nuevo ? GUIA_NUEVA[clave] : WEEK_GUIDE[n-1] || []).forEach(x => g.append(el('li',null,x)));
      ph.append(facts, curve, g);
      const cambio = isDeload(n) ? boton('Hacer una semana normal', 'link', () => ponerDescarga(n, false)) : boton('Hacerla de descarga', 'link', () => ponerDescarga(n, true));
      const elegir = el('div','wk-elige'); elegir.append(el('span',null, isDeload(n) ? (nuevo ? 'Esta semana es de descarga porque lo elegiste.' : 'La descarga es opcional: si te encuentras bien, puedes entrenar normal.') : 'La descarga no va por calendario: decide según cómo te recuperas.'), cambio);
      if (nuevo) elegir.append(selDuracion());
      ph.append(elegir);
      if (n === SEM.length) {
        const nb = blockDef(blockNum() + 1), box = el('div','blk-next');
        box.append(el('b',null,'Siguiente: bloque '+(blockNum()+1)+' · '+nb.name), el('p',null,nb.txt+' Guardamos tu mejor serie de cada ejercicio para proponerte el peso de la semana 1; el registro de este bloque se vacía.'));
        const go = el('button','btn gold','Empezar el bloque '+(blockNum()+1)); go.type = 'button';
        go.addEventListener('click', () => { if (go.dataset.sure !== '1') { go.dataset.sure = '1'; go.textContent = 'Pulsa otra vez para confirmar'; return; } startBlock(); });
        box.append(go); ph.append(box);
      }
    }
    if (CUSTOM) { const bar = el('div','mine'); bar.append(el('b',null,'Tu rutina: '+CUSTOM.nombre)); const rb = el('button','link','Volver al plan original'); rb.type='button'; rb.addEventListener('click', () => { histArchivar(); setPlan(null); S.over = conservar(S.over); S.prog = {}; S.week = 1; S.day = 1; ponerSemanas(); persistAllClear(); persistState(); renderAll(); }); bar.append(rb); ph.append(bar); }
    if (isDeload(S.week)) { const q = el('p','mut','Las series ya están reducidas a la mitad en esta semana.'); q.style.fontSize='13px'; ph.append(q); }
  }
  /** Duración del bloque: 4, 6, 8 o 12 semanas. No se puede acortar por debajo de lo que ya entrenaste. */
  function selDuracion(){
    const l = el('label','campo wk-dur'), s = el('select'), hecho = Math.max(0, ...SEM.map(([w]) => weekStats(w).done ? w : 0)); l.append(el('span',null,'Duración del bloque'), s);
    Object.keys(GEN.REGLAS.periodos).forEach(k => { const o = el('option',null,k+' semanas'); o.value = k; o.selected = +k === SEM.length; o.disabled = +k < hecho; s.append(o); });
    s.addEventListener('change', () => { if (planNuevo()) CUSTOM.per = Object.assign({}, CUSTOM.per, { n: +s.value }); else S.over['metodo'] = Object.assign({ c: 0 }, S.over['metodo'], { n: +s.value }); ponerSemanas(); persistPlan(); renderAll(); });
    return l;
  }


  function renderDays(){
    const box = $('#days'); box.replaceChildren(); const nd = nextDay(S.week);
    PLAN.forEach(d => {
      const b = el('button','day'); b.type='button'; b.setAttribute('aria-pressed', String(d.n===S.day));
      const s = dayStats(S.week, d.n), full = s.tot && s.done===s.tot; if (full) b.classList.add('done');
      b.append(el('b',null,'D'+d.n+(full?' ✓':'')), el('small',null,d.t));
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
    ['abs','rect',{x:42,y:77,width:16,height:31,rx:6}],['antebrazo','ellipse',{cx:20,cy:101,rx:5,ry:14}],['antebrazo','ellipse',{cx:80,cy:101,rx:5,ry:14}],
    ['cuadriceps','path',{d:'M36 114 Q33 152 40 184 L48 184 Q51 148 49 114Z'}],['cuadriceps','path',{d:'M64 114 Q67 152 60 184 L52 184 Q49 148 51 114Z'}],
    ['aductor','ellipse',{cx:47,cy:130,rx:2.4,ry:15}],['aductor','ellipse',{cx:53,cy:130,rx:2.4,ry:15}],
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
    [['Duración', durDe(w, d), ''],['Ejercicios', String(exFor(w,d).length), ''],['Series', st.done+'/'+st.tot, 'shS'],['Kilos movidos', fmt(st.vol), 'shV']].forEach(([k,val,c]) => { const s = el('div','sh-stat'); s.append(el('b', c, val), el('span',null,k)); stats.append(s); });
    const bar = el('div','sh-bar'); const bi = el('i'); bi.style.width = (st.tot ? st.done/st.tot*100 : 0)+'%'; bar.append(bi);
    const rd = el('div','ready'); rd.setAttribute('role','group'); rd.setAttribute('aria-label','¿Cómo llegas hoy?');
    rd.append(el('span',null,'¿Cómo llegas hoy?'));
    [['bien','Con energía'],['normal','Normal'],['mal','Cansado o con agujetas']].forEach(([v, l]) => { const b = el('button','chip',l); b.type = 'button'; b.setAttribute('aria-pressed', String(readyOf(w, d.n) === v));
      b.addEventListener('click', () => { const k = 'ready|'+w+'|'+d.n, o = RECUP ? S.over : memReady; if (o[k] === v) delete o[k]; else o[k] = v; if (RECUP) persistPlan(); renderAll(); }); rd.append(b); });
    const rv = readyOf(w, d.n), rt = { bien:'Buen día para superar tus marcas: intenta una repetición más en la primera serie de cada ejercicio.', normal:'Sigue el plan tal cual.', mal:'Hoy quitamos una serie a cada ejercicio y dejamos una repetición más en reserva. Mejor una sesión corta y limpia que forzar.' }[rv];
    if (rt && !isDeload(w)) rd.append(el('p','ready-msg',rt));
    if (rv && !RECUP) rd.append(avisoCuenta('Cuenta para la sesión de hoy, pero no se guarda sin tu autorización.'));
    rd.append(bloqueRecup(), bloqueAdaptar(d, w));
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
      const bs = d.ex[i] || [], ovr = S.over[d.n+'|'+i] || {}; const conTec = !!bs[10] && !isDeload(S.week) && (planNuevo() ? S.week > 1 : clasico() && S.week > 1);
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
      if (tkey && TECH[tkey]) { const tb = el('div','tech'); tb.append(el('b',null,'Técnica: '+TECH[tkey][0]+(ovr.tech ? '' : planNuevo() ? ' (la pediste)' : ' (sugerida)')), el('span',null,TECH[tkey][2])); const av = avisoTecnica(tkey, X); if (av) tb.append(el('span','tech-av',av)); card.append(tb); }
      { const sp = exSpark(d.n, X); if (sp) card.append(sp); }
      drawCoach(); const cz = el('details','cues'); cz.append(el('summary',null,'Claves de ejecución')); const cl = el('ul'); cuesFor(name).forEach(c => cl.append(el('li',null,c))); cz.append(cl);
      card.append(tcx, cz); if (X.note) card.append(el('p','ex-note',X.note)); card.append(al);
      { const eq = bloqueEquipo(d, X, setOv), oc = bloqueOcupado(d, w, X); if (eq) card.append(eq); if (oc) card.append(oc); }
      card.append(sug.nodo, coach, sets);
      list.append(card);
    });
    if (d.fin) list.append(finisher(w, d));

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
    else if (w < SEM.length) { const b = el('button','btn gold','Semana completa: ir a la semana '+(w+1)); b.type = 'button'; b.addEventListener('click', () => { S.week = w+1; S.day = 1; persistState(); renderAll(); }); act.append(b); }
    const pg = el('a','btn','Ver mi progreso'); pg.href = '#progreso'; act.append(pg);
    box.append(act);
  }

  /** Lo que conviene saber antes de usar una técnica en este ejercicio. */
  function avisoTecnica(k, X){
    const t = GEN.REGLAS.tecnicas[k], f = GEN.ficha(X.id) || {}, exige = t ? t.fatiga > 1 : ['neg','parc'].includes(k); if (!exige && k !== 'fst7') return '';
    if (f.riesgo) return 'En este ejercicio no conviene acercarse al fallo: usa series normales.';
    if (nivelAct() === 'principiante') return 'Para nivel principiante no la recomendamos: progresas igual con series normales.';
    return k === 'fst7' ? 'Las siete series cuentan en tu volumen de la semana.' : 'Suma aproximadamente una serie más a tu volumen.';
  }
  const TECH = {
    top:['Top set y back-off','Una serie más pesada y el resto con menos','Haz una primera serie pesada dejando 1–2 repeticiones en reserva. Baja el peso un 10 % y completa las demás series con buena técnica.','En el primer compuesto del día, con experiencia y buena técnica'],
    myo:['Myo-reps','Una serie de activación y miniseries cortas','Haz una serie de 12–15 dejando 1–2 en reserva. Descansa 15–20 s y saca 3–5 repeticiones; repite 3–4 veces y para cuando no salgan 3.','Aislamiento en máquina o polea; ahorra tiempo'],
    fst7:['FST-7','7 series de 10–15 reps con 30–45 s de descanso','Úsala al final del último ejercicio de un músculo. Haz 7 series de 8–12 repeticiones con carga moderada, descansando solo 30–45 s y buscando bombeo y estiramiento en cada una. No es para ir al fallo.','Semana 2 en adelante · nivel intermedio o avanzado'],
    drop:['Drop set','Baja el peso y sigue sin descansar','Haz la serie dejando 0–1 en reserva, baja 20–25 % del peso sin descansar y continúa hasta el fallo otra vez. Repite 1–3 caídas. Solo en la última serie del ejercicio.','Mejor en máquinas y poleas, donde cambiar el peso es rápido'],
    rp:['Rest-pause','Serie exigente, pausa corta y más reps','Quédate cerca del fallo, descansa 15–20 s con el mismo peso y haz 3–5 repeticiones más. Repite 2–3 veces, solo en la última serie.','En aislamiento o máquinas; evítala en ejercicios donde fallar es peligroso'],
    ss:['Superserie','Dos ejercicios seguidos sin descanso','Haz el ejercicio A y pasa directo al B. Descansa 60–90 s al terminar el par. Funciona con músculos opuestos (bíceps y tríceps) o con dos ejercicios del mismo músculo.','Ahorra tiempo y sube el volumen; baja un poco el peso respecto a hacerlos por separado'],
    parc:['Series cortitas (parciales)','Repeticiones parciales tras el fallo','Después del fallo con rango completo, sigue con 5–8 repeticiones cortas en el tramo más difícil, normalmente el estirado. Mantén la tensión, sin rebotar.','Ideal en aislamiento: curl, laterales, extensiones, aperturas'],
    comp:['Series completas','Rango completo y controlado','Recorrido entero del movimiento, 3 s bajando, 1 s de pausa en el estiramiento y 1 s subiendo. Es la forma base: úsala siempre que no elijas otra técnica.','Base de todo el plan'],
    neg:['Negativas (excéntricas)','Baja muy lento, sube con ayuda o más fácil','Baja el peso en 4–5 s con una carga algo mayor a la que subes normalmente, y sube con ayuda de un compañero, de la otra mano o de la máquina. Haz 3–5 repeticiones y para antes del fallo total.','Requiere compañero o máquina; deja 48–72 h de recuperación del músculo'],
    pos:['Positivas (concéntricas)','Enfócate en subir con fuerza máxima','Baja controlado en 2 s y sube con toda la fuerza sin rebotar ni usar impulso. Con peso exigente, de 4 a 8 repeticiones. Aprieta el músculo 1 s arriba.','Para ganar fuerza en los compuestos'],
    exp:['Explosivas','Sube lo más rápido posible','Baja controlado y sube con la intención de mover la carga lo más rápido posible, sin soltarla. Usa 60–75 % de tu máximo, 4–6 repeticiones y descansos largos de 2–3 min.','Recluta fibras rápidas; no uses cargas que te obliguen a sacrificar la técnica']
  };
  const TECH_ORDER = ['top','myo','fst7','drop','rp','ss','parc','comp','neg','pos','exp'];
  // Ejemplo concreto y cuándo no usar cada técnica
  const TECH_MORE = {
    top:['Press banca: 1 × 5 con 80 kg y después 3 × 8 con 72,5 kg.','Si aún no dominas el ejercicio o hoy llegas cansado.'],
    myo:['Extensión de cuádriceps: 1 × 14 y, con 15 s de pausa, 4 + 4 + 4 + 3.','En sentadilla, peso muerto y otros ejercicios donde el cansancio rompe la técnica.'],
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
    const clas = clasico(); for (let w = clas ? 2 : 1; w <= (clas ? 5 : SEM.length); w++) { if (!clas && isDeload(w)) continue; const o = S.prog['w'+w] || {}; for (const k in o) { const m = k.match(/^(\d+)\|(\d+)\|\d+$/), v = o[k]; if (!m || !v || !v.ok || +m[2] >= 90) continue; const kg = parseFloat(String(v.kg).replace(',','.')), r = parseInt(v.r, 10); if (!(kg > 0) || !(r > 0)) continue; const id = m[1]+'|'+m[2], e = kg*(1+r/30); if (!hist[id] || e > hist[id].e) hist[id] = { kg, r, e }; } }
    const nb = blockNum() + 1, keep = {};
    for (const k in S.over) if (!/^(hist|ready|nota|ses|orden|desc)\|/.test(k)) keep[k] = S.over[k];
    for (const id in hist) keep['hist|'+id] = { kg: hist[id].kg, r: hist[id].r };
    keep['bloque'] = nb; if (!planNuevo()) keep['metodo'] = Object.assign({}, S.over['metodo'], { c: clas ? 1 : 0 }); S.over = keep; S.prog = {}; S.week = 1; S.day = 1;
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
    for (let w = 1; w <= SEM.length; w++) { let mx = 0; Object.keys(wk(w)).forEach(k => { const p = k.split('|'); if (+p[0]===dn && +p[1]===X.i) { const v = wk(w)[k]; if (v && v.ok && mia(v, X)) { const kg = parseFloat(String(v.kg).replace(',','.'))||0; if (kg > mx) mx = kg; if (kg && (!best || kg > best.kg)) best = { kg, r: v.r, w }; } } }); pts.push(mx); }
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
  const diarioDesc = () => MOD.desc.si ? MOD.desc.R : {};
  const propuestaDeHoy = () => MOTOR.propuestaHoy({ hoy: hoyISO(), checkins: RECUP ? respuestasRec() : {}, diario: diarioDesc() });
  const cansadoHoy = () => ['reducir', 'descansar'].includes(propuestaDeHoy().accion);
  window.forjaInforme = () => MOTOR.informe({ hoy: hoyISO(), historial: histTodo(), nivel: nivelAct(), dias: prefs().dias || PLAN.length, checkins: RECUP ? respuestasRec() : {}, diario: diarioDesc(), conSalud: RECUP || MOD.desc.si });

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
    const R = MOTOR.recomendar({ nombre: X.name, entradas: pasadas, reps: X.reps, rir: X.rir, series: X.n, nivel: nivelAct(), bloque: blockNum(), anterior: S.over['hist|'+d.n+'|'+X.i] || null, dolor, cansado, descarga: isDeload(w), porcentaje: !!prefs().pct });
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
    if (MOD.desc.si) { det.append(el('p',null,'Ya lo llevas en «Descanso».'), enlace(MOD.desc.R[hoyISO()] ? 'Ver lo de hoy' : 'Anotar lo de hoy', '#descanso', 'btn')); return det; }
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

  // Gimnasio y casa: cada lugar guarda su equipo; el activo es el de los ajustes. Un cambio de lugar puede ser solo de hoy.
  const LUGAR_TXT = { gym: 'Gimnasio', casa: 'Casa' }, CASA0 = ['detalle', 'mancuernas', 'banco'];
  const lugares = () => S.over['lugares'] || null;
  const equipoLugar = l => { const g = lugares() || {}; return l in g ? g[l] : l === 'casa' ? CASA0 : null; };
  const lugarHoy = (w, d) => (S.over['ses|'+w+'|'+d.n] || {}).lugar || '';
  const equipoHoy = (w, d) => { const l = lugarHoy(w, d); return l ? equipoLugar(l) : prefs().equipo; };

  // Equipo disponible: avisa y ofrece otro ejercicio del mismo músculo
  function bloqueEquipo(d, X, setOv){
    const equipo = equipoHoy(S.week, d), puesto = (S.over[d.n+'|'+X.i] || {}).nombre;
    if (puesto) { const b = el('div','sug-eq'); b.append(el('span',null,'Cambiaste este ejercicio por tu equipo disponible.'), boton('Volver al del plan', 'link', () => setOv({ nombre: '' }))); return b; }
    if (!equipo || MOTOR.disponible(X.name, equipo) || lugarHoy(S.week, d)) return null;
    const falta = MOTOR.EQUIPOS[MOTOR.falta(X.name, equipo)], otro = MOTOR.sustituto(X.name, X.mus, equipo, d.ex.map(x => x[0]));
    const box = el('div','sug-eq'); box.append(el('span',null,'No marcaste «'+falta+'» entre tu equipo.'));
    if (otro) box.append(boton('Usar '+otro, 'btn', () => setOv({ nombre: otro }))); else box.append(el('span',null,'No hay un sustituto claro en el catálogo: sáltalo o revisa tu equipo.'));
    return box;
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
    const ds = MOTOR.descarga({ hoy, historial: todo, checkins: RECUP ? respuestasRec() : {}, diario: diarioDesc(), nivel, yaEnDescarga: isDeload(S.week), rechazada: rech && rech.f });
    if (ds.recomendar) {
      const p = panel('mtDescarga', 'Quizá te convenga descargar'); const ul = el('ul'); ds.motivos.forEach(m => ul.append(el('li',null,m)));
      const fila = el('div','sug-act');
      fila.append(boton(clasico() ? 'Ir a la semana de descarga' : 'Hacer esta semana de descarga', 'btn gold', () => { const s = SEM.find(x => isDeload(x[0])); if (clasico() && s) S.week = s[0]; else S.over['desc|'+S.week] = { a: 1 }; persistPlan(); persistState(); renderAll(); irA('plan'); $('#plan').scrollIntoView({behavior:'smooth', block:'start'}); }),
        boton('Ahora no', 'btn', () => { S.over['dec|descarga'] = { f: hoy }; persistPlan(); renderMotor(); }));
      p.append(el('p',null,ds.texto), ul, fila); box.append(p);
    }

    const dias = pr.dias || PLAN.length, ad = MOTOR.adherencia(todo, { hoy, dias }), c = panel('mtConstancia', 'Tu constancia');
    const sem = el('div','mt-sem'); ad.semanas.forEach(x => { const s = el('div'); s.append(el('b',null,x.dias+'/'+dias), el('span',null,'sem. del '+fechaCorta(x.desde))); sem.append(s); });
    c.append(sem, el('p',null, ad.porcentaje === null ? 'Cuando marques series aparecerá aquí cuántos días entrenas.' : 'Has hecho el '+ad.porcentaje+' % de los días previstos y llevas '+ad.racha+(ad.racha === 1 ? ' semana seguida' : ' semanas seguidas')+' entrenando.'),
      el('p','tnote','Cuenta los días con al menos una serie marcada en las últimas 4 semanas.'));
    box.append(c);

    const rec = MOTOR.recuperacion({ hoy, historial: todo, checkins: RECUP ? respuestasRec() : {}, diario: diarioDesc() }), r = panel('mtRecup', 'Recuperación estimada');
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
    let lugar = (lugares() || {}).act || 'gym'; const porLugar = { gym: equipoLugar('gym'), casa: equipoLugar('casa') }; porLugar[lugar] = pr.equipo || null;
    const marcar = () => checks.forEach(i => { i.checked = tieneEq(porLugar[lugar], i.value); }), leer = () => { const eq = checks.filter(i => i.checked).map(i => i.value); porLugar[lugar] = eq.length < checks.length ? conDetalle(eq) : null; };
    const sl = sel('Dónde entrenas normalmente', Object.entries(LUGAR_TXT), lugar); sl.id = 'mtLugar'; sl.addEventListener('change', () => { leer(); lugar = sl.value; marcar(); });
    const fs = el('fieldset','mt-eq'); fs.append(el('legend',null,'Equipo disponible (el peso corporal siempre cuenta)'));
    const checks = Object.entries(MOTOR.EQUIPOS).map(([k, t]) => { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.value = k; i.checked = tieneEq(pr.equipo, k); l.append(i, document.createTextNode(' '+t)); fs.append(l); return i; });
    const pc = el('input'); pc.type = 'checkbox'; pc.id = 'mtPct'; pc.checked = !!pr.pct;
    det.append(fs, el('p','tnote','Cada lugar guarda su propio equipo. En la sesión puedes elegir el otro solo por un día.'),
      nodo('label', 'mas-chk', pc, el('span', null, 'Sugerir el peso de los básicos por porcentaje de mi fuerza estimada')), el('p','tnote','Opcional, desde nivel intermedio y con 3 sesiones registradas. Se calcula con tus series: no tienes que probar tu máximo.'),
      boton('Guardar ajustes', 'btn gold', () => { leer(); S.over['lugares'] = { act: lugar, gym: porLugar.gym, casa: porLugar.casa };
      S.over['motor'] = Object.assign({ nivel: sn.value, dias: +sd.value }, pc.checked ? { pct: 1 } : {}, porLugar[lugar] ? { equipo: porLugar[lugar] } : {}); persistPlan(); renderAll(); }));
    a.append(det);
    if (PLAN.length > dias) { const p = el('p',null,'Tu plan tiene '+PLAN.length+' días y puedes entrenar '+dias+'. '); const g = el('a',null,'Genera una rutina de menos días'); g.href = '#generador'; p.append(g); a.append(p); }
    box.append(a);
  }
  // Los ajustes preseleccionan el generador una vez al cargarlos o cambiarlos; después manda lo que elijas allí
  let ajustesPuestos = '';
  function usarAjustes(){
    const p = prefs(), firma = JSON.stringify(p); if (!p.nivel || firma === ajustesPuestos) return;
    ajustesPuestos = firma;
    pintarGenerador();
  }

  // ---------- módulos opcionales (tools/modulos.js): alimentación y descanso. Aquí lo común; dónde se guarda lo deciden modulos-local.js y modulos-servidor.js ----------
  // Nada se guarda ni se muestra hasta que la persona lo activa. R = { clave: datos }, las mismas claves que src/registros.php.
  const MOD = { nutri: { n: 'Alimentación' }, desc: { n: 'Descanso' } };
  Object.keys(MOD).forEach(m => Object.assign(MOD[m], { si: false, listo: false, error: '', aviso: '', R: {}, desde: '', oye: [] }));
  const MOD_TEXTO = { nutri: 'Quiero guardar los alimentos, el agua y los objetivos que anote, solo para ver mi diario y sus resúmenes. No es una dieta ni un consejo médico. Puedo desactivarlo y borrar los datos cuando quiera.',
    desc: 'Quiero guardar mis horas de sueño y mis respuestas sobre descanso, fatiga, estrés y músculos cargados, solo para ver tendencias y recibir propuestas de sesiones más ligeras. Son impresiones mías, no mediciones ni un diagnóstico. Puedo desactivarlo y borrar los datos cuando quiera.' };
  const modFecha = (m, k) => m === 'desc' ? k : /^[dh]\|/.test(k) ? k.split('|')[1] : '';
  const modId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  function modPintar(m){ MOD[m].oye.forEach(f => f()); if (typeof renderHoy === 'function') renderHoy(); }
  /** Aplica cambios {clave: datos | null} y los manda a guardar. */
  function modPoner(m, cambios){
    const x = MOD[m], c = {}; if (!x.si) return;
    Object.keys(cambios).forEach(k => { const antes = x.R[k]; if (cambios[k] === null) { if (!antes) return; delete x.R[k]; } else x.R[k] = JSON.parse(JSON.stringify(cambios[k])); c[k] = { v: cambios[k] === null ? null : x.R[k], b: antes || null }; });
    MODB.guardar(m, c); modPintar(m);
  }
  /** Lee también lo anterior a lo que ya está cargado. */
  async function modAtras(m, fecha){ const x = MOD[m]; if (!x.si || !x.desde || fecha >= x.desde) return true; try { await MODB.atras(m, fecha); x.desde = fecha; return true; } catch (e) { return false; } }
  async function modCargar(m){ const x = MOD[m]; x.error = ''; try { await MODB.cargar(m); x.listo = true; } catch (e) { x.listo = false; x.error = 'No se pudieron leer tus datos de ' + x.n.toLowerCase() + '.'; } modPintar(m); }
  function modIniciar(){ Object.keys(MOD).forEach(modCargar); }
  /** Puerta de entrada: devuelve null si el módulo se puede usar; si no, lo que hay que mostrar en su lugar. */
  function modPuerta(m, gancho){
    const x = MOD[m];
    if (x.error && !x.listo) return nodo('div', 'estado vacio', el('b', null, x.error), el('p', null, 'Lo que ya anotaste no se ha perdido.'), boton('Reintentar', 'btn', () => modCargar(m)));
    if (!x.listo) return nodo('div', 'estado', el('p', null, 'Cargando…'));
    if (x.si) return null;
    const chk = el('input'), err = el('p', 'tnote'); chk.type = 'checkbox'; chk.id = 'mod-si-' + m; err.setAttribute('role', 'alert');
    const b = boton('Activar', 'btn gold', async () => { if (!chk.checked) { err.textContent = 'Marca la casilla para continuar.'; chk.focus(); return; } b.disabled = true; try { await MODB.permitir(m, true); await modCargar(m); } catch (e) { b.disabled = false; err.textContent = 'No se pudo activar. Revisa tu conexión e inténtalo de nuevo.'; } });
    return nodo('article', 'tarjeta mod-puerta', el('h3', null, gancho[0]), el('p', null, gancho[1]), nodo('label', 'mas-chk', chk, el('span', null, (window.FORJA_TEXTOS || MOD_TEXTO)[m])), err, b);
  }
  /** Módulo de un archivo importado: solo entra lo que tiene la forma esperada. */
  function modImportar(m, d){
    if (!d || !d.si || typeof d.r !== 'object' || !d.r) return null; const r = {}, por = x => x && typeof x.n === 'string' && x.g > 0 && x.g <= 5000 && !!NUT.vector(x.v), F = /^\d{4}-\d\d-\d\d$/;
    Object.keys(d.r).forEach(k => { const x = d.r[k], p = k.split('|'); if (!x || typeof x !== 'object') return;
      const ok = m === 'desc' ? F.test(k) && Object.keys(x).every(c => ['h', 'cal', 'fat', 'est', 'mus'].includes(c) && Number.isFinite(x[c]))
        : p[0] === 'd' ? F.test(p[1]) && !!NUT.COMIDAS[x.c] && por(x) : p[0] === 'a' ? typeof x.n === 'string' && !!NUT.vector(x.v) && Array.isArray(x.u) : 'rc'.includes(p[0]) ? typeof x.n === 'string' && Array.isArray(x.i) && x.i.length > 0 && x.i.every(por) : p[0] === 'f' ? x.t === 1 : p[0] === 'h' ? F.test(p[1]) && x.ml > 0 : k === 'o' && !NUT.objetivo(x).errores.length;
      if (ok) r[k] = x; });
    return { si: 1, r };
  }
  /** Desactivar y borrar. En la app con cuenta se hace en «Mi cuenta», donde queda registrado. */
  function modPrivacidad(m){
    const x = MOD[m], c = el('div', 'mod-priv'); c.append(el('h4', null, 'Tus datos'));
    if (window.FORJA_CSRF) { c.append(el('p', 'tnote', 'En tu cuenta puedes retirar la autorización, borrar estos datos, descargarlos y decidir si el coach IA los puede usar.'), enlace('Abrir los permisos', 'cuenta.php#' + (m === 'nutri' ? 'nutricion' : 'descanso'), 'btn')); return c; }
    const dos = (t, t2, fn) => { const b = boton(t, 'btn', () => { if (b.dataset.seguro) return fn(); b.dataset.seguro = '1'; b.textContent = t2; }); return b; };
    c.append(el('p', 'tnote', MODB.donde()), nodo('div', 'acciones', boton('Desactivar sin borrar', 'btn', async () => { await MODB.permitir(m, false); await modCargar(m); }),
      dos('Borrar estos datos', 'Toca otra vez para borrarlos', async () => { await MODB.borrar(m); await modCargar(m); }))); return c;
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
  const VISTAS = { hoy:['hoy'], plan:['plan'], progreso:['progreso','metas','calendario','recomendaciones'], coach:['coach','generador'], programas:['programas'], biblioteca:['biblioteca'],
    herramientas:['herramientas'], nutricion:['nutricion'], descanso:['descanso'], evolucion:['evolucion'], editor:['editor'], perfil:['perfil'], aprender:['inicio','rir','tecnicas','metodo','tips'], mas:['mas'] };
  // En la barra inferior, lo que no tiene botón propio cuelga de «Más»
  const EN_BARRA = { hoy:'hoy', plan:'plan', progreso:'progreso', coach:'coach', editor:'plan' };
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
    if (vista === 'biblioteca') pintarBiblioteca(); if (vista === 'programas' || todo) pintarProgramas(); if (vista === 'nutricion' || todo) pintarNutri(); if (vista === 'descanso' || todo) pintarDescanso(true); if (vista === 'evolucion' || todo) pintarEvolucion();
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
      ['Revisa tu plan', pref('ui-plan') === '1', '#plan', 'Cada día empieza con calentamiento.'],
      ['Marca tu primera serie', hayMarcas(), '#plan', 'Anota kilos y repeticiones y pulsa el círculo.']];
  }
  function tarjetaInicio(){
    const pasos = pasosInicio();
    if (pref('ui-onb') === 'no' || pasos.every(p => p[1])) return null;
    const ol = el('ol');
    pasos.forEach(([t, hecho, href, d]) => { const li = el('li', hecho ? 'hecho' : ''); li.append(enlace(t, href), el('span', null, hecho ? 'Hecho' : d)); ol.append(li); });
    const nueva = !CUSTOM && !hayMarcas() && pref('ui-quiz') !== '1';
    return nodo('article', 'tarjeta onb', nueva && el('h3', null, 'Arma tu rutina'), nueva && el('p', null, 'Tres datos y listo. Si tienes alguna molestia o músculos prioritarios, mejor responde el cuestionario completo.'), nueva && inicioRapido(), el(nueva ? 'h4' : 'h3', null, 'Primeros pasos'), ol, boton('Ocultar', 'link', () => { ponPref('ui-onb', 'no'); renderHoy(); }));
  }
  const BLOQUES_HOY = [];   // otras piezas de la app (constancia, metas…) añaden aquí sus tarjetas
  function renderHoy(){
    const box = $('#hoyBody'); if (!box) return;
    const w = S.week, hoy = hoyISO(), act = document.activeElement, foco = act && box.contains(act) ? act.dataset.ini : '';
    $('#hoyFecha').textContent = new Date(hoy + 'T12:00:00').toLocaleDateString('es-ES', { weekday:'long', day:'numeric', month:'long' }) + ' · Semana ' + w + ' de ' + SEM.length + ' · ' + SEM[w-1][1];
    box.replaceChildren();
    const d = nextDay(w), card = el('article', 'tarjeta hoy-card');
    if (d) {
      const s = dayStats(w, d.n), ex = exFor(w, d);
      card.append(el('p', 'eyebrow', s.done ? 'Entrenamiento en curso' : 'Tu entrenamiento de hoy'), el('h3', null, 'Día ' + d.n + ' · ' + d.t), ...(d.s ? [el('p', 'hoy-sub', d.s)] : []),
        el('p', 'hoy-meta', [plural(ex.length, 'ejercicio', 'ejercicios'), s.done + ' de ' + s.tot + ' series', durDe(w, d)].filter(Boolean).join(' · ')));
      const barra = el('div', 'barra'); const i = el('i'); i.style.width = (s.tot ? s.done / s.tot * 100 : 0) + '%'; barra.append(i); barra.setAttribute('aria-hidden', 'true');
      const ul = el('ol', 'hoy-ej'); ex.forEach(x => ul.append(nodo('li', null, el('span', null, x.name), el('b', 'cifra', x.n + ' × ' + x.reps))));
      card.append(barra, ul, nodo('div', 'acciones', boton(s.done ? 'Continuar entrenamiento' : 'Empezar entrenamiento', 'btn gold', b => abrirEnfoque(d.n, b)), boton('Ver la sesión completa', 'btn', () => { S.day = d.n; persistState(); renderDays(); renderSession(); mostrarId('plan'); })));
    } else {
      card.append(el('p', 'eyebrow', 'Semana ' + w), el('h3', null, 'Semana completada'), el('p', null, 'Ya hiciste todas las sesiones. Hoy toca descansar: el músculo crece entre entrenamientos.'));
      if (w < SEM.length) card.append(nodo('div', 'acciones', boton('Ir a la semana ' + (w + 1), 'btn gold', () => { S.week = w + 1; S.day = 1; persistState(); renderAll(); })));
    }
    // Cuenta nueva: primero elegir rutina; la original es de 6 días y nivel intermedio o avanzado, y así se dice
    const bienvenida = tarjetaInicio(), nueva = !CUSTOM && !hayMarcas(); if (nueva && d) card.querySelector('.eyebrow').textContent = 'O usa la rutina original: ' + PLAN.length + ' días, nivel intermedio o avanzado';
    box.append(...(nueva && bienvenida ? [bienvenida, card] : [card, bienvenida]).filter(Boolean));
    const re = tarjetaReorganizar(); if (re) box.append(re);
    BLOQUES_HOY.forEach(f => { const n = f(); if (n) box.append(n); });
    box.append(...bloquesInicio());
    if (foco) { const n = box.querySelector('[data-ini="' + foco + '"]'); if (n) n.focus({ preventScroll: true }); }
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
  function grafica(puntos, titulo, u, cuenta){
    u = u || 'kg'; cuenta = cuenta || ['sesión', 'sesiones'];
    const NS = 'http://www.w3.org/2000/svg', mk = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
    const W = 560, H = 200, pl = 46, pr = 14, pt = 18, pb = 26;
    const vs = puntos.map(p => p.v), min = Math.min(...vs), max = Math.max(...vs), margen = Math.max((max - min) * 0.15, max * 0.04, 1);
    const lo = Math.max(0, Math.floor(min - margen)), hi = Math.ceil(max + margen);
    const X = i => pl + (puntos.length === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (puntos.length - 1)), Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo || 1));
    const svg = mk('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': titulo + ': de ' + fmtKg(vs[0]) + ' a ' + fmtKg(vs[vs.length-1]) + ' ' + u + ' en ' + plural(puntos.length, cuenta[0], cuenta[1]) });
    for (let g = 0; g <= 3; g++) { const v = lo + (hi - lo) * g / 3; svg.append(mk('line', { class: 'gr-guia', x1: pl, x2: W - pr, y1: Y(v), y2: Y(v) })); const t = mk('text', { class: 'gr-eje', x: pl - 8, y: Y(v) + 4, 'text-anchor': 'end' }); t.textContent = fmtKg(Math.round(v)); svg.append(t); }
    svg.append(mk('polyline', { class: 'gr-linea', points: puntos.map((p, i) => X(i) + ',' + Y(p.v)).join(' ') }));
    puntos.forEach((p, i) => { const c = mk('circle', { class: 'gr-punto', cx: X(i), cy: Y(p.v), r: 4.5 }); const tt = mk('title', {}); tt.textContent = fechaLarga(p.f) + ': ' + fmtKg(p.v) + ' ' + u; c.append(tt); svg.append(c); });
    [[0, 'start'], [puntos.length - 1, 'end']].forEach(([i, a]) => { if (i === 0 && puntos.length === 1) return; const t = mk('text', { class: 'gr-eje', x: X(i), y: H - 6, 'text-anchor': a }); t.textContent = fechaCorta(puntos[i].f); svg.append(t); });
    const ult = mk('text', { class: 'gr-valor', x: X(puntos.length - 1), y: Y(vs[vs.length-1]) - 10, 'text-anchor': 'end' }); ult.textContent = fmtKg(vs[vs.length-1]) + ' ' + u; svg.append(ult);
    const tip = el('div', 'gr-tip'); tip.hidden = true;
    const caja = nodo('figure', 'gr', el('figcaption', null, titulo), svg, tip);
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; let i = 0; puntos.forEach((p, k) => { if (Math.abs(X(k) - x) < Math.abs(X(i) - x)) i = k; });
      tip.textContent = fechaLarga(puntos[i].f) + ' · ' + fmtKg(puntos[i].v) + ' ' + u; tip.hidden = false; tip.style.left = Math.min(Math.max(X(i) / W * 100, 14), 86) + '%'; });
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
  const EQUIPO_TXT = Object.assign({ corporal: 'Peso corporal' }, MOTOR.EQUIPOS), TIPO_TXT = { c: 'Compuesto', a: 'Accesorio', i: 'Aislamiento' }, DIF_TXT = { 1: 'Fácil de aprender', 2: 'Intermedia', 3: 'Exigente' };
  const bib = { q: '', m: '', e: '', t: '', p: '', d: '', sel: '', n: 10, montada: false };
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
      box.append(nodo('div', 'bib-filtros', campo('Buscar', q), campo('Músculo', sel(musculos, 'm')), campo('Equipo', sel(equipos, 'e')), campo('Tipo', sel(Object.entries(TIPO_TXT), 't')), campo('Movimiento', sel(Object.entries(GEN.REGLAS.patrones).sort((a, b) => a[1].localeCompare(b[1], 'es')), 'p')), campo('Dificultad', sel(Object.entries(DIF_TXT), 'd'))), ficha, cuenta, lista, nada);
    }
    pintarLista(); pintarFicha();
  }
  function pintarLista(){
    const q = MOTOR.norm(bib.q);
    const res = MOTOR.CATALOGO.filter(x => (!bib.m || grupoEj(x) === bib.m) && (!bib.e || x.equipo === bib.e) && (!bib.t || x.tipo === bib.t) && (!bib.p || x.patron === bib.p) && (!bib.d || x.dificultad === +bib.d) && (!q || MOTOR.norm([x.nombre].concat(x.alias || [], x.musculo).join(' ')).includes(q)))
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
      nodo('div', 'chips', insignia(x.musculo), x.equipo && insignia(EQUIPO_TXT[x.equipo]), x.tipo && insignia(TIPO_TXT[x.tipo]), x.patron && insignia(GEN.REGLAS.patrones[x.patron]), x.dificultad && insignia('Dificultad: ' + DIF_TXT[x.dificultad].toLowerCase())));
    if ((x.indirectos || []).length) card.append(el('p', null, 'También trabaja: ' + x.indirectos.map(k => MUS_LABEL[k]).join(', ').toLowerCase() + '.'));
    const dias = PLAN.filter(d => exFor(S.week, d).some(y => y.id === x.id)).map(d => 'día ' + d.n);
    card.append(el('p', 'tnote', dias.length ? 'Está en tu plan: ' + dias.join(', ') + '.' : 'No está en tu plan de esta semana.'));
    const claves = el('ul', 'claves'); [...new Set([x.instrucciones].concat(cuesFor(x.nombre)))].filter(c => c && !c.startsWith('Evita: ')).forEach(c => claves.append(el('li', null, c)));
    const extra = [], otros = GEN.alternativas(x.id, Object.assign(perfilAct(), { les: 'ninguna' }), [], 4);
    if (x.errores) extra.push(el('h4', null, 'Errores frecuentes'), el('p', null, x.errores));
    if (x.riesgo) extra.push(el('p', 'tnote', 'Aquí conviene dejar siempre 2 o más repeticiones en reserva: fallar puede ser peligroso.'));
    if (otros.length) { const u = el('div', 'acciones'); otros.forEach(k => u.append(boton(MOTOR.porId(k).nombre, 'btn', () => { bib.n = 10; verFicha(k); }))); extra.push(el('h4', null, 'Alternativas con tu equipo'), u); }
    const v = enlace('Ver técnica en video ↗', 'https://www.youtube.com/results?search_query=' + encodeURIComponent(x.nombre + ' técnica correcta ejecución'), 'vid'); v.target = '_blank'; v.rel = 'noopener noreferrer';
    card.append(el('h4', null, 'Cómo se hace'), claves, ...extra, v);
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
    const lista = recomendaciones(), cam = tarjetaCambios(); if (cam) box.append(cam);
    if (!lista.length && !cam) { box.append(vacio_('Todavía no hay recomendaciones', 'Marca las series de una sesión con sus kilos y repeticiones. A partir de ahí la app te dirá cuándo subir, mantener o bajar, y por qué.', enlace('Ir al entrenamiento', '#plan', 'btn gold'))); return; }
    if (lista.length) box.append(el('p', 'tnote', 'Son sugerencias calculadas con lo que anotaste en la semana ' + S.week + '. Ningún peso cambia sin que lo aceptes.'));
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
    ul.append(item('Programas', '#programas', GEN.PROGRAMAS.length + ' programas por objetivo y nivel'), item('Editar mi plan', '#editor', 'Ejercicio por ejercicio'), ...(moduloOculto('nutri') ? [] : [item('Alimentación', '#nutricion', 'Diario, recetas y objetivos opcionales')]), ...(moduloOculto('desc') ? [] : [item('Descanso', '#descanso', 'Sueño, fatiga, estrés y propuestas para hoy')]), ...(moduloOculto('evo') ? [] : [item('Evolución', '#evolucion', 'Resumen del mes, medidas y fotografías privadas')]), item('Cuestionario', '#perfil', 'Tu nivel, tu estrategia y tu rutina'), item('Ejercicios', '#biblioteca', 'Biblioteca con claves e historial'), item('Calendario', '#calendario', 'Los días que entrenaste'), item('Metas y logros', '#metas', 'Tu meta semanal, marcas y recordatorios'),
      item('Recomendaciones', '#recomendaciones', 'Qué cargar la próxima vez'), item('Herramientas', '#herramientas', 'Peso, calorías, 1RM y discos'), item('Técnicas y método', '#tecnicas', 'RIR, técnicas y consejos'));
    if (window.FORJA_CSRF) ul.append(item('Cuenta y suscripción', 'cuenta.php', 'Tus datos, plan y permisos'), item('Cerrar sesión', 'salir.php?c=' + encodeURIComponent(window.FORJA_CSRF), 'Borra los datos de este dispositivo'));
    const chk = el('input'); chk.type = 'checkbox'; chk.checked = unaPagina();
    chk.addEventListener('change', () => { ponPref('ui-vista-completa', chk.checked ? '1' : null); aplicarVista('mas'); });
    const tema = boton('Cambiar entre claro y oscuro', 'btn', () => { const b = $('#themeBtn'); if (b) b.click(); });
    box.append(ul, nodo('article', 'tarjeta mas-pref', el('h3', null, 'Preferencias'), nodo('label', 'mas-chk', chk, el('span', null, 'Ver todo en una sola página')), tema, el('p', 'tnote', 'Se guardan solo en este dispositivo.')));
  }

  function renderApp(){
    if (vista === 'plan' && !unaPagina()) ponPref('ui-plan', '1');
    renderCalendario(); renderRecomendaciones(); renderMetas(); renderHoy(); { const m = $('#masBody'); if (m && !m.contains(document.activeElement)) renderMas(); } renderFuerza(); if (vista === 'biblioteca') pintarBiblioteca(); if (vista === 'programas' || unaPagina()) pintarProgramas();
    pintarEnfoque();
  }
  function iniciarApp(){
    montarBarra(); montarSinRed(); montarEnfoque(); renderMas(); pintarEditor(); { const b = $('#btnEditar'); if (b) b.addEventListener('click', editarPlan); }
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
  BLOQUES_HOY.push(tarjetaAviso);   // la semana la coloca tools/inicio-ui.js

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
  // ---------- editor de programas (tools/editor-ui.js): el plan actual o una rutina que aún no se usa, ejercicio por ejercicio ----------
  // Se trabaja sobre un borrador. Guardar conserva lo registrado: cada serie sigue a su ejercicio aunque cambie de sitio.
  const ED_MAX = { dias: 6, ej: 12, series: 10 };
  let bor = null, edAbierto = 0;   // borrador en curso: {modo:'plan'|'rutina', nombre, dias:[{o, t, base, ex:[{o, n, row}]}], tocado}
  const filaDe = (nombre, base) => { const e = MOTOR.ejercicio(nombre), f = MOTOR.porId(e.id), r = base ? base.slice() : ['', '', 3, '8–12', '1–2', '3-1-1', '90 s', '', '—', 0, ''];
    if (r[0] === nombre) return r; r[0] = f ? f.nombre : nombre; if (f) { r[1] = f.musculo; r[7] = f.instrucciones; } r[8] = base && base[0] && base[0] !== r[0] ? base[0] : '—'; r[9] = 0; r[10] = ''; return r; };

  /** El plan en uso tal y como está hoy, con los ajustes ya metidos en cada fila. */
  function borradorPlan(){
    return { modo: 'plan', nombre: CUSTOM ? CUSTOM.nombre : 'Mi plan', dias: PLAN.map(d => ({ o: d.n, t: d.t, base: d, ex: d.ex.map((x, i) => {
      const v = S.over[d.n + '|' + i] || {}, ajuste = ajusteBase(d.n, i); let row = x.slice();
      if (v.nombre) row = filaDe(v.nombre, row); else if (v.swap && row[8] && row[8] !== '—') row = filaDe(row[8], row);
      if (ajuste) row[2] = ajuste; if (v.n) row[2] = +v.n; if (v.reps) row[3] = v.reps; if (v.tech) row[10] = v.tech === 'none' ? '' : v.tech;
      return { o: i, row }; }) })), tocado: false };
  }
  const borradorRutina = r => ({ modo: 'rutina', nombre: r.nombre, r, dias: r.dias.map((d, i) => { const p = toPlanDay(d, i, r); return { o: null, t: p.t, base: p, ex: p.ex.map(row => ({ o: null, row })) }; }), tocado: false });
  const edDias = () => bor.dias.map(d => ({ nombre: d.t, ejercicios: d.ex.map(x => ({ id: MOTOR.ejercicio(x.row[0]).id, nombre: x.row[0], series: +x.row[2], reps: x.row[3], rir: x.row[4], extra: 0, tech: x.row[10] || '', seg: parseRest(x.row[6]) })) }));

  function editarPlan(){ bor = borradorPlan(); edAbierto = Math.max(0, S.day - 1); pintarEditor(); mostrarId('editor'); }
  function editarRutina(r){ bor = borradorRutina(r); edAbierto = 0; pintarEditor(); mostrarId('editor'); }
  window.forjaEditar = editarPlan;

  function pintarEditor(foco){
    const box = $('#editorBody'); if (!box) return; box.replaceChildren();
    if (!bor) { box.append(vacio_('Edita tu plan ejercicio por ejercicio', 'Cambia ejercicios, series, repeticiones, descansos y días. Nada cambia hasta que guardes.', boton('Editar mi plan', 'btn gold', editarPlan))); return; }
    const cambio = f => { f(); bor.tocado = true; pintarEditor(document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.ed : ''); };
    const icono = (t, nombre, id, fn, off) => { const b = boton(t, 'btn ed-ic', () => cambio(fn)); b.setAttribute('aria-label', nombre); b.dataset.ed = id; b.disabled = !!off; return b; };
    const mueve = (l, i, n) => { const x = l.splice(i, 1)[0]; l.splice(i + n, 0, x); };
    const campo = (txt, ctrl) => nodo('label', 'campo', el('span', null, txt), ctrl);
    const texto = (v, id, fn, modo, max) => { const i = el('input'); i.value = v; i.dataset.ed = id; if (modo) i.inputMode = modo; i.maxLength = max || 60; i.autocomplete = 'off'; i.addEventListener('change', () => { const r = fn(i.value.trim()); if (r === false) { i.setAttribute('aria-invalid', 'true'); return; } i.removeAttribute('aria-invalid'); bor.tocado = true; pintarResumen(); }); return i; };

    box.append(nodo('div', 'ed-cab', campo('Nombre del programa', texto(bor.nombre, 'nombre', v => { if (!v) return false; bor.nombre = v; }, '', 80)),
      el('p', 'tnote', bor.modo === 'plan' ? 'Lo que ya registraste se conserva. Si quitas un ejercicio, sus series pasan a tu historial.' : 'Es un borrador: tu plan actual no cambia hasta que elijas usarlo.')));
    if (!$('#edLista')) { const dl = el('datalist'); dl.id = 'edLista'; MOTOR.CATALOGO.map(x => x.nombre).sort((a, b) => a.localeCompare(b, 'es')).forEach(n => { const o = el('option'); o.value = n; dl.append(o); }); document.body.append(dl); }

    bor.dias.forEach((d, i) => {
      const det = el('details', 'panel ed-dia'); det.open = i === edAbierto; det.addEventListener('toggle', () => { if (det.open) edAbierto = i; else if (edAbierto === i) edAbierto = -1; });
      const cab = el('summary'); cab.dataset.ed = 'dia' + i; cab.append(el('b', null, 'Día ' + (i + 1) + ' · ' + d.t), el('span', 'tnote ed-min')); det.append(cab);
      det.append(nodo('div', 'ed-dcab', campo('Nombre del día', texto(d.t, 't' + i, v => { if (!v) return false; d.t = v; cab.firstChild.textContent = 'Día ' + (i + 1) + ' · ' + v; })),
        nodo('div', 'acciones', icono('↑', 'Adelantar el día ' + (i + 1), 'da' + i, () => { mueve(bor.dias, i, -1); edAbierto = i - 1; }, !i), icono('↓', 'Atrasar el día ' + (i + 1), 'dd' + i, () => { mueve(bor.dias, i, 1); edAbierto = i + 1; }, i === bor.dias.length - 1),
          (() => { const b = boton('Quitar día', 'link', () => { if (b.dataset.seguro) { cambio(() => { bor.dias.splice(i, 1); edAbierto = -1; }); return; } b.dataset.seguro = '1'; b.textContent = 'Toca otra vez para quitarlo'; }); b.disabled = bor.dias.length < 2; return b; })())));
      const ul = el('ol', 'ed-lista');
      d.ex.forEach((x, k) => {
        const row = x.row, id = i + '-' + k, li = el('li', 'ed-ej'), quien = row[0], f = MOTOR.porId(MOTOR.ejercicio(quien).id);
        const desc = el('select'); desc.dataset.ed = 'd' + id; const seg = parseRest(row[6]), ops = [...new Set([45, 60, 75, 90, 120, 150, 180, 240, seg])].sort((a, b) => a - b); ops.forEach(s => { const o = el('option', null, s + ' s'); o.value = s; o.selected = s === seg; desc.append(o); }); desc.addEventListener('change', () => { row[6] = desc.value + ' s'; bor.tocado = true; pintarResumen(); });
        const cambiar = el('details', 'ed-cambiar'); cambiar.append(el('summary', null, 'Cambiar por otro')); cambiar.addEventListener('toggle', () => {
          if (!cambiar.open || cambiar.childElementCount > 1) return; const p = Object.assign(perfilAct(), { les: 'ninguna' }), aqui = d.ex.map(y => MOTOR.ejercicio(y.row[0]).id), poner = n => cambio(() => { x.row = filaDe(n, row); });
          const fila = el('div', 'acciones'); porHistorial(GEN.alternativas(MOTOR.ejercicio(quien).id, p, aqui, 8).filter(q => !conDolor(q))).slice(0, 4).forEach(q => { const n = MOTOR.porId(q).nombre, b = boton(n, 'btn', () => poner(n)); if (porEj(q).length) b.append(el('small', null, 'ya lo hiciste')); fila.append(b); });
          cambiar.append(fila, buscador('Otro del catálogo', aqui, poner)); });
        li.append(nodo('div', 'ed-nom', el('b', null, quien), el('small', null, row[1])),
          nodo('div', 'ed-campos', campo('Series', texto(String(row[2]), 's' + id, v => { const n = parseInt(v, 10); if (!(n >= 1 && n <= ED_MAX.series)) return false; row[2] = n; }, 'numeric', 2)),
            campo('Repeticiones', texto(String(row[3]), 'r' + id, v => { if (!/^\d{1,3}(\s*[-–]\s*\d{1,3})?(\s?(s|por lado|c\/lado))?$/i.test(v)) return false; row[3] = v.replace(/\s*[-–]\s*/, '–'); }, '', 14)),
            campo('RIR', texto(String(row[4]), 'i' + id, v => { const m = v.match(/^(\d)(?:\s*[-–]\s*(\d))?$/); if (!m || +(m[2] || m[1]) > 6 || (f && f.riesgo && +m[1] < 2)) { aviso(li, f && f.riesgo && m ? 'En este ejercicio deja al menos 2 repeticiones en reserva: fallar puede ser peligroso.' : 'Escribe un número de 0 a 6 o un rango, como 1–2.'); return false; } aviso(li, ''); row[4] = m[2] ? m[1] + '–' + m[2] : m[1]; }, '', 5)), campo('Descanso', desc)),
          cambiar, nodo('div', 'acciones', icono('↑', 'Subir ' + quien, 'u' + id, () => mueve(d.ex, k, -1), !k), icono('↓', 'Bajar ' + quien, 'b' + id, () => mueve(d.ex, k, 1), k === d.ex.length - 1),
            (() => { const b = boton('Quitar', 'link', () => cambio(() => { d.ex.splice(k, 1); })); b.setAttribute('aria-label', 'Quitar ' + quien); b.disabled = d.ex.length < 2; return b; })()));
        ul.append(li);
      });
      det.append(ul);
      if (d.ex.length < ED_MAX.ej) det.append(buscador('Añadir ejercicio', d.ex.map(x => MOTOR.ejercicio(x.row[0]).id), n => cambio(() => d.ex.push({ o: null, row: nuevaFila(n) })))); else det.append(el('p', 'tnote', 'Máximo ' + ED_MAX.ej + ' ejercicios por día.'));
      box.append(det);
    });
    if (bor.dias.length < ED_MAX.dias) box.append(boton('Añadir un día', 'btn', () => cambio(() => { bor.dias.push({ o: null, t: 'Día nuevo', base: null, ex: [{ o: null, row: nuevaFila('Sentadilla goblet') }] }); edAbierto = bor.dias.length - 1; })));
    const res = el('div', 'panel ed-res'); res.id = 'edResumen'; box.append(res); pintarResumen();
    if (foco) { const n = [...box.querySelectorAll('[data-ed]')].find(x => x.dataset.ed === foco); if (n && !n.disabled) n.focus({ preventScroll: true }); }
  }
  function aviso(li, t){ let p = li.querySelector('.ed-av'); if (!p) { p = el('p', 'status err ed-av'); p.setAttribute('role', 'alert'); li.append(p); } p.textContent = t; p.hidden = !t; }
  function nuevaFila(n){
    const id = MOTOR.ejercicio(n).id, x = MOTOR.porId(id), C = RG.carga, nv = nivelAct(), r = filaDe(n, null), p = (C[x ? x.tipo : 'a'] || {});
    if (p.reps) { r[3] = p.reps[nv === 'principiante' ? 1 : 0]; r[4] = x && x.riesgo ? C.rir_riesgo[nv] : p.rir[nv]; r[5] = p.tempo; r[6] = p.desc[nv] + ' s'; } return r;
  }
  function buscador(titulo, usados, fn){
    const l = el('label', 'campo ed-busca'), i = el('input'), m = el('p', 'tnote'); m.setAttribute('role', 'status'); i.setAttribute('list', 'edLista'); i.placeholder = 'Escribe y elige un ejercicio'; i.autocomplete = 'off'; l.append(el('span', null, titulo), i);
    i.addEventListener('change', () => { const v = i.value.trim(); if (!v) return; const e = MOTOR.ejercicio(v); if (!e.conocido) { m.textContent = 'Elige uno de la lista.'; return; } if (usados.includes(e.id)) { m.textContent = 'Ya está en este día.'; return; } fn(MOTOR.porId(e.id).nombre); });
    return nodo('div', null, l, m);
  }
  function pintarResumen(){
    const box = $('#edResumen'); if (!box) return; box.replaceChildren();
    const dias = edDias(), p = perfilAct(), av = GEN.validar({ dias }, Object.assign(p, { les: 'ninguna', dias: Math.max(p.dias, 2), tecnicas: Object.keys(RG.tecnicas), excluidos: [] })).filter(x => !['id', 'forma'].includes(x.tipo)).map(x => x.texto);
    document.querySelectorAll('#editorBody .ed-min').forEach((n, i) => { const m = GEN.minutosDe(dias[i].ejercicios); n.textContent = plural(dias[i].ejercicios.length, 'ejercicio', 'ejercicios') + ' · ≈ ' + m + ' min'; if (m > p.minutos) av.push('«' + dias[i].nombre + '» se estima en ' + m + ' minutos y dijiste que tienes ' + p.minutos + '.'); });
    box.append(el('h3', null, 'Cómo queda la semana'), barrasVolumen({ dias: dias.map(d => ({ nombre: d.nombre, ejercicios: d.ejercicios.map(x => Object.assign({ descanso: x.seg + ' s' }, x)) })) }, nivelAct()));
    if (av.length) { const ul = el('ul', 'claves ed-avisos'); av.slice(0, 8).forEach(t => ul.append(el('li', null, t))); box.append(nodo('div', 'avisos-r', el('b', null, 'Revisa esto'), ul, el('p', 'tnote', 'Son referencias orientativas: puedes guardar igualmente.'))); }
    const msg = el('p', 'status'); msg.setAttribute('role', 'status');
    const usar = bor.modo === 'plan' ? boton('Guardar cambios', 'btn gold', () => { const n = guardarEditor(); msg.textContent = n; }) : boton('Usar como mi plan', 'btn gold', b => usarBorrador(b)); usar.id = 'edGuardar';
    const salir = boton(bor.modo === 'plan' ? 'Descartar' : 'Volver sin usarla', 'btn', () => { if (bor.tocado && !salir.dataset.seguro) { salir.dataset.seguro = '1'; salir.textContent = 'Se pierden los cambios. Toca otra vez'; return; } const m = bor.modo; bor = null; pintarEditor(); mostrarId(m === 'plan' ? 'plan' : 'generador'); });
    box.append(nodo('div', 'acciones', usar, salir), msg);
  }
  const grupos = ex => { const g = []; ex.forEach(x => groupsOf(x[1]).forEach(k => { if (!g.includes(k)) g.push(k); })); return g; };
  /** Día del borrador → día del plan. Lo escrito a mano en el día original (calentamiento, claves, frase) se conserva. */
  function diaFinal(d, i){
    const ex = d.ex.map(x => x.row), g = grupos(ex), min = GEN.minutosDe(edDias()[i].ejercicios), igual = d.base && JSON.stringify(d.base.ex.map(x => x[0])) === JSON.stringify(ex.map(x => x[0]));
    const nuevo = () => toPlanDay({ nombre: d.t, ejercicios: ex.map(x => ({ nombre: x[0], musculo: x[1], series: x[2], reps: x[3], rir: x[4], tempo: x[5], descanso: x[6], tecnica: x[7], alternativa: x[8] })) }, i, {}), b = d.base || nuevo();
    return Object.assign({}, b, { n: i + 1, t: d.t, dur: '≈ ' + min + ' min', ex }, igual || !d.base ? {} : { s: g.slice(0, 4).map(k => MUS_LABEL[k]).join(' · '), obj: 'Hoy trabajas ' + conComas(g.map(k => MUS_LABEL[k].toLowerCase())) + '. Anota peso y repeticiones de cada serie.', wu: nuevo().wu });
  }
  function usarBorrador(btn){
    const dias = bor.dias.map(diaFinal), r = Object.assign({}, bor.r, { nombre: bor.nombre }); if (adoptRoutine(r, btn, dias)) { bor = null; pintarEditor(); }
  }
  /** Guarda los cambios del plan en uso. Las series registradas, las notas y las adaptaciones de un día siguen a su ejercicio. */
  function guardarEditor(){
    if (!bor.tocado) return 'No hay cambios que guardar.';
    const dias = bor.dias.map(diaFinal), clas = clasico(), nuevo = planNuevo(), largo = {}; PLAN.forEach(d => { largo[d.n] = d.ex.length; d.ex.forEach((x, i) => marcarEj(d, i)); marcarEj(d, d.ex.length); });
    HC = null; const antes = vivas(), mapaDia = {}, mapaEj = {};
    bor.dias.forEach((d, i) => { if (d.o == null) return; mapaDia[d.o] = i + 1; const m = mapaEj[d.o] = {}; d.ex.forEach((x, k) => { if (x.o != null) m[x.o] = k; }); m[largo[d.o]] = d.ex.length; });
    const hueco = (d, i) => +i >= 90 ? +i : (mapaEj[d] || {})[i];
    // registro
    const prog = {}; Object.keys(S.prog).forEach(w => { const o = prog[w] = {}; Object.keys(S.prog[w] || {}).forEach(k => { const [d, i, j] = k.split('|'), n = mapaDia[d], q = hueco(d, i); if (n && q !== undefined) o[n + '|' + q + '|' + j] = S.prog[w][k]; }); });
    // ajustes
    const over = {}; Object.keys(S.over).forEach(k => {
      const v = S.over[k], p = k.split('|'); let m;
      if (/^\d+\|\d+$/.test(k)) return;   // ya están dentro de cada fila
      if (/^(nota|ready)\|/.test(k)) { if (mapaDia[p[2]]) over[p[0] + '|' + p[1] + '|' + mapaDia[p[2]]] = v; return; }
      if (p[0] === 'hist') { const q = hueco(p[1], p[2]); if (mapaDia[p[1]] && q !== undefined) over['hist|' + mapaDia[p[1]] + '|' + q] = v; return; }
      if (p[0] === 'ses') { if (!mapaDia[p[2]]) return; m = Object.assign({}, v); ['n', 'r', 'sub'].forEach(c => { if (!m[c]) return; const o = {}; Object.keys(m[c]).forEach(i => { const q = hueco(p[2], i); if (q !== undefined) o[q] = m[c][i]; }); if (Object.keys(o).length) m[c] = o; else delete m[c]; }); if (m.n || m.r || m.sub) over['ses|' + p[1] + '|' + mapaDia[p[2]]] = m; return; }
      if (p[0] === 'orden') { const l = x => (x || []).map(q => mapaDia[q]).filter(Boolean); m = { o: l(v.o), f: l(v.f) }; if (m.f.length) over[k] = m; return; }
      over[k] = v;
    });
    if (!nuevo) over['metodo'] = Object.assign({}, S.over['metodo'], { c: clas ? 1 : 0 });
    S.prog = prog; S.over = over; const hoy = PLAN[S.day - 1]; S.day = mapaDia[hoy && hoy.n] || 1;
    setPlan(Object.assign({}, CUSTOM || {}, nuevo ? { v: 2 } : {}, { nombre: bor.nombre, dias, editado: hoyISO() })); HC = null;
    // historial: lo que cambió de sitio se guarda con su sitio nuevo; lo que salió del plan queda archivado
    const ahora = vivas(), cambios = {}, firma = e => e.ej + '|' + e.f + '|' + e.w + '|' + JSON.stringify(e.s), sitio = {}; Object.keys(ahora).forEach(k => { sitio[firma(ahora[k])] = k; });
    Object.keys(antes).forEach(k => { const e = antes[k], q = sitio[firma(e)]; if (q === k) return;
      if (ahora[k] && !q) return;
      if (q) { if (!ahora[k] && S.hist[k]) { delete S.hist[k]; cambios[k] = null; } return; }
      const a = MOTOR.archivar({ [k]: e }, sello(JSON.stringify(e))); for (const c in a) if (!S.hist[c]) { S.hist[c] = a[c]; cambios[c] = a[c]; } if (!a[k] && S.hist[k]) { delete S.hist[k]; cambios[k] = null; } });
    Object.keys(ahora).forEach(k => { if (JSON.stringify(S.hist[k]) !== JSON.stringify(ahora[k])) { S.hist[k] = ahora[k]; cambios[k] = ahora[k]; } });
    histPoner(cambios); persistAll(); persistState(); bor = null; renderAll(); pintarEditor(); mostrarId('plan');
    return 'Guardado.';
  }
  // ---------- alimentación (tools/nutricion-ui.js): diario, alimentos, recetas, objetivos e historial. Los cálculos están en nutricion.js ----------
  const nu = { f: hoyISO(), modo: 'dia', c: 'com', q: '', receta: null, dias: 14 }, NR = () => MOD.nutri.R;
  const nuO = () => NR().o || { cal: 1, agua: 0 }, conCal = () => nuO().cal !== 0;
  const NUTR = [['p', 1, 'Proteína'], ['h', 2, 'Carbohidratos'], ['g', 3, 'Grasa'], ['', 4, 'Fibra']];
  const nEs = n => n == null ? 'sin dato' : n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
  const estadoTxt = e => e && NUT.ESTADOS[e] ? NUT.ESTADOS[e] : '';
  const propios = () => Object.keys(NR()).filter(k => /^[ar]\|/.test(k)).map(k => alimentoDe(k.slice(2))).filter(Boolean);
  /** Alimento por identificador: biblioteca, propio o receta. */
  function alimentoDe(id){
    const b = NUT.porId(id); if (b) return b; const a = NR()['a|' + id]; if (a) return Object.assign({ id, propio: 1 }, a);
    const r = NR()['r|' + id]; if (!r) return null; const c = NUT.receta(r); return { id, n: r.n, v: c.v, e: 'h', u: [['porción', c.racion]], receta: 1 };
  }
  const resumenLinea = (v, g) => { const p = NUT.sumar([{ v, g }]); return (conCal() && v[0] !== null ? p.t[0] + ' kcal · ' : '') + 'P ' + (v[1] === null ? '–' : nEs(p.t[1])) + ' · C ' + (v[2] === null ? '–' : nEs(p.t[2])) + ' · G ' + (v[3] === null ? '–' : nEs(p.t[3])); };
  const nuIr = (modo, extra) => { Object.assign(nu, { frec: null }, extra || {}, { modo }); pintarNutri(true); };
  const campoN = (txt, valor, o) => { const i = el(o && o.lista ? 'select' : 'input'), x = o || {}; if (x.lista) x.lista.forEach(([v, t]) => { const q = el('option', null, t); q.value = v; if (String(v) === String(valor)) q.selected = true; i.append(q); }); else { i.value = valor == null ? '' : String(valor).replace('.', x.txt ? '.' : ','); if (!x.txt) i.inputMode = 'decimal'; i.maxLength = x.max || 10; if (x.ph) i.placeholder = x.ph; i.autocomplete = 'off'; } if (x.id) i.id = x.id; return { n: nodo('label', 'campo', el('span', null, txt), i), i }; };
  const cabecera = (titulo, atras) => { const h = el('h3', null, titulo); h.tabIndex = -1; return nodo('div', 'nu-cab', boton('Volver', 'btn', () => nuIr(atras || 'dia')), h); };

  function pintarNutri(foco){
    const box = $('#nutriBody'); if (!box) return; const act = document.activeElement, clave = act && act.dataset && box.contains(act) ? act.dataset.nu : '';
    const puerta = modPuerta('nutri', ['Lleva tu diario de alimentación', 'Anota lo que comes con alimentos mexicanos, los tuyos o tus recetas. Los objetivos y las calorías son opcionales: puedes ocultarlos.']);
    if (puerta) { box.replaceChildren(puerta); return; }
    // Mientras se escribe en un formulario no se vuelve a dibujar por un guardado en segundo plano
    if (!foco && nu.pintado === nu.modo && (nu.modo !== 'dia' || nu.frec && clave === 'frec')) { const a = $('#nutriAviso'); if (a) a.textContent = MOD.nutri.aviso; return; }
    const aviso = el('p', 'tnote'); aviso.id = 'nutriAviso'; aviso.setAttribute('role', 'status'); aviso.textContent = MOD.nutri.aviso;
    box.replaceChildren(aviso, ...({ dia: nuDia, anadir: nuAnadir, porcion: nuPorcion, alimento: nuAlimento, receta: nuReceta, mios: nuMios, historial: nuHistorial, ajustes: nuAjustes }[nu.modo])()); nu.pintado = nu.modo;
    if (foco) { const h = box.querySelector('h3'); if (nu.modo !== 'dia' && h) { h.focus({ preventScroll: true }); $('#nutricion').scrollIntoView(); } } else if (clave) { const n = box.querySelector('[data-nu="' + clave + '"]'); if (n) n.focus({ preventScroll: true }); }
  }
  MOD.nutri.oye.push(() => pintarNutri());

  // ----- el día -----
  function tarjetaTotales(s, o){
    const card = el('article', 'tarjeta nu-tot'); if (conCal()) card.append(nodo('p', 'nu-kcal', el('b', 'nu-n', fmt(s.t[0])), el('span', null, 'kcal' + (o.k ? ' de ' + fmt(o.k) : ''))));
    const dl = el('dl', 'nu-mac'); NUTR.forEach(([k, i, t]) => { const obj = k && o[k], d = el('div'); d.append(el('dt', null, t), el('dd', 'nu-n', s.n && s.falta[i] === s.n ? 'sin dato' : nEs(s.t[i]) + ' g' + (obj ? ' de ' + obj : ''))); if (obj) { const b = el('div', 'barra'), j = el('i'); j.style.width = Math.min(100, s.t[i] / obj * 100) + '%'; b.setAttribute('aria-hidden', 'true'); b.append(j); d.append(b); } dl.append(d); });
    card.append(dl); const f = NUTR.filter(([, i]) => s.falta[i]).map(([, i, t]) => t.toLowerCase() + ' (' + plural(s.falta[i], 'alimento', 'alimentos') + ')'); if (conCal() && s.falta[0]) f.unshift('calorías (' + plural(s.falta[0], 'alimento', 'alimentos') + ')');
    if (f.length) card.append(el('p', 'tnote', 'Total incompleto: faltan datos de ' + f.join(', ') + '.')); return card;
  }
  /** Nombre de una comida frecuente. Lo escrito vive en nu.frec para que otro redibujado del día no lo borre. */
  function lineaFrecuente(l){
    const i = campoN('Nombre de la comida', nu.frec.t, { txt: 1, max: 80 }); i.i.dataset.nu = 'frec'; i.i.addEventListener('input', () => { if (nu.frec) nu.frec.t = i.i.value; });
    return nodo('div', 'nu-linea', i.n, boton('Guardar', 'btn', () => { const n = i.i.value.trim(); if (!n) return i.i.focus(); nu.frec = null; nu.msg = 'Guardada en tus comidas frecuentes.'; modPoner('nutri', { ['c|' + modId()]: { n, i: l.map(({ k, c, ...r }) => r) } }); }));
  }
  function nuDia(){
    const hoy = hoyISO(), o = nuO(), lista = NUT.deDia(NR(), nu.f), f = el('input'); f.type = 'date'; f.value = nu.f; f.max = hoy; f.setAttribute('aria-label', 'Día'); f.dataset.nu = 'fecha'; f.addEventListener('change', () => { if (/^\d{4}-\d\d-\d\d$/.test(f.value) && f.value <= hoy) nuFecha(f.value); });
    const ir = (t, l, n) => { const b = boton(t, 'btn ed-ic', () => nuFecha(NUT.masDias(nu.f, n))); b.setAttribute('aria-label', l); b.dataset.nu = 'ir' + n; b.disabled = n > 0 && nu.f >= hoy; return b; };
    const h = el('h3', null, nu.f === hoy ? 'Hoy' : nu.f === NUT.masDias(hoy, -1) ? 'Ayer' : fechaLarga(nu.f)); h.setAttribute('aria-live', 'polite');
    const partes = [nodo('div', 'nu-dia', ir('‹', 'Día anterior', -1), h, ir('›', 'Día siguiente', 1), f), tarjetaTotales(NUT.sumar(lista), o)];
    if (nu.msg) { partes.push(el('p', 'tnote', nu.msg)); nu.msg = ''; }
    const grid = el('div', 'nu-comidas');
    Object.entries(NUT.COMIDAS).forEach(([c, t]) => {
      const l = lista.filter(x => x.c === c), ul = el('ul'), s = NUT.sumar(l), art = nodo('article', 'tarjeta nu-comida', nodo('div', 'nu-ch', el('h4', null, t), l.length && conCal() ? el('span', 'nu-n', fmt(s.t[0]) + ' kcal') : null), ul);
      l.forEach(x => { const b = boton('', 'nu-item', () => nuIr('porcion', { ali: { id: x.a || '', n: x.n, v: x.v, e: x.e || '', u: (alimentoDe(x.a || '') || {}).u || [] }, edita: x.k, destino: 'dia', c, q0: x })); b.append(el('b', null, x.n), el('span', null, (x.u ? nEs(x.q) + ' ' + x.u + ' · ' : '') + nEs(x.g) + ' g'), el('small', null, resumenLinea(x.v, x.g))); ul.append(nodo('li', null, b)); });
      const mas = boton('Añadir', 'btn', () => nuIr('anadir', { c, q: '', destino: 'dia' })); mas.setAttribute('aria-label', 'Añadir a ' + t.toLowerCase()); mas.dataset.nu = 'mas' + c;
      const pie = nodo('div', 'acciones', mas); if (l.length > 1) pie.append(nu.frec && nu.frec.c === c ? lineaFrecuente(l) : boton('Guardar como comida frecuente', 'link', () => { nu.frec = { c, t }; pintarNutri(); const i = $('#nutriBody [data-nu="frec"]'); if (i) i.focus(); }));
      art.append(pie); grid.append(art);
    });
    partes.push(grid);
    if (o.agua) partes.push(nuAgua(o));
    partes.push(nodo('nav', 'atajos', boton('Historial', 'btn', () => nuIr('historial')), boton('Mis alimentos y recetas', 'btn', () => nuIr('mios')), boton('Objetivos y ajustes', 'btn', () => nuIr('ajustes'))));
    return partes;
  }
  async function nuFecha(f){ nu.f = f; nu.frec = null; if (MOD.nutri.desde && f < MOD.nutri.desde) { pintarNutri(); if (!await modAtras('nutri', NUT.masDias(f, -31))) nu.msg = 'No se pudo leer ese día. Revisa tu conexión.'; } pintarNutri(); }
  function nuAgua(o){
    const k = 'h|' + nu.f, ml = (NR()[k] || {}).ml || 0, pon = n => modPoner('nutri', { [k]: n > 0 ? { ml: Math.min(10000, n) } : null });
    const b = (t, n, l) => { const x = boton(t, 'btn', () => pon(ml + n)); x.setAttribute('aria-label', l); x.dataset.nu = 'agua' + n; x.disabled = n < 0 && !ml; return x; };
    return nodo('article', 'tarjeta nu-agua', nodo('div', 'nu-ch', el('h4', null, 'Agua y otras bebidas'), el('span', 'nu-n', fmt(ml) + ' ml' + (o.a ? ' de ' + fmt(o.a) : ''))), nodo('div', 'acciones', b('+ 250 ml', 250, 'Añadir un vaso de 250 mililitros'), b('+ 500 ml', 500, 'Añadir medio litro'), b('− 250 ml', -250, 'Quitar 250 mililitros')));
  }

  // ----- añadir -----
  function recientes(){
    const n = {}, ult = {}; Object.keys(NR()).filter(k => k.startsWith('d|') && k.slice(2, 12) >= NUT.masDias(hoyISO(), -30)).sort().forEach(k => { const a = NR()[k].a; if (a) { n[a] = (n[a] || 0) + 1; ult[a] = NR()[k]; } });
    const fav = Object.keys(NR()).filter(k => k.startsWith('f|')).map(k => k.slice(2)); return { ult, ids: fav.concat(Object.keys(n).filter(a => !fav.includes(a)).sort((a, b) => n[b] - n[a])).filter(a => alimentoDe(a)).slice(0, 20) };
  }
  function filaAli(a, ult){
    const b = boton('', 'nu-item', () => nuIr('porcion', { ali: a, edita: null, q0: ult || null })), fav = !!NR()['f|' + a.id], e = estadoTxt(a.e);
    b.append(el('b', null, a.n), el('span', null, [a.receta ? 'receta tuya' : e, a.propio ? 'alimento tuyo' : ''].filter(Boolean).join(' · ')), el('small', null, 'Por 100 g: ' + resumenLinea(a.v, 100)));
    const s = boton(fav ? '★' : '☆', 'btn ed-ic', () => { modPoner('nutri', { ['f|' + a.id]: fav ? null : { t: 1 } }); s.replaceWith(filaAli(a, ult).querySelector('.ed-ic')); }); s.setAttribute('aria-label', (fav ? 'Quitar de favoritos: ' : 'Marcar como favorito: ') + a.n); s.setAttribute('aria-pressed', String(fav)); return nodo('li', 'nu-fila', b, s);
  }
  function nuAnadir(){
    const enReceta = nu.destino === 'receta', q = el('input'), ul = el('ul', 'nu-lista'), cuenta = el('p', 'tnote'); q.type = 'search'; q.placeholder = 'Nopal, tortilla, pollo…'; q.value = nu.q; q.id = 'nuBusca'; cuenta.setAttribute('role', 'status');
    const lista = () => { nu.q = q.value; ul.replaceChildren(); if (q.value.trim()) { const r = NUT.buscar(q.value, propios()); cuenta.textContent = r.length ? plural(r.length, 'resultado', 'resultados') : 'Sin resultados. Puedes escribirlo tú con los datos de la etiqueta.'; r.slice(0, 30).forEach(a => ul.append(filaAli(a))); } else { const r = recientes(); cuenta.textContent = r.ids.length ? 'Tus favoritos y lo que más anotas' : 'Escribe el nombre de un alimento. Hay ' + NUT.ALIMENTOS.length + ' en la biblioteca.'; r.ids.forEach(id => ul.append(filaAli(alimentoDe(id), r.ult[id]))); } };
    q.addEventListener('input', lista); lista();
    const partes = [cabecera(enReceta ? 'Añadir ingrediente' : 'Añadir a ' + NUT.COMIDAS[nu.c].toLowerCase(), enReceta ? 'receta' : 'dia'), nodo('label', 'campo', el('span', null, 'Buscar alimento'), q), nodo('div', 'acciones', boton('Escribir un alimento', 'btn', () => nuIr('alimento', { editaA: null, sugerido: q.value.trim() })))];
    if (!enReceta) {
      const ayer = NUT.masDias(nu.f, -1), la = NUT.deDia(NR(), ayer).filter(x => x.c === nu.c), mete = l => { const c = {}; l.forEach((x, i) => { const { k, c: _, ...r } = x; c['d|' + nu.f + '|' + modId() + i.toString(36)] = Object.assign({ c: nu.c }, r); }); modPoner('nutri', c); nuIr('dia'); };
      if (la.length) partes[2].append(boton('Copiar lo del día anterior (' + la.length + ')', 'btn', () => mete(la)));
      const fr = Object.keys(NR()).filter(k => k.startsWith('c|')); if (fr.length) partes.push(nodo('div', 'nu-frec', el('h4', null, 'Comidas frecuentes'), nodo('div', 'acciones', ...fr.map(k => boton(NR()[k].n + ' (' + NR()[k].i.length + ')', 'btn', () => mete(NR()[k].i))))));
    }
    partes.push(cuenta, ul); return partes;
  }
  function nuPorcion(){
    const a = nu.ali, e = nu.q0, unidades = (a.u || []).map((u, i) => [i, u[0] + ' (' + nEs(u[1]) + ' g)']).concat([['', 'gramos']]);
    let ini = ['1', 0]; if (!(a.u || []).length) ini = ['100', '']; if (e) { const i = (a.u || []).findIndex(u => u[0] === e.u); ini = i >= 0 ? [e.q, i] : [e.g, '']; }
    const q = campoN('Cantidad', ini[0], { id: 'nuCant' }), u = campoN('Medida', ini[1], { lista: unidades }), v = el('p', 'nu-previa'), err = el('p', 'tnote'); v.setAttribute('aria-live', 'polite'); err.setAttribute('role', 'alert');
    const c = nu.destino === 'dia' && campoN('Comida', nu.c, { lista: Object.entries(NUT.COMIDAS) });
    const calc = () => { const g = NUT.gramos(a, q.i.value, u.i.value); v.textContent = g === null ? '' : nEs(g) + ' g · ' + resumenLinea(a.v, g); return g; }; [q, u].forEach(x => x.i.addEventListener('input', () => { err.textContent = ''; calc(); })); calc();
    const guarda = () => {
      const g = calc(); if (g === null) { err.textContent = 'Escribe una cantidad mayor que 0 y de hasta 5000 g.'; q.i.focus(); return; }
      const d = { n: a.n, g, v: a.v }; if (a.id) d.a = a.id; if (a.e) d.e = a.e; if (u.i.value !== '') { d.u = a.u[+u.i.value][0]; d.q = Math.round(NUT.num(q.i.value) * 100) / 100; }
      if (nu.destino === 'receta') { if (nu.editaI != null) nu.receta.i[nu.editaI] = d; else nu.receta.i.push(d); return nuIr('receta'); }
      modPoner('nutri', { [nu.edita || 'd|' + nu.f + '|' + modId()]: Object.assign({ c: c.i.value }, d) }); nuIr('dia');
    };
    const card = nodo('article', 'tarjeta nu-form', el('p', null, estadoTxt(a.e) ? 'Valores del alimento ' + estadoTxt(a.e) + '. ' + (a.e === 'c' ? 'Pésalo antes de cocinarlo.' : a.e === 'h' ? 'Pésalo ya cocinado.' : '') : 'No se indicó si está crudo o cocido.'), nodo('div', 'nu-campos', q.n, u.n, c && c.n), v, err,
      nodo('div', 'acciones', boton(nu.edita || nu.editaI != null ? 'Guardar' : 'Añadir', 'btn gold', guarda), nu.edita && boton('Quitar', 'btn', () => { modPoner('nutri', { [nu.edita]: null }); nuIr('dia'); }), nu.editaI != null && nu.destino === 'receta' && boton('Quitar', 'btn', () => { nu.receta.i.splice(nu.editaI, 1); nuIr('receta'); })));
    q.i.addEventListener('keydown', x => { if (x.key === 'Enter') guarda(); });
    const b = NUT.porId(a.id); if (b) card.append(el('p', 'tnote', 'Fuente: ' + NUT.FUENTE.nombre + ', n.º ' + a.id.slice(1) + ' («' + b.d + '»).'));
    return [cabecera(a.n, nu.edita ? 'dia' : nu.editaI != null ? 'receta' : 'anadir'), card];
  }

  // ----- alimentos y recetas propios -----
  function nuAlimento(){
    const k = nu.editaA, a = k ? NR()[k] : { n: nu.sugerido || '', v: [null, null, null, null, null], e: '', u: [] }, err = el('p', 'tnote'), av = el('p', 'tnote'); err.setAttribute('role', 'alert'); av.setAttribute('role', 'status');
    const n = campoN('Nombre', a.n, { txt: 1, max: 120 }), e = campoN('Estado', a.e, { lista: [['', 'Sin indicar'], ['c', 'Crudo'], ['h', 'Cocido'], ['l', 'Listo para comer']] }), por = campoN('Los valores son por', '100', { lista: [['100', '100 g'], ['x', 'una porción de…']] }), pg = campoN('Gramos de la porción', '', {});
    pg.n.hidden = true; por.i.addEventListener('change', () => { pg.n.hidden = por.i.value === '100'; });
    const c = ['Calorías (kcal)', 'Proteína (g)', 'Carbohidratos (g)', 'Grasa (g)', 'Fibra (g)'].map((t, i) => campoN(t, a.v[i], {})), un = campoN('Medida propia (opcional)', (a.u[0] || [])[0] || '', { txt: 1, max: 40, ph: 'pieza, rebanada, vaso' }), ug = campoN('Gramos de esa medida', (a.u[0] || [])[1], {});
    const lee = () => { const v = c.map(x => x.i.value.trim()); return por.i.value === '100' ? NUT.vector(v.map(x => x === '' ? null : NUT.num(x) === null ? 'x' : x)) : NUT.desdePorcion(v, pg.i.value); };
    c.concat(pg).forEach(x => x.i.addEventListener('input', () => { const v = lee(); av.textContent = v ? NUT.avisoVector(v) : ''; }));
    const guarda = () => {
      const v = lee(), nom = n.i.value.trim(); if (!nom) { err.textContent = 'Escribe un nombre.'; return n.i.focus(); } if (!v) { err.textContent = 'Revisa los valores: hace falta al menos uno de los cuatro primeros, y en 100 g no puede haber más de 100 g de nutrientes. Deja vacío lo que no sepas.'; return c[0].i.focus(); }
      const g = NUT.num(ug.i.value), u = un.i.value.trim(); if (u && !(g > 0 && g <= 5000)) { err.textContent = 'Indica cuántos gramos pesa esa medida.'; return ug.i.focus(); }
      const id = k ? k.slice(2) : modId(), d = { n: nom, v, e: e.i.value, u: u ? [[u, Math.round(g * 10) / 10]] : [] }; modPoner('nutri', { ['a|' + id]: d }); if (k) nuIr('mios'); else nuIr('porcion', { ali: Object.assign({ id, propio: 1 }, d), edita: null, q0: null });
    };
    return [cabecera(k ? 'Editar alimento' : 'Escribir un alimento', k ? 'mios' : 'anadir'), nodo('article', 'tarjeta nu-form', el('p', null, 'Copia los datos de la etiqueta. Lo que no venga, déjalo vacío: se mostrará como «sin dato», no como cero.'), nodo('div', 'nu-campos', n.n, e.n, por.n, pg.n), nodo('div', 'nu-campos', ...c.map(x => x.n)), nodo('div', 'nu-campos', un.n, ug.n), av, err, nodo('div', 'acciones', boton('Guardar', 'btn gold', guarda)))];
  }
  function nuReceta(){
    const r = nu.receta, n = campoN('Nombre de la receta', r.n, { txt: 1, max: 120 }), t = campoN('Peso ya cocinada (g, opcional)', r.tot, {}), p = campoN('Porciones', r.rac || 1, {}), err = el('p', 'tnote'), res = el('div'), ul = el('ul', 'nu-lista'); err.setAttribute('role', 'alert'); res.setAttribute('aria-live', 'polite');
    const lee = () => { r.n = n.i.value.trim(); const a = NUT.num(t.i.value), b = NUT.num(p.i.value); if (a > 0) r.tot = a; else delete r.tot; r.rac = b >= 1 && b <= 50 ? b : 1; };
    const calc = () => { lee(); res.replaceChildren(); if (!r.i.length) return; const c = NUT.receta(r); res.append(el('p', 'nu-previa', 'Por porción (' + nEs(c.racion) + ' g): ' + resumenLinea(c.v, c.racion)), el('p', 'tnote', r.tot ? 'Repartido sobre el peso cocinado.' : 'Usa el peso de los ingredientes (' + nEs(c.crudo) + ' g). Al cocinar cambia el agua: si pesas el plato terminado, la porción será más exacta.')); }; [n, t, p].forEach(x => x.i.addEventListener('input', calc));
    r.i.forEach((x, i) => { const b = boton('', 'nu-item', () => { lee(); nuIr('porcion', { ali: { id: x.a || '', n: x.n, v: x.v, e: x.e || '', u: (alimentoDe(x.a || '') || {}).u || [] }, edita: null, editaI: i, destino: 'receta', q0: x }); }); b.append(el('b', null, x.n), el('span', null, nEs(x.g) + ' g'), el('small', null, resumenLinea(x.v, x.g))); ul.append(nodo('li', null, b)); }); calc();
    const guarda = () => { lee(); if (!r.n) { err.textContent = 'Escribe un nombre.'; return n.i.focus(); } if (!r.i.length) { err.textContent = 'Añade al menos un ingrediente.'; return; } const { k, ...d } = r; modPoner('nutri', { [k || 'r|' + modId()]: d }); nuIr('mios'); };
    return [cabecera(r.k ? 'Editar receta' : 'Nueva receta', 'mios'), nodo('article', 'tarjeta nu-form', n.n, el('h4', null, 'Ingredientes'), r.i.length ? ul : el('p', 'tnote', 'Todavía no hay ingredientes.'), r.i.length < 40 && nodo('div', 'acciones', boton('Añadir ingrediente', 'btn', () => { lee(); nuIr('anadir', { destino: 'receta', q: '', editaI: null }); })), nodo('div', 'nu-campos', t.n, p.n), res, err, nodo('div', 'acciones', boton('Guardar receta', 'btn gold', guarda)))];
  }
  function nuMios(){
    const R = NR(), de = p => Object.keys(R).filter(k => k.startsWith(p + '|')).sort((a, b) => R[a].n.localeCompare(R[b].n, 'es')), quitar = (k, t) => { const b = boton('Borrar', 'link', () => { if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez'; return; } const c = { [k]: null }; if (R['f|' + k.slice(2)]) c['f|' + k.slice(2)] = null; modPoner('nutri', c); nuIr('mios'); }); b.setAttribute('aria-label', 'Borrar ' + t); return b; };
    const sec = (t, p, vacio, fila) => { const l = de(p), ul = el('ul', 'nu-lista'); l.forEach(k => ul.append(nodo('li', 'nu-fila', fila(k), quitar(k, R[k].n)))); return nodo('article', 'tarjeta nu-form', el('h4', null, t), l.length ? ul : el('p', 'tnote', vacio)); };
    const item = (t, d, fn) => { const b = boton('', 'nu-item', fn); b.append(el('b', null, t), el('span', null, d)); return b; };
    const rec = sec('Recetas', 'r', 'Una receta junta varios ingredientes y calcula cada porción.', k => item(R[k].n, plural(R[k].i.length, 'ingrediente', 'ingredientes') + ' · ' + plural(R[k].rac, 'porción', 'porciones'), () => nuIr('receta', { receta: Object.assign(JSON.parse(JSON.stringify(R[k])), { k }) }))); rec.append(nodo('div', 'acciones', boton('Nueva receta', 'btn', () => nuIr('receta', { receta: { n: '', i: [], rac: 1 } }))));
    return [cabecera('Mis alimentos y recetas'), el('p', 'tnote', 'Borrar algo de aquí no cambia lo que ya anotaste en tu diario.'), rec, sec('Alimentos', 'a', 'Aquí aparecen los alimentos que escribas tú.', k => item(R[k].n, 'Por 100 g: ' + resumenLinea(R[k].v, 100), () => nuIr('alimento', { editaA: k }))),
      sec('Comidas frecuentes', 'c', 'Guárdalas desde tu diario cuando una comida tenga dos alimentos o más.', k => nodo('div', 'nu-item', el('b', null, R[k].n), el('span', null, R[k].i.map(x => x.n).join(', '))))];
  }

  // ----- historial -----
  function nuHistorial(){
    const hoy = hoyISO(), R = NR(), sem = NUT.resumen(R, hoy, 7), mes = NUT.resumen(R, hoy, 28), ini = NUT.masDias(hoy, 1 - nu.dias), dias = [...new Set(Object.keys(R).filter(k => k.startsWith('d|')).map(k => k.slice(2, 12)))].filter(f => f >= ini).sort(), sumas = dias.map(f => ({ f, s: NUT.sumar(NUT.deDia(R, f)) }));
    const que = nu.que || (conCal() ? '0' : '1'), i = +que, NOM = ['Calorías', 'Proteína', 'Carbohidratos', 'Grasa', 'Fibra'], ops = NOM.map((t, k) => [k, t]).filter(x => x[0] || conCal());
    const media = (t, r) => nodo('article', 'tarjeta nu-media', el('h4', null, t), r.dias ? nodo('dl', 'nu-mac', ...ops.map(([k, n]) => nodo('div', null, el('dt', null, n), el('dd', 'nu-n', nEs(r.media[k]) + (k ? ' g' : ' kcal'))))) : el('p', 'tnote', 'Sin registros.'), el('p', 'tnote', r.dias ? 'Media de los ' + plural(r.dias, 'día anotado', 'días anotados') + ' de ' + r.de + '. Los días vacíos no cuentan.' + (r.agua ? ' Bebida: ' + fmt(r.agua) + ' ml al día (' + plural(r.diasAgua, 'día', 'días') + ').' : '') : ''));
    const partes = [cabecera('Historial'), nodo('div', 'nu-medias', media('Últimos 7 días', sem), media('Últimos 28 días', mes))];
    if (!dias.length) { partes.push(vacio_('Aún no hay días anotados', 'Cuando registres comidas verás aquí tus medias y cada día.')); } else {
      const pts = sumas.filter(x => x.s.falta[i] < x.s.n).map(x => ({ f: x.f, v: x.s.t[i] })), sel = campoN('Ver', que, { lista: ops }); sel.i.addEventListener('change', () => nuIr('historial', { que: sel.i.value })); partes.push(nodo('article', 'tarjeta nu-form', sel.n, pts.length > 1 ? grafica(pts, NOM[i] + ' por día', i ? 'g' : 'kcal', ['día', 'días']) : el('p', 'tnote', 'La gráfica aparece con dos días anotados.')));
      const tb = el('tbody'), th = nodo('tr', null, ...['Día'].concat(ops.map(x => x[1])).map(t => { const c = el('th', null, t); c.scope = 'col'; return c; })); sumas.slice().reverse().forEach(x => { const b = boton(fechaLarga(x.f), 'link', () => { nu.f = x.f; nuIr('dia'); }); tb.append(nodo('tr', null, nodo('td', null, b), ...ops.map(([k]) => el('td', 'num', x.s.falta[k] === x.s.n ? '–' : nEs(x.s.t[k]) + (x.s.falta[k] ? '*' : ''))))); });
      partes.push(nodo('div', 'tbl', nodo('table', null, nodo('thead', null, th), tb))); if (sumas.some(x => x.s.falta.some(Boolean))) partes.push(el('p', 'tnote', '* Faltan datos de algún alimento de ese día.'));
    }
    partes.push(nodo('div', 'acciones', boton('Ver días anteriores', 'btn', async b => { b.disabled = true; nu.dias += 30; if (await modAtras('nutri', NUT.masDias(hoy, -nu.dias))) nuIr('historial'); else { nu.dias -= 30; b.disabled = false; b.textContent = 'No se pudieron leer. Reintentar'; } }))); return partes;
  }

  // ----- objetivos, mantenimiento y ajustes -----
  function nuAjustes(){
    const o = nuO(), err = el('p', 'tnote'), av = el('div'); err.setAttribute('role', 'alert'); av.setAttribute('role', 'status'); const chk = (t, v) => { const i = el('input'); i.type = 'checkbox'; i.checked = v; return { n: nodo('label', 'mas-chk', i, el('span', null, t)), i }; }, cal = chk('Mostrar calorías', conCal()), agua = chk('Llevar también el agua y otras bebidas', !!o.agua);
    const c = [['k', 'Calorías (kcal)'], ['p', 'Proteína (g)'], ['h', 'Carbohidratos (g)'], ['g', 'Grasa (g)'], ['a', 'Bebida (ml)']].map(([k, t]) => [k, campoN(t, o[k], { max: 5, ph: 'sin objetivo' })]); const ver = () => { c[0][1].n.hidden = !cal.i.checked; c[4][1].n.hidden = !agua.i.checked; }; [cal, agua].forEach(x => x.i.addEventListener('change', ver)); ver();
    const guarda = () => { const x = { cal: cal.i.checked, agua: agua.i.checked, m: nuO().m }; c.forEach(([k, f]) => { x[k] = f.i.value.trim(); }); const r = NUT.objetivo(x); err.textContent = r.errores.join(' '); if (r.errores.length) return; r.o.agua = agua.i.checked ? 1 : 0; modPoner('nutri', { o: r.o }); av.replaceChildren(el('p', 'tnote', 'Guardado.'), ...r.avisos.map(t => el('p', 'alerta', t))); };
    const obj = nodo('article', 'tarjeta nu-form', el('h4', null, 'Objetivos'), el('p', null, 'Todo es opcional. La app no elige cifras por ti: si tienes unas, ponlas aquí.'), cal.n, agua.n, nodo('div', 'nu-campos', ...c.map(x => x[1].n)), err, av, nodo('div', 'acciones', boton('Guardar ajustes', 'btn gold', guarda)));
    return [cabecera('Objetivos y ajustes'), obj, nuEnergia(), nodo('article', 'tarjeta nu-form', el('h4', null, 'De dónde salen los datos'), el('p', null, NUT.FUENTE.nombre + ' (base pública del Departamento de Agricultura de Estados Unidos). ' + NUT.FUENTE.nota), el('p', 'tnote', NUT.FUENTE.cita),
      NUT.fuentes().includes('codigo') ? null : el('p', 'tnote', 'Leer códigos de barras y reconocer alimentos en fotos no está disponible: haría falta conectar un servicio externo.')), nodo('article', 'tarjeta nu-form', modPrivacidad('nutri'))];
  }
  function nuEnergia(){
    const det = el('details', 'tarjeta nu-ener'), out = el('div'); det.append(el('summary', null, 'Estimar mi mantenimiento (opcional)')); out.setAttribute('aria-live', 'polite'); const kg0 = SALUD && S.body.length ? S.body[S.body.length - 1].kg : '';
    const ok = el('input'); ok.type = 'checkbox'; const s = campoN('Sexo para la fórmula', '', { lista: [['', 'Elige'], ['h', 'Hombre'], ['m', 'Mujer']] }), e = campoN('Edad', '', {}), k = campoN('Peso (kg)', kg0, {}), cm = campoN('Estatura (cm)', '', {}), a = campoN('Actividad', '1.55', { lista: NUT.ACTIVIDAD });
    const muestra = (r, t) => { out.replaceChildren(el('p', 'nu-previa', 'Entre ' + fmt(r.desde) + ' y ' + fmt(r.hasta) + ' kcal al día'), el('p', 'tnote', t), boton('Usar ' + fmt(r.centro) + ' kcal como referencia', 'btn', () => { modPoner('nutri', { o: Object.assign({}, nuO(), { m: r.centro }) }); out.append(el('p', 'tnote', 'Guardada. Solo sirve para avisarte si tu objetivo se aleja mucho; no se convierte en objetivo.')); })); };
    det.append(el('p', null, 'Es la energía con la que tu peso se mantendría más o menos estable. Dos personas iguales sobre el papel pueden necesitar cantidades bastante distintas.'), nodo('label', 'mas-chk', ok, el('span', null, 'Tengo 18 años o más, no estoy en embarazo ni lactancia, y no tengo una enfermedad ni un trastorno de la alimentación. Si no es tu caso, consulta a un profesional: esta fórmula no te sirve.')), nodo('div', 'nu-campos', s.n, e.n, k.n, cm.n, a.n),
      nodo('div', 'acciones', boton('Calcular', 'btn', () => { if (!ok.checked) { out.replaceChildren(el('p', 'alerta', 'Marca la casilla para continuar. Si no se cumple, consulta a un profesional de la nutrición.')); return; } const r = NUT.energia({ adulto: true, sexo: s.i.value, edad: e.i.value, kg: k.i.value, cm: cm.i.value, actividad: a.i.value }); if (!r) { out.replaceChildren(el('p', 'alerta', 'Revisa los datos: edad de 18 a 80, peso de 35 a 250 kg y estatura de 130 a 220 cm.')); return; } muestra(r, 'Fórmula de Mifflin-St Jeor (1990) por tu nivel de actividad, con un margen del 10 %. No es una medición ni un objetivo. Estos datos no se guardan.'); }),
        boton('Estimar con mi diario', 'btn', () => { const r = SALUD ? NUT.energiaObservada(NR(), S.body, hoyISO()) : null; if (!r) { out.replaceChildren(el('p', 'tnote', 'Hacen falta, en los últimos 28 días, 14 días anotados sin alimentos con calorías desconocidas y 4 pesajes repartidos en dos semanas' + (SALUD ? '.' : ', y tu autorización para usar medidas corporales.'))); return; } muestra(r, 'Según ' + r.dias + ' días anotados y ' + r.pesos + ' pesajes. Si olvidaste anotar cosas, saldrá más bajo de lo real.'); })), out); return det;
  }
  // ---------- descanso y recuperación (tools/descanso-ui.js): diario opcional, tendencias y propuesta para hoy. Las reglas están en motor.js ----------
  const de = { f: hoyISO(), ver: 'h' }, DESC = [['cal', 'Calidad del descanso', ['Muy mala', 'Mala', 'Normal', 'Buena', 'Muy buena']], ['fat', 'Fatiga', ['Nada', 'Poca', 'Media', 'Alta', 'Muy alta']], ['est', 'Estrés', ['Nada', 'Poco', 'Medio', 'Alto', 'Muy alto']], ['mus', 'Músculos cargados', ['Nada', 'Poco', 'Medio', 'Mucho', 'Muchísimo']]];
  const deNom = { h: 'Horas de sueño', cal: 'Calidad', fat: 'Fatiga', est: 'Estrés', mus: 'Músculos cargados' };
  function ponerDescanso(f, k, v){ const n = Object.assign({}, MOD.desc.R[f] || {}); if (v === null || n[k] === v) delete n[k]; else n[k] = v; modPoner('desc', { [f]: Object.keys(n).length ? n : null }); if (typeof renderMotor === 'function') { renderMotor(); renderSession(); } }
  function ponReady(w, dn, v){ (RECUP ? S.over : memReady)['ready|' + w + '|' + dn] = v; persistPlan(); renderSession(); renderHoy(); }
  /** Lo que se propone para hoy, con el motivo y la decisión en manos de la persona. */
  function tarjetaPropuesta(enHoy){
    const p = propuestaDeHoy(), d = nextDay(S.week), hoy = hoyISO(); if (p.accion === 'normal') return enHoy || !p.motivos.length ? null : nodo('article', 'tarjeta', el('h4', null, 'Para hoy'), el('p', null, 'Anotaste que ' + unirY(p.motivos) + '. ' + p.texto));
    if (enHoy && pref('descanso-no') === hoy) return null; const hecho = d && readyOf(S.week, d.n) === 'mal', des = pref('descanso-hoy') === hoy;
    const c = nodo('article', 'tarjeta de-prop', el('h3', null, des ? 'Hoy descansas' : hecho ? 'Sesión más ligera' : p.accion === 'descansar' ? 'Quizá hoy convenga descansar' : 'Quizá hoy convenga aflojar'));
    if (des) { c.append(el('p', null, 'Tu sesión sigue en la lista para cuando vuelvas. Descansar no resta nada a tu constancia semanal.'), nodo('div', 'acciones', boton('Al final entreno', 'btn', () => { ponPref('descanso-hoy', ''); renderHoy(); pintarDescanso(true); }))); return c; }
    c.append(el('p', null, 'Anotaste que ' + unirY(p.motivos) + '. ' + p.texto)); const a = el('div', 'acciones');
    if (d && !hecho && !isDeload(S.week)) a.append(boton('Hacer la sesión más ligera', p.accion === 'reducir' ? 'btn gold' : 'btn', () => { ponReady(S.week, d.n, 'mal'); pintarDescanso(true); }));
    if (hecho) a.append(boton('Volver a la sesión normal', 'btn', () => { ponReady(S.week, d.n, 'normal'); pintarDescanso(true); }));
    a.append(boton('Descansar hoy', p.accion === 'descansar' && !hecho ? 'btn gold' : 'btn', () => { ponPref('descanso-hoy', hoy); renderHoy(); pintarDescanso(true); })); if (enHoy && !hecho) a.append(boton('Entrenar como estaba previsto', 'btn', () => { ponPref('descanso-no', hoy); renderHoy(); }));
    c.append(a, el('p', 'tnote', MOTOR.AVISO_RECUPERACION)); return c;
  }
  const unirY = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0] || 'estás cansado';
  function pintarDescanso(forzar){
    const box = $('#descansoBody'); if (!box) return; const act = document.activeElement, clave = act && box.contains(act) ? act.dataset.nu || '' : '';
    const puerta = modPuerta('desc', ['Lleva un registro de tu descanso', 'Anota en unos segundos cómo dormiste y cómo te sientes. Sirve para ver tendencias y para proponerte sesiones más ligeras cuando te haga falta.']); if (puerta) { box.replaceChildren(puerta); return; }
    if (!forzar && act && act.id === 'deHoras' && box.contains(act)) return;
    const hoy = hoyISO(), x = MOD.desc.R[de.f] || {}, aviso = el('p', 'tnote', MOD.desc.aviso); aviso.setAttribute('role', 'status'); const mueve = n => { de.f = NUT.masDias(de.f, n); pintarDescanso(true); };
    const ir = (t, l, n) => { const b = boton(t, 'btn ed-ic', () => mueve(n)); b.setAttribute('aria-label', l); b.dataset.nu = 'de' + n; b.disabled = n > 0 && de.f >= hoy; return b; };
    const h = el('input'), hl = nodo('label', 'campo', el('span', null, 'Horas de sueño'), h), err = el('p', 'tnote'); h.id = 'deHoras'; h.inputMode = 'decimal'; h.maxLength = 5; h.placeholder = 'por ejemplo 7,5'; h.value = x.h == null ? '' : String(x.h).replace('.', ','); err.setAttribute('role', 'alert');
    h.addEventListener('change', () => { const t = h.value.trim(), n = NUT.num(t); if (t && (n === null || n > 16)) { err.textContent = 'Escribe las horas entre 0 y 16.'; return; } err.textContent = ''; ponerDescanso(de.f, 'h', t ? Math.round(n * 10) / 10 : null); });
    const form = nodo('article', 'tarjeta de-form', nodo('div', 'nu-dia', ir('‹', 'Día anterior', -1), el('h3', null, de.f === hoy ? 'Hoy' : de.f === NUT.masDias(hoy, -1) ? 'Ayer' : fechaLarga(de.f)), ir('›', 'Día siguiente', 1)), hl, err);
    DESC.forEach(([k, t, ops]) => { const g = nodo('div', 'de-esc', el('span', null, t)); g.setAttribute('role', 'group'); g.setAttribute('aria-label', t); const fila = el('div'); ops.forEach((o, i) => { const b = boton('', 'de-n', () => { ponerDescanso(de.f, k, i + 1); }); b.append(el('b', null, String(i + 1)), el('small', null, i === 0 || i === 2 || i === 4 ? o : '')); b.setAttribute('aria-label', o); b.setAttribute('aria-pressed', String(x[k] === i + 1)); b.dataset.nu = k + i; fila.append(b); }); g.append(fila); form.append(g); });
    form.append(el('p', 'tnote', 'Todo es opcional. Toca otra vez una respuesta para quitarla.')); const partes = [aviso, form], pr = tarjetaPropuesta(); if (pr) partes.push(pr);
    const T = MOTOR.tendenciasDescanso(MOD.desc.R, hoy), hay = T.semanas.some(s => s.dias), tt = nodo('article', 'tarjeta de-form', el('h3', null, 'Tus últimas cuatro semanas'));
    if (!hay) tt.append(el('p', 'tnote', 'Cuando anotes algunos días verás aquí las medias de cada semana.')); else {
      const th = nodo('tr', null, ...['Semana'].concat(Object.values(deNom)).map(t => { const c = el('th', null, t); c.scope = 'col'; return c; })), tb = el('tbody'); T.semanas.slice().reverse().forEach(s => tb.append(nodo('tr', null, el('td', null, 'Hasta el ' + fechaCorta(s.hasta) + ' (' + plural(s.dias, 'día', 'días') + ')'), ...Object.keys(deNom).map(k => el('td', 'num', s[k] === null ? '–' : nEs(s[k]))))));
      const sel = campoN('Ver', de.ver, { lista: Object.entries(deNom) }); sel.i.dataset.nu = 'ver'; sel.i.addEventListener('change', () => { de.ver = sel.i.value; pintarDescanso(true); }); const pts = Object.keys(MOD.desc.R).sort().filter(f => f > NUT.masDias(hoy, -28) && MOD.desc.R[f][de.ver] != null).map(f => ({ f, v: MOD.desc.R[f][de.ver] }));
      if (T.cambios.length) tt.append(nodo('ul', 'de-cambios', ...T.cambios.map(t => el('li', null, t)))); tt.append(sel.n, pts.length > 1 ? grafica(pts, deNom[de.ver], de.ver === 'h' ? 'h' : 'de 5', ['día', 'días']) : el('p', 'tnote', 'La gráfica aparece con dos días anotados.'), (() => { const w = nodo('div', 'tbl', nodo('table', null, nodo('thead', null, th), tb)); w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Medias por semana'); return w; })(), el('p', 'tnote', 'Son medias de lo que tú anotas; los días vacíos no cuentan. ' + MOTOR.AVISO_RECUPERACION));
    }
    partes.push(tt, nodo('article', 'tarjeta de-form', el('h3', null, 'Cuándo pedir ayuda'), el('p', null, 'Si llevas semanas durmiendo mal, muy cansado o con mucho estrés, o si algo te preocupa, habla con un profesional de la salud. Esta app no diagnostica.'), modPrivacidad('desc'))); box.replaceChildren(...partes);
    if (clave) { const n = box.querySelector('[data-nu="' + clave + '"]'); if (n) n.focus({ preventScroll: true }); }
  }
  MOD.desc.oye.push(() => pintarDescanso()); BLOQUES_HOY.unshift(() => tarjetaPropuesta(true));
  // ---------- evolución (tools/evolucion-ui.js): resumen del mes, medidas y fotografías privadas. No hay análisis automático de imágenes ----------
  const ev = { mes: hoyISO().slice(0, 7), med: 'kg', a: '', b: '', vista: 'frente' }, MEDIDAS = { kg: ['Peso', 'kg'], c: ['Cintura', 'cm'], p: ['Pecho', 'cm'], b: ['Brazo', 'cm'], m: ['Muslo', 'cm'] }, VISTA_TXT = { frente: 'Frente', perfil: 'Perfil', espalda: 'Espalda', otra: 'Otra' };
  const FOTOS = { listo: !window.FORJA_CSRF, si: false, error: '', l: [], max: 0, bytes: 0, max_bytes: 0, ok: false, msg: '' };
  const mesTxt = m => { const t = new Date(m + '-15T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); }, mesMas = (m, n) => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  function pintarEvolucion(){ const box = $('#evoBody'); if (!box) return; box.replaceChildren(evoMes(), evoMedidas(), evoFotos()); if (window.FORJA_CSRF && !FOTOS.listo && !FOTOS.error) cargarFotos(); }

  // ----- el mes -----
  function evoMes(){
    const h = histTodo(), act = hoyISO().slice(0, 7), m = MOTOR.resumenMes(h, ev.mes), a = MOTOR.resumenMes(h, mesMas(ev.mes, -1)), dias = new Date(+ev.mes.slice(0, 4), +ev.mes.slice(5), 0).getDate(), fin = ev.mes === act ? hoyISO() : ev.mes + '-' + dias, n = +fin.slice(8), card = el('article', 'tarjeta de-form');
    const ir = (t, l, k) => { const b = boton(t, 'btn ed-ic', () => { ev.mes = mesMas(ev.mes, k); pintarEvolucion(); const x = $('#evoBody').querySelector('[data-ev="' + k + '"]'); if (x) x.focus(); }); b.setAttribute('aria-label', l); b.dataset.ev = k; b.disabled = k > 0 && ev.mes >= act; return b; };
    card.append(nodo('div', 'nu-dia', ir('‹', 'Mes anterior', -1), el('h3', null, mesTxt(ev.mes)), ir('›', 'Mes siguiente', 1)));
    const cmp = (k, t, u) => nodo('div', null, el('dt', null, t), el('dd', 'nu-n', fmt(m[k]) + (u || '')), a.sesiones ? el('dd', 'tnote', 'Mes anterior: ' + fmt(a[k]) + (u || '')) : null);
    if (!m.sesiones) card.append(el('p', null, 'No hay entrenamientos registrados este mes.')); else {
      card.append(nodo('dl', 'nu-mac', cmp('sesiones', 'Entrenamientos'), cmp('series', 'Series'), cmp('kilos', 'Kilos movidos', ' kg'), cmp('records', 'Récords')), el('p', null, 'Lo que más trabajaste: ' + unirY(m.musculos.slice(0, 3).map(([g, s]) => (MOTOR.MUS_LABEL[g] || g).toLowerCase() + ' (' + plural(s, 'serie', 'series') + ')')) + '.')); if (a.sesiones && ev.mes === act) card.append(el('p', 'tnote', 'El mes en curso va por el día ' + n + ': compáralo con el anterior cuando termine.')); }
    if (MOD.desc.si) { const d = MOTOR.mediaDescanso(MOD.desc.R, fin, n); if (d.dias) card.append(el('p', null, 'Descanso: ' + [d.h !== null && nEs(d.h) + ' h de sueño de media', d.cal !== null && 'calidad ' + nEs(d.cal) + ' de 5', d.fat !== null && 'fatiga ' + nEs(d.fat) + ' de 5'].filter(Boolean).join(', ') + ' (' + plural(d.dias, 'día anotado', 'días anotados') + ').')); }
    if (MOD.nutri.si && !(MOD.nutri.desde && ev.mes + '-01' < MOD.nutri.desde)) { const r = NUT.resumen(NR(), fin, n); if (r.dias) card.append(el('p', null, 'Alimentación: ' + (conCal() ? fmt(r.media[0]) + ' kcal y ' : '') + nEs(r.media[1]) + ' g de proteína de media (' + plural(r.dias, 'día anotado', 'días anotados') + ').')); }
    if (SALUD) { const p = S.body.filter(x => x.d.slice(0, 7) === ev.mes); if (p.length > 1) card.append(el('p', null, 'Peso: de ' + fmtKg(p[0].kg) + ' a ' + fmtKg(p[p.length - 1].kg) + ' kg (' + p.length + ' pesajes).')); }
    card.append(nodo('div', 'acciones', enlace('Récords y fuerza por ejercicio', '#progreso', 'btn'))); return card;
  }

  // ----- medidas -----
  function evoMedidas(){
    const card = el('article', 'tarjeta de-form'); card.append(el('h3', null, 'Peso y medidas'));
    if (!SALUD) { card.append(el('p', null, 'Es opcional. Para guardar tu peso y medidas hace falta tu autorización, porque son datos de salud.'), enlace('Autorizar en mi cuenta', 'cuenta.php#salud', 'btn')); return card; }
    const con = Object.keys(MEDIDAS).filter(k => S.body.some(x => x[k] != null)); if (!con.length) { card.append(el('p', null, 'Aún no hay mediciones. Todas son opcionales salvo el peso.'), nodo('div', 'acciones', boton('Añadir una medición', 'btn', irMedir))); return card; }
    if (!con.includes(ev.med)) ev.med = con[0]; const [t, u] = MEDIDAS[ev.med], pts = S.body.filter(x => x[ev.med] != null).map(x => ({ f: x.d, v: x[ev.med] })), sel = campoN('Ver', ev.med, { lista: con.map(k => [k, MEDIDAS[k][0]]) }); sel.i.addEventListener('change', () => { ev.med = sel.i.value; pintarEvolucion(); }); card.append(sel.n);
    if (pts.length > 1) { const d = Math.round((pts[pts.length - 1].v - pts[0].v) * 10) / 10; card.append(grafica(pts.slice(-60), t, u, ['medición', 'mediciones']), el('p', null, 'Desde el ' + fechaLarga(pts[0].f) + ': ' + (d > 0 ? '+' : d < 0 ? '−' : '') + fmtKg(Math.abs(d)) + ' ' + u + '.')); } else card.append(el('p', 'tnote', 'La gráfica aparece con dos mediciones.'));
    const ul = el('ul', 'nu-lista'); S.body.slice(-8).reverse().forEach(x => { const b = boton('Borrar', 'link', () => { if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez'; return; } S.body = S.body.filter(y => y !== x && y.d !== x.d); persistPlan(); renderTools(); pintarEvolucion(); }); b.setAttribute('aria-label', 'Borrar la medición del ' + fechaLarga(x.d)); ul.append(nodo('li', 'nu-fila', nodo('div', 'nu-item', el('b', null, fechaLarga(x.d)), el('span', null, Object.keys(MEDIDAS).filter(k => x[k] != null).map(k => MEDIDAS[k][0].toLowerCase() + ' ' + fmtKg(x[k]) + ' ' + MEDIDAS[k][1]).join(' · '))), b)); });
    card.append(ul, nodo('div', 'acciones', boton('Añadir una medición', 'btn', irMedir)), el('p', 'tnote', 'El peso cambia de un día a otro por el agua y la comida: mira la tendencia, no un dato suelto.')); return card;
  }
  function irMedir(){ toolTab = 'peso'; mostrarId('herramientas'); renderTools(); const i = $('#bw'); if (i) i.focus(); }

  // ----- fotografías -----
  async function pideFotos(o){ const r = await fetch('api/fotos.php', Object.assign({ cache: 'no-store' }, o)); if (r.status === 401) { location.href = 'entrar.php'; throw new Error(401); } const d = await r.json().catch(() => ({})); if (!r.ok || d.error) throw new Error(d.error || 'No se pudo completar. Inténtalo de nuevo.'); return d; }
  async function cargarFotos(){ try { const d = await pideFotos(); Object.assign(FOTOS, { listo: true, si: d.permitido, ok: d.disponible, l: d.fotos, max: d.max, bytes: d.bytes, max_bytes: d.max_bytes, error: '' }); } catch (e) { FOTOS.error = 'No se pudieron cargar tus fotografías. Revisa tu conexión.'; } if ($('#evoBody') && $('#evoBody').children.length) $('#evoBody').lastElementChild.replaceWith(evoFotos()); }
  const jsonFoto = b => ({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': window.FORJA_CSRF }, body: JSON.stringify(b) }), srcFoto = f => 'api/fotos.php?id=' + f.id;
  /** Reduce la foto en el teléfono antes de enviarla: pesa menos y ya sale sin metadatos. El servidor la vuelve a limpiar. */
  /** iPhone guarda en HEIC. Safari sabe abrirlo; otros navegadores no: se explica qué hacer en vez de subir algo que el servidor no puede limpiar. */
  const esHeic = async f => { const t = new TextDecoder('latin1').decode(await f.slice(4, 12).arrayBuffer()); return /^ftyp(hei|hev|mif1|msf1|avif)/.test(t); };
  const abrirImagen = f => createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => new Promise((si, no) => { const i = new Image(), u = URL.createObjectURL(f), fin = () => URL.revokeObjectURL(u); i.onload = () => { fin(); si(i); }; i.onerror = () => { fin(); no(new Error('no se abre')); }; i.src = u; }));
  async function reducirFoto(file){ try { const im = await abrirImagen(file), f = Math.min(1, 1600 / Math.max(im.width, im.height)), c = el('canvas'); c.width = Math.round(im.width * f); c.height = Math.round(im.height * f); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88)) || file; } catch (e) { if (await esHeic(file).catch(() => false)) throw new Error('Este navegador no puede abrir fotos HEIC. En el iPhone súbela desde Safari, o cambia Ajustes › Cámara › Formatos a «Más compatible». También sirve una captura de pantalla de la foto.'); return file; } }
  function evoFotos(){
    const card = el('article', 'tarjeta de-form'); card.append(el('h3', null, 'Fotografías de progreso'));
    if (!window.FORJA_CSRF) { card.append(el('p', null, 'Las fotografías privadas solo están en la versión con cuenta: aquí no hay un servidor donde guardarlas de forma segura.')); return card; }
    if (FOTOS.error) { card.append(el('p', null, FOTOS.error), boton('Reintentar', 'btn', () => { FOTOS.error = ''; cargarFotos(); })); return card; }
    if (!FOTOS.listo) { card.append(el('p', 'tnote', 'Cargando…')); return card; }
    if (!FOTOS.si) {
      const chk = el('input'), err = el('p', 'tnote'); chk.type = 'checkbox'; chk.id = 'fotos-si'; err.setAttribute('role', 'alert'); card.append(el('p', null, 'Guarda fotos tuyas para compararlas con el tiempo. Solo las ves tú, con tu sesión iniciada.'), nodo('label', 'mas-chk', chk, el('span', null, window.FORJA_TEXTOS.fotos)), err, nodo('div', 'acciones', boton('Activar', 'btn gold', async b => { if (!chk.checked) { err.textContent = 'Marca la casilla para continuar.'; return; } b.disabled = true; try { await pideFotos(jsonFoto({ accion: 'permitir', acepto: true })); await cargarFotos(); } catch (e) { b.disabled = false; err.textContent = e.message; } }))); return card;
    }
    if (!FOTOS.ok) card.append(el('p', 'alerta', 'Ahora mismo no se pueden añadir fotografías en este servidor.')); else {
      const file = el('input'), fe = el('input'), vi = campoN('Vista', ev.vista, { lista: Object.entries(VISTA_TXT) }), msg = el('p', 'tnote', FOTOS.msg); FOTOS.msg = ''; msg.setAttribute('role', 'status'); file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif'; file.id = 'fotoArchivo'; fe.type = 'date'; fe.value = hoyISO(); fe.max = hoyISO();
      card.append(nodo('div', 'nu-campos', nodo('label', 'campo', el('span', null, 'Foto'), file), nodo('label', 'campo', el('span', null, 'Fecha'), fe), vi.n), msg, nodo('div', 'acciones', boton('Guardar foto', 'btn gold', async b => { if (!file.files[0]) { msg.textContent = 'Elige una foto.'; return; } b.disabled = true; msg.textContent = 'Subiendo…'; ev.vista = vi.i.value; try { const d = new FormData(); d.set('foto', await reducirFoto(file.files[0]), 'foto.jpg'); d.set('fecha', fe.value); d.set('vista', vi.i.value); const r = await pideFotos({ method: 'POST', headers: { 'X-CSRF': window.FORJA_CSRF }, body: d }); FOTOS.msg = r.repetida ? 'Esa foto ya estaba guardada.' : 'Foto guardada.'; ev.a = ev.b = ''; ev.elegida = false; await cargarFotos(); } catch (e) { b.disabled = false; msg.textContent = e.message; } })));
    }
    const l = FOTOS.l; if (l.length) {
      const f = id => l.find(x => x.id === id), mismas = l.filter(x => x.vista === l[0].vista); if (!f(ev.a) || !f(ev.b) || (ev.a === ev.b && !ev.elegida)) { ev.b = l[0].id; ev.a = ''; } if (!f(ev.a)) ev.a = (mismas.length > 1 ? mismas[mismas.length - 1] : l[l.length - 1]).id;
      const nombre = x => new Date(x.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + VISTA_TXT[x.vista], img = x => { const i = el('img'); i.src = srcFoto(x); i.alt = 'Tu foto del ' + nombre(x); i.width = x.ancho; i.height = x.alto; i.loading = 'lazy'; i.addEventListener('error', () => { i.replaceWith(el('p', 'tnote', 'No se pudo mostrar esta foto.')); }); return i; };
      if (l.length > 1) { const lado = (k, t) => { const s = campoN(t, ev[k], { lista: l.map(x => [x.id, nombre(x)]) }); s.i.addEventListener('change', () => { ev[k] = s.i.value; ev.elegida = true; card.replaceWith(evoFotos()); }); return nodo('div', 'evo-lado', s.n, img(f(ev[k]))); }; card.append(el('h4', null, 'Comparar'), nodo('div', 'evo-comp', lado('a', 'Antes'), lado('b', 'Después'))); }
      const ul = el('ul', 'evo-fotos'); l.forEach(x => { const b = boton('Borrar', 'link', async () => { if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez'; return; } b.disabled = true; try { await pideFotos(jsonFoto({ accion: 'borrar', id: x.id })); FOTOS.msg = 'Foto borrada.'; await cargarFotos(); } catch (e) { b.disabled = false; b.textContent = 'No se pudo borrar'; } }); b.setAttribute('aria-label', 'Borrar la foto del ' + nombre(x)); ul.append(nodo('li', null, img(x), el('span', null, nombre(x)), b)); }); card.append(el('h4', null, 'Todas, de la más reciente a la más antigua'), ul);
    } else card.append(el('p', 'tnote', 'Aún no hay fotos. Para comparar bien, usa siempre la misma luz, distancia y postura.'));
    card.append(el('p', 'tnote', l.length + ' de ' + FOTOS.max + ' fotos · ' + nEs(Math.round(FOTOS.bytes / 104857.6) / 10) + ' de ' + Math.round(FOTOS.max_bytes / 1048576) + ' MB. Se guardan sin ubicación ni otros metadatos. Nadie las analiza y no se envían al coach IA.'), nodo('div', 'acciones', enlace('Descargar, borrar todas o retirar el permiso', 'cuenta.php#fotos', 'btn'))); return card;
  }
  Object.keys(MOD).forEach(m => MOD[m].oye.push(() => { if ((vista === 'evolucion' || unaPagina())) { const b = $('#evoBody'); if (b && b.firstElementChild) b.firstElementChild.replaceWith(evoMes()); } }));
  // ---------- inicio modular (tools/inicio-ui.js): resumen de hoy y de la semana, accesos rápidos y qué se ve. Se guarda en el plan y se sincroniza ----------
  const INI_BLOQUES = { hoy: 'Resumen de hoy', semana: 'Tu semana', atajos: 'Accesos rápidos' }, INI_MODULOS = { nutri: 'Alimentación', desc: 'Descanso', evo: 'Evolución' };
  const INI_ATAJOS = { recomendaciones: 'Recomendaciones', programas: 'Programas', calendario: 'Calendario', biblioteca: 'Ejercicios', nutricion: 'Alimentación', descanso: 'Descanso', evolucion: 'Evolución', metas: 'Metas y logros', coach: 'Coach', herramientas: 'Herramientas', editor: 'Editar mi plan' };
  const listaDe = (v, de) => Array.isArray(v) ? v.filter((x, i) => typeof x === 'string' && x in de && v.indexOf(x) === i) : null;
  /** Lo que eligió la persona, siempre con valores conocidos: un dato raro no puede dejar el inicio vacío ni roto. */
  function inicioPref(){
    const c = S.over['inicio'] || {}, o = listaDe(c.o, INI_BLOQUES) || []; Object.keys(INI_BLOQUES).forEach(k => { if (!o.includes(k)) o.push(k); });
    const a = listaDe(c.a, INI_ATAJOS); return { o, x: listaDe(c.x, INI_BLOQUES) || [], a: a && a.length ? a.slice(0, 6) : ['recomendaciones', 'programas', 'calendario', 'biblioteca'], m: listaDe(c.m, INI_MODULOS) || [] };
  }
  const moduloOculto = k => inicioPref().m.includes(k);
  const ponInicio = c => { guardarAjuste('inicio', Object.assign(inicioPref(), c)); renderHoy(); renderMas(); };

  /** Lo de hoy en un vistazo. Solo salen los módulos que la persona usa; un dato vacío nunca se marca como fallo. */
  function resumenHoy(){
    const hoy = hoyISO(), fila = (t, v, ...acc) => nodo('li', null, nodo('div', null, el('b', null, t), el('span', null, v)), ...acc), ul = el('ul', 'ini-hoy');
    if (MOD.desc.si && !moduloOculto('desc')) { const x = MOD.desc.R[hoy]; ul.append(fila('Descanso', x ? [x.h != null && nEs(x.h) + ' h de sueño', x.cal && 'calidad ' + x.cal + ' de 5', x.fat && 'fatiga ' + x.fat + ' de 5'].filter(Boolean).join(' · ') || 'Anotado' : 'Sin anotar', enlace(x ? 'Ver' : 'Anotar', '#descanso', 'btn'))); }
    if (MOD.nutri.si && !moduloOculto('nutri')) {
      const o = nuO(), l = Object.keys(NR()).filter(k => k.startsWith('d|' + hoy + '|')).map(k => NR()[k]), s = NUT.sumar(l);
      ul.append(fila('Alimentación', l.length ? [conCal() && fmt(s.t[0]) + (o.k ? ' de ' + fmt(o.k) : '') + ' kcal', nEs(s.t[1]) + (o.p ? ' de ' + nEs(o.p) : '') + ' g de proteína'].filter(Boolean).join(' · ') : 'Sin anotar', enlace(l.length ? 'Ver' : 'Anotar', '#nutricion', 'btn')));
      if (o.agua) { const k = 'h|' + hoy, ml = (NR()[k] || {}).ml || 0, b = boton('+ 250 ml', 'btn', () => modPoner('nutri', { [k]: { ml: Math.min(10000, ml + 250) } })); b.setAttribute('aria-label', 'Añadir un vaso de 250 mililitros'); b.dataset.ini = 'agua'; ul.append(fila('Agua y otras bebidas', fmt(ml) + (o.a ? ' de ' + fmt(o.a) : '') + ' ml', b)); }
    }
    return ul.children.length ? nodo('article', 'tarjeta', el('h3', null, 'Resumen de hoy'), ul) : null;
  }
  /** La semana de siempre, con las medias de los módulos que se usan. */
  function semanaCompleta(){
    const c = tarjetaSemana(), hoy = hoyISO(), pie = c.lastElementChild, pon = t => c.insertBefore(el('p', 'tnote', t), pie);
    if (MOD.desc.si && !moduloOculto('desc')) { const d = MOTOR.mediaDescanso(MOD.desc.R, hoy, 7); if (d.h !== null) pon('Sueño: ' + nEs(d.h) + ' h de media (' + plural(d.n_h, 'noche anotada', 'noches anotadas') + ')'); }
    if (MOD.nutri.si && !moduloOculto('nutri')) { const r = NUT.resumen(NR(), hoy, 7); if (r.dias) pon('Proteína: ' + nEs(r.media[1]) + ' g de media (' + plural(r.dias, 'día anotado', 'días anotados') + ')'); }
    return c;
  }
  function atajosInicio(){ const n = recomendaciones().filter(r => r.R.accion !== 'mantener').length; return nodo('nav', 'atajos', ...inicioPref().a.map(k => enlace(k === 'recomendaciones' && n ? plural(n, 'recomendación', 'recomendaciones') : INI_ATAJOS[k], '#' + k))); }
  function personalizar(){
    const p = inicioPref(), d = el('details', 'tarjeta ini-conf'); d.open = iniAbierto; d.addEventListener('toggle', () => { iniAbierto = d.open; });
    const chk = (t, si, fn, k) => { const i = el('input'); i.type = 'checkbox'; i.checked = si; i.dataset.ini = k; i.addEventListener('change', () => fn(i.checked)); return nodo('label', 'mas-chk', i, el('span', null, t)); };
    const mover = (k, n) => { const o = p.o.slice(), i = o.indexOf(k); o.splice(i, 1); o.splice(i + n, 0, k); ponInicio({ o }); }, ul = el('ul', 'ini-orden');
    p.o.forEach((k, i) => { const b = (t, l, n, no) => { const x = boton(t, 'btn ed-ic', () => mover(k, n)); x.setAttribute('aria-label', l + ' ' + INI_BLOQUES[k]); x.dataset.ini = k + n; x.disabled = no; return x; }; ul.append(nodo('li', null, chk(INI_BLOQUES[k], !p.x.includes(k), v => ponInicio({ x: v ? p.x.filter(y => y !== k) : p.x.concat(k) }), 'v' + k), b('↑', 'Subir', -1, i === 0), b('↓', 'Bajar', 1, i === p.o.length - 1))); });
    const at = nodo('div', 'ini-at', ...Object.keys(INI_ATAJOS).map(k => { const n = chk(INI_ATAJOS[k], p.a.includes(k), v => ponInicio({ a: v ? p.a.concat(k) : p.a.filter(y => y !== k) }), 'a' + k); const i = n.firstElementChild; i.disabled = i.checked ? p.a.length === 1 : p.a.length >= 6; return n; }));
    const mo = nodo('div', 'ini-at', ...Object.keys(INI_MODULOS).map(k => chk(INI_MODULOS[k], !p.m.includes(k), v => ponInicio({ m: v ? p.m.filter(y => y !== k) : p.m.concat(k) }), 'm' + k)));
    d.append(el('summary', null, 'Personalizar inicio'), el('h4', null, 'Qué se ve y en qué orden'), ul, el('h4', null, 'Accesos rápidos (de 1 a 6)'), at, el('h4', null, 'Módulos'), mo, el('p', 'tnote', 'Ocultar un módulo lo quita de aquí y de «Más». No borra datos ni cambia tus permisos.'), nodo('div', 'acciones', boton('Volver al inicio original', 'btn', () => { guardarAjuste('inicio', null); renderHoy(); renderMas(); }))); return d;
  }
  let iniAbierto = false;
  /** Sustituye a la lista fija de tarjetas: primero lo que pide atención, luego los bloques elegidos. */
  function bloquesInicio(){ const p = inicioPref(), f = { hoy: resumenHoy, semana: semanaCompleta, atajos: atajosInicio }; return p.o.filter(k => !p.x.includes(k)).map(k => f[k]()).filter(Boolean).concat(personalizar()); }
  Object.keys(MOD).forEach(m => MOD[m].oye.push(() => { if (vista === 'hoy' || unaPagina()) renderHoy(); }));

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
  // Referencia por músculo: del objetivo base al máximo del nivel (tools/reglas.json)
  const refVol = (k, lv) => [GEN.REGLAS.volumen.base[lv][k] || 2, GEN.REGLAS.volumen.techo[lv][k]];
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
    [['‹', w-1, 'Semana anterior'], ['›', w+1, 'Semana siguiente']].forEach(([s2, n, l]) => { const b = el('button','ws-btn',s2); b.type = 'button'; b.setAttribute('aria-label', l); b.disabled = n < 1 || n > SEM.length; b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); const f = document.querySelector('.ws-btn[aria-label="'+l+'"]'); if (f && !f.disabled) f.focus(); }); nav.append(b); });
    head.append(ht, nav); box.append(head);
    const k = el('div','ws-kpis'), dv = pv && pv.vol && s.done >= s.tot ? Math.round((s.vol/pv.vol - 1)*100) : null;
    [[s.done+'/'+s.tot, 'Series hechas'], [s.days+'/'+PLAN.length, 'Días completos'], [fmt(s.vol)+' kg', dv == null ? 'Kilos movidos' : 'Kilos movidos ('+(dv >= 0 ? '+' : '−')+Math.abs(dv)+' % vs. S'+(w-1)+')'], [String(prs.length), prs.length === 1 ? 'Récord nuevo' : 'Récords nuevos']].forEach(([v, l]) => k.append(kbox(v, l)));
    if (any) box.append(k);
    const ms = muscleSets(w), lv = nivelAct();
    const mw = el('div','ws-mus'); mw.append(el('h4',null, any ? 'Series por músculo' : 'Series planeadas por músculo'), el('p','mut','Barra verde: series hechas. Marca vertical: lo planeado. Zona rayada: referencia orientativa de series directas por semana para nivel '+lv+', no una medida exacta. Las indirectas (músculo que ayuda en el ejercicio) se muestran aparte y no se suman.'));
    const ul = el('ul','mbars');
    ms.forEach(m => { const [lo, hi] = refVol(m.k, lv), li = el('li'), top = Math.max(m.plan, hi, 1); const lab = el('span','mb-l',m.label), val = el('span','mb-v',m.done+' de '+m.plan);
      const bar = el('span','mb-bar'); bar.setAttribute('aria-hidden','true'); const f = el('i'); f.style.width = (m.done/top*100)+'%'; const pl = el('em'); pl.style.left = (m.plan/top*100)+'%'; const rg = el('b'); rg.style.left = (lo/top*100)+'%'; rg.style.width = ((hi-lo)/top*100)+'%'; bar.append(rg, f, pl);
      li.append(lab, val, bar); const notas = [m.ind ? '+'+m.ind+' indirectas' : '', m.plan < lo && !isDeload(w) ? 'por debajo de '+lo+' directas: mantenimiento' : '', m.plan > hi ? 'por encima de '+hi+': vigila la recuperación' : ''].filter(Boolean).join(' · '); if (notas) li.append(el('small',null,notas));
      ul.append(li); });
    mw.append(ul); box.append(mw);
    const dors = ms.find(m => m.k === 'dorsal'), topeD = refVol('dorsal', lv)[1];
    if (!CUSTOM && !dorsalLigero() && dors && dors.plan > topeD && !isDeload(w)) {
      const b = el('button','btn','Bajar dorsal a 18 series'); b.type = 'button'; b.id = 'dorsalMenos';
      b.addEventListener('click', () => { Object.keys(AJUSTE_DORSAL).forEach(k => { const o = S.over[k] || {}, n = AJUSTE_DORSAL[k], x = PLAN[+k[0]-1].ex[+k[2]]; if ((+o.n || x[2]) > n) S.over[k] = Object.assign({}, o, { n }); }); persistPlan(); renderAll(); });
      mw.append(el('p','mut','Este plan lleva '+dors.plan+' series directas de dorsal; la referencia para tu nivel llega a '+topeD+'. Puedes quitar una o dos series en cinco ejercicios de espalda. Lo que ya anotaste no cambia y puedes volver a subirlas en cada ejercicio.'), b);
    }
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
  function renderAll(){ HC = null; migratePlan(); ponerSemanas(); histCanon(); const tk = SALUD + '|' + S.body.length + '|' + ((S.body[S.body.length-1]||{}).d || '') + (toolTab === 'rm' ? '|' + bestSets().length : ''); if (tk !== toolsKey) { toolsKey = tk; renderTools(); } updTotals(); renderNext(); renderHero(); renderWeeks(); renderDays(); renderSession(); renderProgress(); renderApp(); }

  // ---------- perfil deportivo, generador, biblioteca de programas y adaptación (tools/programas-ui.js) ----------
  // Las reglas están en tools/reglas.json y los cálculos en tools/generador.js: aquí solo se pregunta, se enseña y se aplica lo confirmado.
  const RG = GEN.REGLAS, NIVEL_TXT = RG.niveles, OBJ_TXT = RG.objetivos;
  const DIA_SEM = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'], DIA_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const EQ_PRESET = [['gym', 'Gimnasio completo', 'Barras, máquinas y poleas', null], ['barra', 'Barra y mancuernas en casa', 'Con banco', ['barra', 'mancuernas', 'banco']], ['mancuernas', 'Mancuernas y banco', '', ['mancuernas', 'banco']],
    ['bandas', 'Bandas elásticas', '', ['banda']], ['corporal', 'Solo mi peso', 'Con barra de dominadas si tienes', ['dominadas']], ['nada', 'Sin nada de material', '', []]];
  const PERFIL0 = { nivel: 'intermedio', objetivo: 'masa', dias: 4, minutos: 75, equipo: null, prioridades: [], favoritos: [], excluidos: [], estilo: 'mixto', tecnicas: [], rendimiento: 'progresa', pausa: false, semanas: 6, reparto: 'auto', dias_custom: [], disp: [] };
  // La molestia y la recuperación no se guardan en el perfil: se preguntan cada vez y solo se usan con permiso
  let P = null, Psal = { les: 'ninguna', recup: 'sin' };
  function perfilAct(){
    const g = S.over['perfil'] || {}, m = prefs(), out = Object.assign({}, PERFIL0, g);
    if (m.nivel) Object.assign(out, { nivel: m.nivel, dias: m.dias || out.dias, equipo: m.equipo ? m.equipo.slice() : null });
    ['prioridades', 'favoritos', 'excluidos', 'tecnicas', 'dias_custom', 'disp'].forEach(k => { out[k] = Array.isArray(out[k]) ? out[k].slice() : []; });
    return out;
  }
  function guardarPerfil(){
    const q = Object.assign({}, P); delete q.nivel; delete q.dias; delete q.equipo; S.over['perfil'] = q;
    S.over['motor'] = Object.assign({ nivel: P.nivel, dias: P.dias }, prefs().pct ? { pct: 1 } : {}, P.equipo ? { equipo: P.equipo } : {});
    const lg = lugares(); if (lg) S.over['lugares'] = Object.assign({}, lg, { [lg.act]: P.equipo || null });
    ajustesPuestos = JSON.stringify(prefs()); persistPlan();
  }
  function borrarPerfil(){ delete S.over['perfil']; delete S.over['motor']; delete S.over['lugares']; P = null; Psal = { les: 'ninguna', recup: 'sin' }; Z.step = 0; Z.ans = {}; ponPref('ui-quiz', null); persistPlan(); pintarGenerador(); renderQuiz(); renderAll(); }
  const pedido = () => Object.assign({}, P, { les: SALUD ? Psal.les : 'ninguna', recup: RECUP ? Psal.recup : 'sin' });
  const musTxt = m => RG.musculos[m];
  const conComas = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];

  // En la app con cuentas la molestia es un dato de salud: sin autorización no se usa.
  const faltaPermiso = les => les !== 'ninguna' && !SALUD;
  function avisoPermiso(){ const p = el('span'); const a = el('a', null, 'Autorizar en mi cuenta'); a.href = 'cuenta.php#salud'; p.append('Para adaptar la rutina a una molestia necesitamos tu autorización: es un dato de salud. ', a, ' (o elige «Ninguna»).'); return p; }

  // ----- controles -----
  function segmentos(titulo, ops, val, fn, k){
    const id = 'sg' + (segmentos.n = (segmentos.n || 0) + 1), f = el('div', 'field'), t = el('span', null, titulo), g = el('div', 'seg'); t.id = id; if (k) g.dataset.k = k; g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', id);
    ops.forEach(([v, l]) => { const b = boton(l, null, () => { fn(v); g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === String(v)))); }); b.dataset.v = v; b.setAttribute('aria-pressed', String(String(val) === String(v))); g.append(b); });
    f.append(t, g); return f;
  }
  function selector(titulo, id, ops, val, fn){
    const f = el('div', 'field'), l = el('label', null, titulo), s = el('select'); l.htmlFor = id; s.id = id;
    ops.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; if (String(v) === String(val)) o.selected = true; s.append(o); });
    s.addEventListener('change', () => fn(s.value)); f.append(l, s); return f;
  }
  /** Varias opciones con tope. */
  function varios(titulo, ops, lista, tope, fn, nota){
    const f = el('fieldset', 'field varios'), g = el('div', 'chips'), lleno = el('p', 'tnote'); lleno.setAttribute('role', 'status'); f.append(el('legend', null, titulo)); if (nota) f.append(el('p', 'tnote', nota));
    ops.forEach(([v, l]) => { const b = boton(l, 'chip', () => { const i = lista.indexOf(v); lleno.textContent = ''; if (i >= 0) lista.splice(i, 1); else if (!tope || lista.length < tope) lista.push(v); else { lleno.textContent = 'Ya elegiste ' + tope + '. Quita uno para cambiarlo.'; return; } b.setAttribute('aria-pressed', String(lista.includes(v))); if (fn) fn(); }); b.dataset.v = v; b.setAttribute('aria-pressed', String(lista.includes(v))); g.append(b); });
    f.append(g, lleno); return f;
  }
  /** Buscador de ejercicios para favoritos y excluidos. */
  function listaEjercicios(titulo, id, lista, tope, otra){
    const f = el('div', 'field'), l = el('label', null, titulo), inp = el('input'), dl = el('datalist'), ul = el('ul', 'ej-sel'), msg = el('p', 'tnote'); msg.setAttribute('role', 'status');
    inp.id = id; l.htmlFor = id; inp.setAttribute('list', id + '-l'); inp.placeholder = 'Escribe y elige un ejercicio'; inp.autocomplete = 'off'; dl.id = id + '-l';
    MOTOR.CATALOGO.filter(x => x.generador !== false).map(x => x.nombre).sort((a, b) => a.localeCompare(b, 'es')).forEach(n => { const o = el('option'); o.value = n; dl.append(o); });
    const pinta = () => { ul.replaceChildren(); lista.forEach(k => { const b = boton('Quitar', 'link', () => { lista.splice(lista.indexOf(k), 1); pinta(); inp.focus(); }), n = (MOTOR.porId(k) || {}).nombre || k; b.setAttribute('aria-label', 'Quitar ' + n); ul.append(nodo('li', null, el('span', null, n), b)); }); };
    inp.addEventListener('change', () => { const e = MOTOR.ejercicio(inp.value); if (!inp.value.trim()) return; msg.textContent = '';
      if (!e.conocido) { msg.textContent = 'Elige uno de la lista.'; return; } if (lista.includes(e.id)) { inp.value = ''; return; }
      if (otra.includes(e.id)) { msg.textContent = 'Ya está en la otra lista.'; return; } if (lista.length >= tope) { msg.textContent = 'Máximo ' + tope + '.'; return; }
      lista.push(e.id); inp.value = ''; pinta(); });
    pinta(); f.append(l, inp, dl, msg, ul); return f;
  }
  const conDetalle = l => l && ['detalle'].concat(l.filter(k => k !== 'detalle'));
  /** Las listas antiguas daban por hechos banco, barra de dominadas y paralelas. */
  const tieneEq = (lista, k) => !lista || lista.includes(k) || (!lista.includes('detalle') && ['banco', 'dominadas', 'paralelas'].includes(k));
  function campoEquipo(){
    const f = el('fieldset', 'field varios'); f.id = 'gEq'; f.append(el('legend', null, 'Equipo disponible'), el('p', 'tnote', 'Todo marcado es un gimnasio completo. Tu peso corporal siempre cuenta.'));
    const g = el('div', 'chips'), claves = Object.keys(MOTOR.EQUIPOS);
    claves.forEach(k => { const b = boton(MOTOR.EQUIPOS[k], 'chip', () => { const on = claves.filter(q => q === k ? !tieneEq(P.equipo, q) : tieneEq(P.equipo, q)); P.equipo = on.length === claves.length ? null : conDetalle(on); b.setAttribute('aria-pressed', String(tieneEq(P.equipo, k))); }); b.dataset.v = k; b.setAttribute('aria-pressed', String(tieneEq(P.equipo, k))); g.append(b); });
    f.append(g); return f;
  }
  function campoDias(){
    const box = el('div', 'dias-custom'), pinta = () => {
      box.replaceChildren(); box.hidden = P.reparto !== 'custom'; if (box.hidden) return;
      if (!P.dias_custom.length) P.dias_custom = [['pecho', 'triceps'], ['dorsal', 'biceps'], ['cuadriceps', 'femoral', 'gluteo']];
      P.dias_custom.forEach((d, i) => box.append(varios('Día ' + (i + 1), Object.entries(RG.musculos), d, 7)));
      const fila = el('div', 'acciones');
      if (P.dias_custom.length < 6) fila.append(boton('Añadir día', 'btn', () => { P.dias_custom.push([]); pinta(); }));
      if (P.dias_custom.length > 1) fila.append(boton('Quitar el último', 'btn', () => { P.dias_custom.pop(); pinta(); }));
      box.append(fila);
    };
    box.pinta = pinta; pinta(); return box;
  }

  // ----- formulario del generador -----
  function pintarGenerador(){
    const box = $('#genCampos'); if (!box) return; P = perfilAct(); box.replaceChildren();
    const custom = campoDias(), det = el('details', 'gen-mas'), cuerpo = el('div', 'gen-mas-c');
    det.append(el('summary', null, 'Más opciones: reparto, preferencias, técnicas y ejercicios'), cuerpo);
    cuerpo.append(
      selector('Reparto', 'gRep', [['auto', 'El que mejor encaje (recomendado)']].concat(Object.entries(RG.repartos).map(([k, r]) => [k, r.l])), P.reparto, v => { P.reparto = v; custom.pinta(); }), custom,
      selector('Duración del bloque', 'gSem', Object.keys(RG.periodos).map(k => [k, k + ' semanas']), P.semanas, v => { P.semanas = +v; }),
      varios('Días en los que sueles poder', DIA_LARGO.map((d, i) => [i + 1, d.charAt(0).toUpperCase() + d.slice(1)]), P.disp, 0, null, 'Opcional: coloca las sesiones en tu semana.'),
      selector('Prefieres', 'gEstilo', [['mixto', 'De todo un poco'], ['maquinas', 'Máquinas y poleas'], ['libres', 'Pesos libres']], P.estilo, v => { P.estilo = v; }),
      selector('Tu progreso reciente', 'gRend', [['progresa', 'Subo peso o repeticiones a menudo'], ['lento', 'Subo, pero despacio'], ['estancado', 'Llevo meses igual']], P.rendimiento, v => { P.rendimiento = v; }),
      (() => { const l = el('label', 'mas-chk'), i = el('input'); i.type = 'checkbox'; i.id = 'gPausa'; i.checked = P.pausa; i.addEventListener('change', () => { P.pausa = i.checked; }); l.append(i, el('span', null, 'Vuelvo tras varias semanas sin entrenar')); return l; })(),
      varios('Técnicas avanzadas', Object.entries(RG.tecnicas).map(([k, t]) => [k, t.l]), P.tecnicas, 0, null, 'Apagadas de partida. Solo se usan desde nivel intermedio, con tope por sesión y contando sus series.'),
      listaEjercicios('Ejercicios que te gustan', 'gFav', P.favoritos, 12, P.excluidos), listaEjercicios('Ejercicios que no quieres', 'gExc', P.excluidos, 40, P.favoritos));
    box.append(segmentos('Días por semana', [2, 3, 4, 5, 6].map(n => [n, String(n)]), P.dias, v => { P.dias = v; }, 'dias'),
      segmentos('Nivel', Object.entries(NIVEL_TXT), P.nivel, v => { P.nivel = v; }, 'nivel'),
      selector('Tiempo por sesión', 'gMin', RG.tiempo.minutos.map(n => [n, n + ' minutos']), P.minutos, v => { P.minutos = +v; }),
      selector('Objetivo', 'gMeta', Object.entries(OBJ_TXT).map(([k, o]) => [k, o.l]), P.objetivo, v => { P.objetivo = v; }),
      varios('Músculos prioritarios', Object.entries(RG.musculos), P.prioridades, 3, null, 'Hasta 3. Reciben más series y van primero.'), campoEquipo(),
      selector('Lesión o molestia', 'gLes', [['ninguna', 'Ninguna'], ['rodilla', 'Rodilla'], ['hombro', 'Hombro'], ['lumbar', 'Zona lumbar']], Psal.les, v => { Psal.les = v; }),
      RECUP ? selector('¿Cómo te recuperas últimamente?', 'gRecup', [['sin', 'Prefiero no decirlo'], ['buena', 'Bien'], ['media', 'Regular'], ['baja', 'Mal: duermo poco o llego cansado']], Psal.recup, v => { Psal.recup = v; }) : avisoCuenta('Para tener en cuenta cómo te recuperas necesitamos tu autorización.'),
      det);
    const pie = $('#genPerfil'); pie.replaceChildren(); if (S.over['perfil']) { let ok = false; pie.append(el('p', 'tnote', 'Tu perfil deportivo está guardado; la molestia y la recuperación no.'), boton('Borrar mi perfil deportivo', 'link', b => { if (!ok) { ok = true; b.textContent = 'Toca otra vez para borrarlo'; return; } borrarPerfil(); $('#genStatus').textContent = 'Perfil deportivo borrado. Tu plan y tu historial siguen igual.'; })); }
  }
  $('#genForm').addEventListener('submit', e => {
    e.preventDefault(); const st = $('#genStatus'); st.className = 'status';
    if (faltaPermiso(Psal.les)) { $('#genOut').replaceChildren(); st.className = 'status err'; st.replaceChildren(avisoPermiso()); return; }
    const r = GEN.generar(pedido()); guardarPerfil(); renderRoutine(r); st.textContent = 'Rutina generada. Revísala y decide si la usas: tu plan actual no ha cambiado.'; pintarPie();
  });
  function pintarPie(){ if (!$('#genPerfil').childElementCount) pintarGenerador(); }

  /** La IA elige ejercicios, series y rango; lo demás sale del catálogo. */
  function completarIA(r, p){
    if (!r || !Array.isArray(r.dias) || !r.dias.length || r.dias.length > 7) return null;
    const dias = r.dias.map((d, i) => { const ids = (d.ejercicios || []).map(x => MOTOR.ejercicio(String(x.nombre || '')).id);
      const ej = (d.ejercicios || []).slice(0, 12).map((x, k) => { const f = MOTOR.porId(ids[k]), seg = Math.max(30, Math.min(300, parseRest(String(x.descanso || '90 s')))), alt = f && GEN.alternativas(f.id, p, ids, 1)[0];
        return { id: ids[k], nombre: f ? f.nombre : String(x.nombre), musculo: f ? f.musculo : '', tipo: f ? f.tipo : 'a', series: parseInt(x.series, 10) || 0, extra: 0, reps: String(x.reps || '8–12').slice(0, 20), rir: String(x.rir || '2').slice(0, 10), tempo: '3-1-1', descanso: seg + ' s', seg, tecnica: f ? f.instrucciones : '', alternativa: alt ? MOTOR.porId(alt).nombre : '—', tech: '' }; });
      const dia = { nombre: String(d.nombre || 'Día ' + (i + 1)).slice(0, 80), ejercicios: ej, finisher: '' }; dia.minutos = GEN.minutosDe(comoDias({ dias: [dia] })[0].ejercicios); return dia; });
    return { v: 2, origen: 'ia', nombre: String(r.nombre || 'Rutina del coach IA').slice(0, 120), nivel: p.nivel, objetivo: p.objetivo, resumen: String(r.resumen || '').slice(0, 600), motivo: [], avisos: [], dias, semanas: p.semanas, notas: (Array.isArray(r.notas) ? r.notas : []).slice(0, 6).map(n => String(n).slice(0, 300)) };
  }

  // ----- vista previa de una rutina -----
  const segDe = x => x.seg || parseRest(x.descanso);
  const comoDias = r => (r.dias || []).map(d => ({ nombre: d.nombre, ejercicios: (d.ejercicios || []).map(x => ({ id: x.id || MOTOR.ejercicio(x.nombre).id, series: parseInt(x.series, 10) || 0, extra: x.extra || 0, reps: x.reps, tech: x.tech || '', seg: segDe(x) })) }));
  const planComoDias = () => PLAN.map(d => ({ nombre: d.t, ejercicios: d.ex.map((x, i) => { const o = S.over[d.n + '|' + i] || {}, n = o.nombre || (o.swap && x[8] !== '—' ? x[8] : x[0]); return { id: MOTOR.ejercicio(n).id, series: +(o.n || x[2]), reps: o.reps || x[3], seg: parseRest(x[6]) }; }) }));
  function semanaVista(r){
    const dias = r.dias || [], en = GEN.calendario(dias.length, P ? P.disp : []), ul = el('ol', 'sem-vista'); ul.setAttribute('aria-label', 'Reparto en la semana');
    DIA_SEM.forEach((d, i) => { const k = en.indexOf(i + 1), li = el('li', k < 0 ? 'libre' : ''); li.append(el('span', 'sv-d', d), k < 0 ? el('span', 'sv-l', 'Descanso') : el('b', null, dias[k].nombre)); if (k >= 0 && dias[k].minutos) li.append(el('span', 'sv-m', '≈ ' + dias[k].minutos + ' min')); ul.append(li); });
    return ul;
  }
  function barrasVolumen(r, nivel){
    const pres = r.presupuesto || GEN.presupuesto(comoDias(r), {}, nivel), ul = el('ul', 'mbars');
    pres.filter(x => x.directas || x.indirectas).sort((a, b) => b.directas - a.directas).forEach(x => {
      const [lo, hi] = [Math.min(x.objetivo || refVol(x.m, nivel)[0], x.techo), x.techo], top = Math.max(x.directas, hi), li = el('li'), bar = el('span', 'mb-bar'); bar.setAttribute('aria-hidden', 'true');
      const rg = el('b'); rg.style.left = (lo / top * 100) + '%'; rg.style.width = ((hi - lo) / top * 100) + '%'; const f = el('i'); f.style.width = (x.directas / top * 100) + '%'; bar.append(rg, f);
      li.append(el('span', 'mb-l', musTxt(x.m)), el('span', 'mb-v', x.directas + ' · ' + plural(x.dias, 'día', 'días')), bar);
      const n = [x.indirectas ? '+' + x.indirectas + ' indirectas' : '', x.directas > hi ? 'por encima del máximo orientativo' : ''].filter(Boolean).join(' · '); if (n) li.append(el('small', null, n)); ul.append(li);
    });
    return ul;
  }
  /** Rutina actual frente a la nueva: series por músculo, tiempo y qué ejercicios siguen. */
  function comparacion(r){
    const c = GEN.comparar(planComoDias(), comoDias(r)), det = el('details', 'cmp'), nom = l => l.map(k => (MOTOR.porId(k) || {}).nombre).filter(Boolean);
    det.append(el('summary', null, 'Comparar con mi plan actual'));
    const t = el('table', 'mtbl'), tb = el('tbody'); t.innerHTML = '<thead><tr><th scope="col">Series directas</th><th scope="col">Ahora</th><th scope="col">Nueva</th><th scope="col">Cambio</th></tr></thead>';
    const fila = (n, a, b, u) => { const d = b - a; tb.append(nodo('tr', null, el('td', null, n), el('td', 'num', a + (u || '')), el('td', 'num', b + (u || '')), el('td', 'num', d === 0 ? '=' : (d > 0 ? '+' : '−') + Math.abs(d)))); };
    c.musculos.forEach(([m, a, b]) => fila(musTxt(m), a, b)); fila('Días', c.dias[0], c.dias[1]); fila('Minutos por sesión', c.minutos[0], c.minutos[1]); t.append(tb);
    const w = el('div', 'twrap'); w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Comparación de series'); w.append(t); det.append(w);
    [['Siguen', c.siguen], ['Entran', c.entran], ['Salen', c.salen]].forEach(([l, ids]) => { if (ids.length) det.append(nodo('p', null, el('b', null, l + ' (' + ids.length + '): '), nom(ids).join(', ') + '.')); });
    det.append(el('p', 'tnote', 'Lo que ya registraste de todos los ejercicios se conserva en tu historial.')); return det;
  }
  function verFicha(id){ bib.sel = id; mostrarId('biblioteca'); pintarBiblioteca(); const h = $('#bibFicha h3'); if (h) { $('#bibFicha').scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); } }
  function kpis(r){
    const dias = comoDias(r), min = dias.map(d => GEN.minutosDe(d.ejercicios)), series = dias.reduce((a, d) => a + d.ejercicios.reduce((b, x) => b + x.series + x.extra, 0), 0);
    const dl = el('dl', 'pplan'); [['Días', dias.length + ' por semana'], ['Por sesión', '≈ ' + Math.min(...min) + (Math.min(...min) === Math.max(...min) ? '' : '–' + Math.max(...min)) + ' min'], ['Series', series + ' por semana'], ['Bloque', (r.semanas || 6) + ' semanas']].forEach(([a, b]) => { const d = el('div'); d.append(el('dt', null, a), el('dd', null, b)); dl.append(d); }); return dl;
  }
  function renderRoutine(r, destino){
    const out = destino || $('#genOut'); out.replaceChildren();
    const nivel = NIVEL_TXT[r.nivel] ? r.nivel : nivelAct(), meta = el('div', 'panel gen-meta'), prog = r.origen === 'programa', t = el('h3', null, String(r.nombre || 'Rutina')); t.tabIndex = -1;
    meta.append(el('p', 'eyebrow', prog ? 'Programa de la biblioteca' : r.origen === 'generador' ? 'Rutina generada' : 'Rutina del coach IA'), t, el('p', 'mut', String(r.resumen || '')), kpis(r));
    if ((r.motivo || []).length) { const m = el('div', 'porque'); m.append(el('b', null, prog ? 'Para quién es' : 'Por qué este reparto')); r.motivo.forEach(x => m.append(el('p', null, x))); meta.append(m); }
    if ((r.avisos || []).length) { const a = el('div', 'avisos-r'); a.append(el('b', null, 'Ten en cuenta')); const ul = el('ul'); r.avisos.forEach(x => ul.append(el('li', null, x))); a.append(ul); meta.append(a); }
    const copy = boton('Copiar rutina', 'btn', async () => { try { await navigator.clipboard.writeText(toText(r)); copy.textContent = 'Copiada'; } catch(e) { copy.textContent = 'No se pudo copiar'; } setTimeout(() => copy.textContent = 'Copiar rutina', 1800); });
    meta.append(nodo('div', 'cta', boton('Usar como mi plan', 'btn gold', b => adoptRoutine(r, b)), boton('Editar antes de usarla', 'btn', () => editarRutina(r)), copy)); out.append(meta);
    out.append(nodo('div', 'panel gen-vol', el('h4', null, 'Tu semana'), semanaVista(r)),
      nodo('div', 'panel gen-vol', el('h4', null, 'Series directas por músculo'), el('p', 'mut', 'La zona rayada va del objetivo al máximo para nivel ' + NIVEL_TXT[nivel].toLowerCase() + '. Es una referencia orientativa, no una medida exacta.'), barrasVolumen(r, nivel)),
      nodo('div', 'panel gen-vol', comparacion(r)));
    (r.dias || []).forEach((d, i) => {
      const ej = d.ejercicios || [], box = el('div', 'panel gday'), ns = ej.reduce((a, x) => a + (parseInt(x.series, 10) || 0) + (x.extra || 0), 0);
      box.append(el('h3', null, 'Día ' + (i + 1) + ' · ' + String(d.nombre || '')), el('p', 'gday-meta', ej.length + ' ejercicios · ' + ns + ' series · unos ' + GEN.minutosDe(comoDias({ dias: [d] })[0].ejercicios) + ' min'));
      if ((d.calentamiento || []).length) box.append(nodo('p', 'tnote', el('b', null, 'Calentamiento: '), d.calentamiento.join(' · ')));
      const wrap = el('div', 'tbl'); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Ejercicios de ' + (d.nombre || 'este día'));
      const tb = el('table'), hr = el('tr'); ['#', 'Ejercicio', 'Músculo', 'Series × reps', 'RIR', 'Tempo', 'Descanso'].forEach(x => hr.append(el('th', null, x))); tb.append(hr);
      ej.forEach((x, k) => {
        const tr = el('tr'), c = el('td', 'ex-c'), nb = el('b', null, String(x.nombre || '')), id = x.id || MOTOR.ejercicio(x.nombre).id; tr.append(el('td', 'num', String(k + 1)));
        if (x.mejora) nb.append(el('span', 'chip gold vtag', 'Prioridad')); if (RG.tecnicas[x.tech]) nb.append(el('span', 'chip vtag', RG.tecnicas[x.tech].l));
        c.append(nb, el('small', null, String(x.tecnica || '')), el('small', null, 'Alternativa: ' + String(x.alternativa || '—'))); if (MOTOR.porId(id)) { const v = boton('Ver ficha', 'link', () => verFicha(id)); v.setAttribute('aria-label', 'Ver ficha de ' + x.nombre); c.append(v); } tr.append(c);
        tr.append(el('td', null, String(x.musculo || '')), el('td', 'num', String(x.series || '') + (x.extra ? ' + ' + x.extra : '') + ' × ' + String(x.reps || '')), el('td', 'num', String(x.rir || '')), el('td', 'num', String(x.tempo || '')), el('td', null, String(x.descanso || ''))); tb.append(tr);
      });
      wrap.append(tb); box.append(wrap); if (d.finisher) box.append(nodo('div', 'fin', el('b', null, 'Finisher'), String(d.finisher))); out.append(box);
    });
    if ((r.notas || []).length) { const n = el('div', 'panel gen-meta'), ul = el('ul', 'claves'); n.append(el('h4', null, 'Notas')); r.notas.forEach(x => ul.append(el('li', null, String(x)))); n.append(ul); out.append(n); }
  }
  function toText(r){ let s = r.nombre + '\n' + (r.resumen || '') + '\n'; (r.dias || []).forEach((d, i) => { s += '\nDía ' + (i + 1) + ' · ' + d.nombre + '\n'; (d.ejercicios || []).forEach((x, k) => { s += (k + 1) + '. ' + x.nombre + ' (' + x.musculo + ') ' + x.series + (x.extra ? '+' + x.extra : '') + '×' + x.reps + ' · RIR ' + x.rir + ' · Tempo ' + x.tempo + ' · ' + x.descanso + '\n   ' + x.tecnica + ' | Alt: ' + x.alternativa + '\n'; }); if (d.finisher) s += 'Finisher: ' + d.finisher + '\n'; }); (r.avisos || []).concat(r.notas || []).forEach(n => s += '\n- ' + n); return s; }

  // ----- pasar a mi plan -----
  function toPlanDay(d, i, r){
    const ex = (d.ejercicios || []).map(x => [String(x.nombre), String(x.musculo), Math.max(1, Math.min(10, parseInt(x.series, 10) || 3)), String(x.reps), String(x.rir), String(x.tempo), String(x.descanso), String(x.tecnica || ''), String(x.alternativa || '—'), x.mejora ? 1 : 0, x.tech || '']);
    const grp = []; ex.forEach(x => groupsOf(x[1]).forEach(g => { if (!grp.includes(g)) grp.push(g); }));
    const min = GEN.minutosDe(comoDias({ dias: [d] })[0].ejercicios), primero = ex[0] ? ex[0][0].toLowerCase() : 'el primer ejercicio';
    return { n: i + 1, t: String(d.nombre || 'Día ' + (i + 1)), s: grp.slice(0, 4).map(g => MUS_LABEL[g]).join(' · '), dur: '≈ ' + min + ' min', p: d.prioridad === undefined ? i === 0 : !!d.prioridad,
      obj: 'Hoy trabajas ' + conComas(grp.map(g => MUS_LABEL[g].toLowerCase())) + '. Anota peso y repeticiones de cada serie.',
      wu: d.calentamiento || ['5 min de movimiento suave'].concat(grp.slice(0, 3).map(g => RG.calentamiento[g]).filter(Boolean), ['Series de aproximación en ' + primero + ': 50 %×8 y 70 %×4 del peso de hoy']),
      k: ['Empieza por el ejercicio 1: es el que más importa hoy.', 'Deja las repeticiones en reserva que marca cada ejercicio.', 'Si algo duele, para ese ejercicio y cámbialo.'],
      fr: 'La constancia gana a la motivación.', fin: String(d.finisher || ''), ex };
  }
  function adoptRoutine(r, btn, dias){
    const hasData = Object.values(S.prog).some(w => w && Object.keys(w).length);
    if (hasData && btn && btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Empieza una semana 1 nueva; tu historial se conserva. Pulsa otra vez para confirmar'; return; }
    histArchivar(); pg.sel = ''; const pv = $('#progDetalle'); if (pv) pv.replaceChildren();
    const nivel = NIVEL_TXT[r.nivel] ? r.nivel : nivelAct();
    S.prog = {}; S.over = conservar(S.over); S.week = 1; S.day = 1;
    setPlan(Object.assign({ v: 2, salud: r.salud || undefined, nombre: String(r.nombre || 'Rutina'), nivel, per: { n: r.semanas || 6, suave: r.reparto === 'regreso' }, dias: dias || (r.dias || []).map((d, i) => toPlanDay(d, i, r)) },
      r.objetivo ? { objetivo: r.objetivo } : {}, r.reparto ? { reparto: r.reparto } : {}, r.programa ? { programa: r.programa } : {}));
    persistAllClear(); persistState(); renderAll();
    irA('plan'); $('#plan').scrollIntoView({ behavior: 'smooth', block: 'start' }); return true;
  }

  // ----- cuestionario -----
  const CONSEJO_MUS = { pecho: 'Press inclinado y aperturas con pausa en el estiramiento.', dorsal: 'Un tirón vertical y uno horizontal, llevando los codos hacia la cadera.', hombro: 'Laterales dos veces por semana, sin balanceo.', cuadriceps: 'Recorrido completo y bajada controlada.', femoral: 'Una bisagra de cadera y una flexión de rodilla.', gluteo: 'Empuje de cadera con pausa arriba y abducción.', biceps: 'Un curl con palma arriba y otro con agarre neutro.', triceps: 'Un ejercicio por encima de la cabeza y otro con el codo abajo.', pantorrilla: 'Pausa de 1–2 s en el estiramiento.', abs: 'Enrollar el tronco y ejercicios de estabilidad.', trapecio: 'Encogimientos con pausa arriba.', aductor: 'Aducción en máquina o polea con recorrido completo, y sentadillas profundas.', antebrazo: 'Flexión y extensión de muñeca; los tirones pesados sin correas también cuentan.' };
  const NOTAS_OBJ = {
    masa: ['Comer suficiente, con proteína en cada comida, ayuda más que comer sin límite.'],
    bajar: ['Bajar despacio conserva mejor el músculo. Cuánto comer conviene verlo con un nutricionista. Mantén las cargas mientras puedas.', 'Camina a diario y deja el cardio lejos de los días de pierna.'],
    fuerza: ['El básico del día va primero y con descansos largos. No hace falta probar tu máximo.'], powerbuilding: ['El básico pesado marca el día; el resto es trabajo de músculo con buena técnica.'], salud: ['Dos o tres sesiones que cumples valen más que cinco que no.'],
    classic: ['Proporción: hombros, dorsal y piernas completas hasta la pantorrilla.', 'Practica poses 5 min al terminar.'], mens: ['Hombro lateral y dorsal dan la forma de V; la pierna queda a mantenimiento, no fuera.']
  };
  const QZ = [
    { id: 'anios', t: '¿Cuánto llevas entrenando con pesas de forma constante?', h: 'Cuenta solo el tiempo que entrenaste con regularidad.', o: [['0', 'Menos de 1 año', 'Estás aprendiendo los movimientos'], ['1', 'De 1 a 3 años', 'Ya dominas lo básico'], ['3', 'Más de 3 años', 'Años de constancia'], ['pausa', 'Vuelvo tras una pausa', 'Semanas o meses sin entrenar']] },
    { id: 'prog', t: '¿Cómo va tu progreso en los ejercicios principales?', h: 'Press, sentadilla, remo… los que más pesan.', o: [['progresa', 'Subo a menudo', 'Peso o repeticiones casi cada semana'], ['lento', 'Subo despacio', 'Cada varias semanas'], ['estancado', 'Llevo meses igual', '']] },
    { id: 'meta', t: '¿Cuál es tu objetivo principal?', h: 'Define las repeticiones, los descansos y el volumen.', o: Object.entries(OBJ_TXT).map(([k, o]) => [k, o.l, o.t]) },
    { id: 'dias', t: '¿Cuántos días por semana puedes entrenar?', h: 'Elige los que de verdad vas a cumplir.', o: [['2', '2 días', 'Cuerpo completo'], ['3', '3 días', 'Cuerpo completo'], ['4', '4 días', 'Torso y pierna'], ['5', '5 días', 'Torso, pierna, empuje, tirón y pierna'], ['6', '6 días', 'Empuje, tirón y pierna, dos veces']] },
    { id: 'disp', multi: 7, t: '¿Qué días sueles poder?', h: 'Opcional. Sirve para colocar las sesiones en tu semana.', o: DIA_LARGO.map((d, i) => [String(i + 1), d.charAt(0).toUpperCase() + d.slice(1), '']) },
    { id: 'min', t: '¿Cuánto tiempo tienes por sesión?', h: 'Contando el calentamiento y los descansos.', o: RG.tiempo.minutos.map(n => [String(n), n + ' minutos', { 30: 'Pocas series, bien hechas', 45: 'Sesión corta', 60: 'Lo más habitual', 75: 'Con margen', 90: 'Sesión larga' }[n]]) },
    { id: 'eq', t: '¿Qué equipo tienes?', h: 'Solo saldrán ejercicios que puedas hacer. Luego puedes ajustarlo pieza a pieza.', o: EQ_PRESET.map(([k, l, d]) => [k, l, d]) },
    { id: 'weak', multi: 3, t: '¿Qué músculos quieres priorizar?', h: 'Hasta 3, o ninguno. Reciben más series y van primero en su sesión.', o: Object.entries(RG.musculos).map(([k, l]) => [k, l, '']) },
    { id: 'estilo', t: '¿Con qué te gusta más entrenar?', h: 'Se tiene en cuenta cuando hay varias opciones parecidas.', o: [['mixto', 'De todo un poco', ''], ['maquinas', 'Máquinas y poleas', ''], ['libres', 'Pesos libres', '']] },
    { id: 'recup', cuando: () => RECUP, t: '¿Cómo te recuperas últimamente?', h: 'Opcional. Se usa para esta rutina y no se guarda en tu perfil.', o: [['sin', 'Prefiero no decirlo', ''], ['buena', 'Bien', 'Duermo y llego con ganas'], ['media', 'Regular', ''], ['baja', 'Mal', 'Duermo poco o llego cansado']] },
    { id: 'les', t: '¿Tienes alguna molestia?', h: 'Se evitan los ejercicios que suelen exigir esa zona. No es una rutina de rehabilitación.', o: [['ninguna', 'Ninguna', ''], ['rodilla', 'Rodilla', ''], ['hombro', 'Hombro', ''], ['lumbar', 'Zona lumbar', '']] }
  ];
  const Z = { step: 0, ans: {} }, preguntas = () => QZ.filter(q => !q.cuando || q.cuando());
  /** Del cuestionario al perfil. El nivel sale de la experiencia, no de cuánto quieras entrenar. */
  function profile(){
    const a = Z.ans, eq = EQ_PRESET.find(x => x[0] === a.eq) || EQ_PRESET[0], previo = perfilAct();
    const nivel = a.anios === '3' ? (a.prog === 'progresa' ? 'intermedio' : 'avanzado') : a.anios === '1' ? 'intermedio' : a.anios === 'pausa' ? (S.over['motor'] ? nivelAct() : 'intermedio') : 'principiante';
    return Object.assign(previo, { nivel, objetivo: a.meta || 'masa', dias: parseInt(a.dias, 10) || 4, minutos: parseInt(a.min, 10) || 75, equipo: conDetalle(eq[3]), prioridades: (a.weak || []).slice(), estilo: a.estilo || 'mixto', rendimiento: a.prog || 'progresa', pausa: a.anios === 'pausa', disp: (a.disp || []).map(Number), reparto: 'auto' });
  }
  const NIVEL_WHY = {
    principiante: 'Llevas poco tiempo: progresas con menos series y ejercicios estables, dejando 2–3 repeticiones en reserva y sin técnicas avanzadas.',
    intermedio: 'Ya dominas lo básico: puedes con más series y acercarte algo más al fallo en los aislamientos.',
    avanzado: 'Con años de constancia cuesta más mejorar: hay más series disponibles y conviene concentrarlas en lo que priorizas.'
  };
  function renderQuiz(){
    const box = $('#quiz'); if (!box) return; box.replaceChildren(); const lista = preguntas();
    if (Z.step >= lista.length) return renderProfile(box);
    const q = lista[Z.step], cur = Z.ans[q.id];
    const bar = el('div', 'qbar'), fill = el('i'); fill.style.width = (Z.step / lista.length * 100) + '%'; bar.append(fill);
    box.append(el('div', 'eyebrow', 'Pregunta ' + (Z.step + 1) + ' de ' + lista.length), bar, el('h3', 'qt', q.t), el('p', 'mut qh', q.h));
    const grid = el('div', 'qopts' + (q.o.length > 6 && q.multi ? ' cortas' : '')); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', q.t);
    q.o.forEach(([v, l, d], i) => {
      const b = el('button', 'opt'); b.type = 'button'; b.setAttribute('aria-pressed', String(q.multi ? (cur || []).includes(v) : cur === v)); b.append(el('b', null, l)); if (d) b.append(el('small', null, d));
      b.addEventListener('click', () => {
        if (q.multi) { const arr = (Z.ans[q.id] = Z.ans[q.id] || []), k = arr.indexOf(v); if (k >= 0) arr.splice(k, 1); else if (arr.length < q.multi) arr.push(v); } else Z.ans[q.id] = v;
        renderQuiz(); const n = document.querySelectorAll('#quiz .opt')[i]; if (n) n.focus({ preventScroll: true });
      });
      grid.append(b);
    });
    box.append(grid);
    const back = boton('Atrás', 'btn', () => { Z.step--; renderQuiz(); }), next = boton(Z.step === lista.length - 1 ? 'Ver mi perfil' : 'Siguiente', 'btn gold', () => { Z.step++; renderQuiz(); try { $('#quiz').scrollIntoView({ block: 'nearest' }); } catch(e) {} });
    back.disabled = Z.step === 0; next.disabled = !q.multi && !Z.ans[q.id]; box.append(nodo('div', 'qnav', back, next));
  }
  function renderProfile(box){
    ponPref('ui-quiz', '1');
    const p = profile(), a = Z.ans, q = Object.assign({}, p, { les: SALUD ? a.les || 'ninguna' : 'ninguna', recup: RECUP ? a.recup || 'sin' : 'sin' }), sug = GEN.elegirReparto(GEN.perfil(q)), base = RG.volumen.base[p.nivel];
    box.append(el('div', 'eyebrow', 'Tu perfil'), el('h3', 'qt', NIVEL_TXT[p.nivel] + ' · ' + OBJ_TXT[p.objetivo].l + ' · ' + p.dias + ' días'));
    const fig = el('dl', 'pplan'), eq = EQ_PRESET.find(x => x[0] === a.eq) || EQ_PRESET[0];
    [['Reparto', RG.repartos[sug.clave].l], ['Series de referencia', 'Pecho y dorsal ' + base.pecho + ' · brazos ' + base.biceps + ' por semana'], ['Sesiones', 'Hasta ' + p.minutos + ' min'], ['Equipo', eq[1]]].forEach(([x, y]) => { const d = el('div'); d.append(el('dt', null, x), el('dd', null, y)); fig.append(d); }); box.append(fig);
    const tarjeta = (t, ...n) => nodo('div', 'pcard', el('b', null, t), ...n), lista = l => { const u = el('ul'); l.forEach(x => u.append(el('li', null, x))); return u; };
    box.append(nodo('div', 'pcards', tarjeta('Tu nivel', el('p', null, NIVEL_WHY[p.nivel])), tarjeta('Por qué este reparto', lista(sug.motivo.concat(sug.privado, RG.repartos[sug.clave].t))),
      tarjeta('Tu objetivo', el('p', null, OBJ_TXT[p.objetivo].t), lista(NOTAS_OBJ[p.objetivo])), tarjeta('Tus prioridades', p.prioridades.length ? lista(p.prioridades.map(k => musTxt(k) + ': ' + CONSEJO_MUS[k])) : el('p', null, 'No marcaste ninguna: el volumen se reparte según tu nivel.'))));
    const pasos = el('ol'); ['En la semana 1 encuentra el peso de cada ejercicio con repeticiones de sobra y anótalo.', 'Haz las sesiones en orden. Si una semana fallas alguna, la app te ayuda a elegir cuál hacer; no hace falta juntarlas ni recuperarlas.', 'Desde la segunda sesión de cada ejercicio la app te sugiere el peso y te explica por qué. Tú decides.'].concat(q.les !== 'ninguna' ? [SEGURIDAD.REGLA] : []).forEach(x => pasos.append(el('li', null, x)));
    box.append(nodo('div', 'psteps', el('b', null, 'Cómo empezar'), pasos));
    const go = boton('Generar mi rutina y llevarla a mi plan', 'btn gold', () => aplicarCuestionario(p, true)); go.id = 'qGo';
    box.append(nodo('div', 'qnav', boton('Repetir cuestionario', 'btn', () => { Z.step = 0; Z.ans = {}; renderQuiz(); }), boton('Verla antes de decidir', 'btn', () => aplicarCuestionario(p, false)), go));
  }
  /** Tres datos y una rutina prudente. El resto (molestias, prioridades, técnicas) se afina después en el cuestionario. */
  function inicioRapido(){
    const e = inicioRapido.e = inicioRapido.e || { nivel: 'principiante', dias: 3, eq: 'gym' }, box = nodo('div', 'rapido');
    const crear = boton('Crear mi rutina', 'btn gold', b => {
      P = Object.assign(perfilAct(), { nivel: e.nivel, dias: +e.dias, minutos: 60, objetivo: 'masa', equipo: conDetalle(EQ_PRESET.find(x => x[0] === e.eq)[3]), reparto: 'auto' }); Psal = { les: 'ninguna', recup: 'sin' };
      const r = GEN.generar(pedido()); guardarPerfil(); ponPref('ui-quiz', '1'); renderRoutine(r); adoptRoutine(r, b); pintarGenerador(); });
    box.append(segmentos('Tu experiencia con pesas', [['principiante', 'Menos de 1 año'], ['intermedio', '1 a 3 años'], ['avanzado', 'Más de 3']], e.nivel, v => { e.nivel = v; }),
      segmentos('Días por semana', [2, 3, 4, 5, 6].map(n => [n, String(n)]), e.dias, v => { e.dias = v; }), selector('Dónde entrenas', 'rapEq', EQ_PRESET.map(x => [x[0], x[1]]), e.eq, v => { e.eq = v; }), crear);
    return box;
  }
  function aplicarCuestionario(p, adoptar){
    const les = Z.ans.les || 'ninguna';
    if (faltaPermiso(les)) { const box = $('#quiz'); let m = box.querySelector('.sin-permiso'); if (!m) { m = el('p', 'status err sin-permiso'); m.setAttribute('role', 'alert'); box.append(m); } m.replaceChildren(avisoPermiso()); return; }
    P = p; Psal = { les, recup: Z.ans.recup || 'sin' }; const r = GEN.generar(pedido()); 
    if (adoptar) { const btn = $('#qGo'), confirma = Object.values(S.prog).some(w => w && Object.keys(w).length) && btn.dataset.sure !== '1'; if (!confirma) guardarPerfil(); renderRoutine(r); adoptRoutine(r, btn); if (!confirma) pintarGenerador(); return; }
    guardarPerfil(); pintarGenerador(); renderRoutine(r); mostrarId('generador'); $('#genOut').scrollIntoView({ block: 'start' });
  }

  // ----- biblioteca de programas -----
  const CAT_TXT = { general: 'Hipertrofia general', fuerza: 'Fuerza', gluteo: 'Glúteo', piernas: 'Piernas', pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', brazos: 'Brazos', casa: 'Casa y poco equipo', tiempo: 'Poco tiempo', definicion: 'Perder grasa', regreso: 'Volver a entrenar' };
  const pg = { cat: '', nivel: '', dias: '', min: '', eq: false, sel: '', montada: false };
  let pgCache = {}, pgFirma = '';
  function programaDe(pr){
    const o = pg.eq ? { equipo: perfilAct().equipo, excluidos: perfilAct().excluidos } : pr.equipo ? { equipo: pr.equipo } : {}, f = JSON.stringify(pg.eq ? o : 0); if (f !== pgFirma) { pgFirma = f; pgCache = {}; }
    return pgCache[pr.id] = pgCache[pr.id] || GEN.programa(pr, o);
  }
  const minProg = r => Math.max(...r.dias.map(d => d.minutos));
  function progresoPrograma(){
    if (!planNuevo()) return null;
    const hechas = [], n = SEM.length; let ses = 0; SEM.forEach(([w]) => { const s = weekStats(w); hechas.push(s.tot ? s.done / s.tot : 0); ses += PLAN.filter(d => dayStats(w, d.n).done > 0).length; });
    const barras = el('ol', 'pg-sem'); barras.setAttribute('aria-label', 'Avance por semana'); hechas.forEach((v, i) => { const li = el('li', i + 1 === S.week ? 'act' : ''), b = el('i'); b.style.height = Math.round(v * 100) + '%'; const c = nodo('span', 'pg-b', b); li.append(c, el('span', null, 'S' + (i + 1))); li.setAttribute('aria-label', 'Semana ' + (i + 1) + ': ' + Math.round(v * 100) + ' %'); barras.append(li); });
    return nodo('article', 'tarjeta pg-act', el('h3', null, CUSTOM.nombre), el('p', null, 'Semana ' + S.week + ' de ' + n + ' · ' + SEM[S.week - 1][1] + ' · ' + plural(ses, 'sesión registrada', 'sesiones registradas') + ' de ' + n * PLAN.length + '.'), barras, el('p', 'tnote', 'Las sesiones que no haces no cuentan en tu contra.'), nodo('div', 'acciones', enlace('Ir a mi plan', '#plan', 'btn')));
  }
  function pintarProgramas(){
    const box = $('#progBody'); if (!box) return;
    if (!pg.montada) {
      pg.montada = true;
      const sel = (t, ops, k) => { const s = el('select'); [['', 'Todos']].concat(ops).forEach(([v, l]) => { const o = el('option', null, l); o.value = v; s.append(o); }); s.addEventListener('change', () => { pg[k] = s.value; listaProgramas(); }); return nodo('label', 'campo', el('span', null, t), s); };
      const chk = el('input'); chk.type = 'checkbox'; chk.addEventListener('change', () => { pg.eq = chk.checked; listaProgramas(); if (pg.sel) detallePrograma(); });
      const act = el('div'); act.id = 'progActual'; const det = el('div', 'gen-out'); det.id = 'progDetalle'; const cu = el('p', 'tnote'); cu.id = 'progCuenta'; cu.setAttribute('role', 'status'); const ul = el('ul', 'pg-lista'); ul.id = 'progLista';
      const nada = vacio_('Ningún programa con esos filtros', 'Quita alguno o crea una rutina a tu medida.', enlace('Crear una rutina', '#generador', 'btn gold')); nada.id = 'progNada';
      box.append(act, nodo('div', 'bib-filtros pg-filtros', sel('Enfoque', Object.entries(CAT_TXT), 'cat'), sel('Nivel', Object.entries(NIVEL_TXT), 'nivel'), sel('Días', [2, 3, 4, 5, 6].map(n => [n, n + ' días']), 'dias'), sel('Tiempo por sesión', [[45, 'Hasta 45 min'], [60, 'Hasta 60 min'], [75, 'Hasta 75 min']], 'min')),
        nodo('label', 'mas-chk', chk, el('span', null, 'Adaptar a mi equipo y a los ejercicios que no quiero')), det, cu, ul, nada);
    }
    const a = $('#progActual'), q = progresoPrograma(); a.replaceChildren(); if (q) a.append(q); listaProgramas();
  }
  function listaProgramas(){
    const l = GEN.PROGRAMAS.filter(x => (!pg.cat || x.cat === pg.cat) && (!pg.nivel || x.nivel === pg.nivel) && (!pg.dias || x.dias.length === +pg.dias)).map(x => [x, programaDe(x)]).filter(([, r]) => !pg.min || minProg(r) <= +pg.min);
    $('#progCuenta').textContent = plural(l.length, 'programa', 'programas'); $('#progNada').hidden = !!l.length; const ul = $('#progLista'); ul.replaceChildren();
    l.forEach(([x, r]) => {
      const b = boton('', 'pg-item', () => { pg.sel = x.id; detallePrograma(); $('#progDetalle').scrollIntoView({ block: 'start' }); const h = $('#progDetalle h3'); if (h) h.focus({ preventScroll: true }); });
      const top = r.presupuesto.slice().sort((m, n) => n.directas - m.directas).slice(0, 3).map(m => musTxt(m.m).toLowerCase());
      b.append(nodo('span', 'chips', insignia(CAT_TXT[x.cat]), insignia(NIVEL_TXT[x.nivel]), CUSTOM && CUSTOM.programa === x.id && insignia('Tu programa', 'activa')), el('b', null, x.nombre), el('span', 'pg-res', x.resumen), el('span', 'pg-dat', x.dias.length + ' días · ≈ ' + minProg(r) + ' min · ' + x.semanas + ' semanas'), el('span', 'pg-dat', 'Más series: ' + conComas(top)));
      const cambios = pg.eq ? r.avisos.filter(t => /se cambió|se quitó/.test(t)).length : 0; if (cambios) b.append(el('span', 'pg-dat', plural(cambios, 'ejercicio adaptado', 'ejercicios adaptados')));
      ul.append(nodo('li', null, b));
    });
  }
  function detallePrograma(){
    const x = GEN.PROGRAMAS.find(p => p.id === pg.sel), box = $('#progDetalle'); if (!x) { box.replaceChildren(); return; }
    renderRoutine(programaDe(x), box); box.prepend(nodo('div', 'bib-cab', el('span', null, 'Vista previa: tu plan no cambia hasta que lo confirmes.'), boton('Cerrar programa', 'link', () => { pg.sel = ''; box.replaceChildren(); $('#progLista').scrollIntoView({ block: 'start' }); })));
  }

  // ----- adaptar la sesión de hoy -----
  const claveSes = (w, d) => 'ses|' + w + '|' + d.n;
  let cortaVer = '';   // propuesta de sesión corta sin confirmar: «semana|día|minutos»
  let lugarVer = '';   // propuesta de otro lugar sin confirmar: «semana|día|lugar»
  /** Qué cambiaría hoy con el equipo de otro lugar. No aplica nada. */
  function propuestaLugar(d, w, l){
    const eq = equipoLugar(l), lista = exFor(w, d).filter(x => x.i < d.ex.length), usados = lista.filter(x => GEN.disponible(x.id, eq)).map(x => x.id), sub = {}, n = {}, p = Object.assign(perfilAct(), { les: 'ninguna', equipo: eq });
    lista.forEach(x => {
      if (GEN.disponible(x.id, eq) || !MOTOR.porId(x.id)) return;
      if (Array.from({ length: x.n }).some((_, j) => dato(w, d.n, x, j).ok)) return;   // ya empezado: se queda
      const id = porHistorial(GEN.alternativas(x.id, p, usados, 6).filter(q => !conDolor(q)))[0]; if (id) { sub[x.i] = MOTOR.porId(id).nombre; usados.push(id); } else n[x.i] = 0;
    });
    return { sub, n };
  }
  /** Primero lo que ya has hecho antes: así hay un peso de referencia y tu historial sigue. */
  const porHistorial = ids => ids.map((id, i) => [porEj(id).length ? 0 : 1, i, id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  function bloqueLugar(d, w){
    const g = lugares(); if (!g) return null; const otro = g.act === 'casa' ? 'gym' : 'casa', box = el('div', 'lugar-hoy'), marca = w + '|' + d.n + '|' + otro, b = boton('Hoy entreno en ' + (otro === 'casa' ? 'casa' : 'el gimnasio'), 'btn', () => { lugarVer = lugarVer === marca ? '' : marca; renderSession(); });
    b.setAttribute('aria-expanded', String(lugarVer === marca)); box.append(b); if (lugarVer !== marca) return box;
    const r = propuestaLugar(d, w, otro), ul = el('ul', 'claves'), nom = i => exFor(w, d).find(x => x.i === +i).name;
    Object.keys(r.sub).forEach(i => ul.append(el('li', null, nom(i) + ' → ' + r.sub[i]))); Object.keys(r.n).forEach(i => ul.append(el('li', null, nom(i) + ': hoy no, sin un ejercicio equivalente')));
    const hay = ul.childElementCount;
    box.append(nodo('div', 'propuesta', el('b', null, hay ? 'Propuesta con tu equipo de ' + LUGAR_TXT[otro].toLowerCase() : 'No hace falta cambiar nada'), ul, hay && el('p', 'tnote', 'Solo cambia hoy. El peso no tiene por qué ser el mismo.'),
      nodo('div', 'acciones', hay ? boton('Usar solo hoy', 'btn gold', () => { const k = claveSes(w, d), t = S.over[k] || {}; S.over[k] = Object.assign({}, t, { lugar: otro, sub: Object.assign({}, t.sub, r.sub), n: Object.assign({}, t.n, r.n) }); if (!Object.keys(S.over[k].n).length) delete S.over[k].n; lugarVer = ''; persistPlan(); renderAll(); }) : false, boton('Cerrar', 'link', () => { lugarVer = ''; renderSession(); }))));
    return box;
  }
  function bloqueAdaptar(d, w){
    const det = el('details', 'adaptar'), k = claveSes(w, d), t = S.over[k], marca = w + '|' + d.n + '|'; det.open = !!t || cortaVer.startsWith(marca) || lugarVer.startsWith(marca);
    det.append(el('summary', null, t ? 'Sesión adaptada solo para hoy' : lugares() ? '¿Tienes menos tiempo hoy o entrenas en otro sitio?' : '¿Tienes menos tiempo hoy?'));
    if (t) {
      const cambios = [], deN = i => (d.ex[i] || [])[0]; Object.keys(t.n || {}).forEach(i => { if (deN(i)) cambios.push(deN(i) + (t.n[i] ? ': ' + plural(t.n[i], 'serie', 'series') : ': hoy no')); });
      Object.keys(t.r || {}).forEach(i => { if (deN(i) && (t.n || {})[i] !== 0) cambios.push(deN(i) + ': descanso de ' + t.r[i] + ' s'); }); Object.keys(t.sub || {}).forEach(i => cambios.push(deN(i) + ' → ' + t.sub[i]));
      const ul = el('ul', 'claves'); cambios.forEach(x => ul.append(el('li', null, x))); det.append(ul, boton('Volver a la sesión completa', 'btn', () => { delete S.over[k]; persistPlan(); renderAll(); })); if (t.n || t.r || t.lugar) return det;
    }
    const lg = bloqueLugar(d, w); if (lg) det.append(lg);
    const lista = exFor(w, d), ej = lista.map(x => ({ id: x.id, m: groupsOf(x.mus)[0], series: x.n, reps: x.reps, seg: parseRest(x.rest) })), total = GEN.minutosDe(ej), fila = el('div', 'acciones');
    det.append(el('p', 'tnote', 'La sesión completa se estima en ' + total + ' minutos. Elige cuánto tienes y mira la propuesta antes de aceptarla.'));
    RG.tiempo.minutos.filter(m => m < total).forEach(m => { const b = boton(m + ' min', 'btn', () => { cortaVer = w + '|' + d.n + '|' + m; renderSession(); }); b.setAttribute('aria-pressed', String(cortaVer === w + '|' + d.n + '|' + m)); fila.append(b); });
    if (!fila.childElementCount) { det.append(el('p', 'tnote', 'Ya es una sesión corta.')); return det; } det.append(fila);
    const [cw, cd, cm] = cortaVer.split('|').map(Number);
    if (cw === w && cd === d.n && cm) {
      const r = GEN.sesionCorta(ej, cm, P ? P.prioridades : []), ul = el('ul', 'claves'), n = Object.assign({}, (t || {}).n), rr = {};
      r.descansos.forEach(c => { const x = lista[c.i]; if (x.i >= d.ex.length) return; rr[x.i] = c.ahora; ul.append(el('li', null, x.name + ': descanso de ' + c.antes + ' a ' + c.ahora + ' s')); });
      r.cambios.forEach(c => { const x = lista[c.i], hechas = Array.from({ length: x.n }).filter((_, j) => dato(w, d.n, x, j).ok).length, q = Math.max(c.ahora, hechas); if (q === x.n) return; n[x.i] = q; ul.append(el('li', null, x.name + ': ' + (q ? x.n + ' → ' + plural(q, 'serie', 'series') : 'hoy no'))); });
      det.append(nodo('div', 'propuesta', el('b', null, 'Propuesta para ' + cm + ' minutos (≈ ' + r.minutos + ')'), ul, r.cabe ? false : el('p', 'tnote', 'Con menos series dejaría de valer la pena: es lo mínimo razonable.'), el('p', 'tnote', 'Primero se acortan descansos y después series. Se mantiene lo importante del día y no hace falta recuperar lo que quitas.'),
        nodo('div', 'acciones', boton('Usar solo hoy', 'btn gold', () => { S.over[k] = Object.assign({}, t, Object.keys(n).length ? { n } : {}, Object.keys(rr).length ? { r: rr } : {}); cortaVer = ''; persistPlan(); renderAll(); }), boton('Dejarla como está', 'link', () => { cortaVer = ''; renderSession(); }))));
    }
    return det;
  }
  /** Máquina ocupada: otro ejercicio con la misma función, solo por hoy. */
  function bloqueOcupado(d, w, X){
    if (X.i >= d.ex.length) return null; const k = claveSes(w, d), t = S.over[k] || {}, puesto = (t.sub || {})[X.i];
    const quitar = () => { const s = Object.assign({}, t.sub); delete s[X.i]; const o = Object.assign({}, t, { sub: s }); if (!Object.keys(s).length) delete o.sub; if (Object.keys(o).some(q => q !== 'lugar')) S.over[k] = o; else delete S.over[k]; persistPlan(); renderAll(); };
    const det = el('details', 'ocupado'); det.append(el('summary', null, puesto ? 'Cambiado solo por hoy' : '¿Está ocupado? Cámbialo solo por hoy'));
    if (puesto) { det.append(boton('Volver a ' + X.alt.toLowerCase(), 'btn', quitar)); return det; }
    const p = Object.assign(perfilAct(), { les: 'ninguna', equipo: equipoHoy(w, d) || null }), otros = porHistorial(GEN.alternativas(X.id, p, exFor(w, d).map(x => x.id), 6).filter(id => !conDolor(id))).slice(0, 3);
    if (!otros.length) { det.append(el('p', 'tnote', 'No hay otro ejercicio parecido con tu equipo. Puedes pasar al siguiente y volver después.')); return det; }
    const fila = el('div', 'acciones'), mov = (MOTOR.porId(X.id) || {}).patron; let conocido = false, distinto = false;
    otros.forEach(id => { const f = MOTOR.porId(id), n = f.nombre, ya = porEj(id).length > 0, b = boton(n, 'btn', () => { S.over[k] = Object.assign({}, t, { sub: Object.assign({}, t.sub, { [X.i]: n }) }); persistPlan(); renderAll(); }); if (ya) { conocido = true; b.append(el('small', null, 'ya lo hiciste')); } else if (f.patron !== mov) { distinto = true; b.append(el('small', null, 'otro movimiento')); } fila.append(b); });
    det.append(fila, el('p', 'tnote', (conocido ? 'Primero salen los que ya has hecho: tienes un peso de referencia. ' : '') + (distinto ? 'Los de otro movimiento trabajan el mismo músculo de forma algo distinta. ' : '') + 'Las series se guardan a nombre del ejercicio que hagas. El peso no tiene por qué ser el mismo.')); return det;
  }

  // ----- sesiones perdidas -----
  let quedanDias = 0;
  /** Músculos de la última sesión, si fue ayer u hoy: conviene no repetirlos seguido. */
  function ultimosMusculos(){ const h = Object.values(histTodo()).filter(e => e.f), u = h.reduce((a, e) => e.f > a ? e.f : a, ''); return u && Date.parse(hoyISO()) - Date.parse(u) <= 864e5 ? [...new Set(h.filter(e => e.f === u).flatMap(e => groupsOf(e.m)))] : []; }
  function tarjetaReorganizar(){
    const w = S.week, k = 'orden|' + w, hecho = S.over[k], n = plural;
    if (hecho) {
      const nom = q => (PLAN.find(d => d.n === q) || {}).t; if (!(hecho.f || []).length) return null;
      return nodo('article', 'tarjeta reorg', el('h3', null, 'Semana reorganizada'), el('p', null, 'Esta semana: ' + conComas((hecho.o || []).map(nom)) + '. Se deja pasar: ' + conComas(hecho.f.map(nom)) + '.'), nodo('div', 'acciones', boton('Volver al orden normal', 'btn', () => { delete S.over[k]; quedanDias = 0; persistPlan(); renderAll(); })));
    }
    const pend = PLAN.filter(d => { const s = dayStats(w, d.n); return s.tot && s.done === 0; }), hechos = PLAN.filter(d => dayStats(w, d.n).done > 0); if (pend.length < 2 || !hayMarcas()) return null;
    const card = nodo('article', 'tarjeta reorg', el('h3', null, '¿Te quedan menos días esta semana?'), el('p', null, 'Faltan ' + n(pend.length, 'sesión', 'sesiones') + '. Dinos cuántas puedes hacer y te proponemos cuáles.')), fila = el('div', 'acciones');
    for (let i = 1; i < pend.length && i <= 4; i++) { const b = boton(n(i, 'sesión', 'sesiones'), 'btn', () => { quedanDias = i; renderHoy(); }); b.setAttribute('aria-pressed', String(quedanDias === i)); fila.append(b); } card.append(fila);
    if (quedanDias && quedanDias < pend.length) {
      const mus = d => [...new Set(d.ex.flatMap(x => groupsOf(x[1])))], r = GEN.reorganizar(pend.map(d => ({ n: d.n, musculos: mus(d), prioridad: d.p })), quedanDias, hechos.flatMap(mus), ultimosMusculos());
      card.append(nodo('div', 'propuesta', el('b', null, 'Haz: ' + conComas(r.orden.map(q => PLAN.find(d => d.n === q).t))), el('p', null, r.texto), nodo('div', 'acciones', boton('Reorganizar esta semana', 'btn gold', () => { const parcial = PLAN.filter(d => { const s = dayStats(w, d.n); return s.done > 0 && s.done < s.tot; }).map(d => d.n); S.over[k] = { o: parcial.concat(r.orden), f: r.fuera }; quedanDias = 0; persistPlan(); renderAll(); }), boton('Dejarlo como está', 'link', () => { quedanDias = 0; renderHoy(); }))));
    }
    return card;
  }

  // ----- cambios del programa que justifican los registros -----
  const DIAS_VETO = 28;
  function cambiosMotor(){
    const hoy = hoyISO(), estados = {}, vetados = [], plan = [];
    PLAN.forEach(d => exFor(S.week, d).forEach(x => {
      if (x.i >= d.ex.length || (S.over[claveSes(S.week, d)] || {}).sub?.[x.i]) return; const o = S.over[d.n + '|' + x.i] || {}, v = S.over['dec|cambio-' + x.id];
      plan.push({ d: d.n, i: x.i, id: x.id, series: +(o.n || d.ex[x.i][2]), reps: String(o.reps || d.ex[x.i][3]) }); estados[x.id] = MOTOR.estancamiento(porEj(x.id));
      // Si el motor pide bajar el peso, primero eso: dos cambios a la vez no dejan saber cuál funcionó
      const ahora = porEj(x.id).length ? calculoSugerencia(d, S.week, x).R.accion : '';
      if (conDolor(x.id) || ahora === 'bajar' || ahora === 'parar' || (v && (Date.parse(hoy) - Date.parse(v.f)) / 864e5 < DIAS_VETO)) vetados.push(x.id);
    }));
    const rec = MOTOR.recuperacion({ hoy, historial: histTodo(), checkins: RECUP ? respuestasRec() : {}, diario: diarioDesc() }), p = perfilAct();
    return GEN.proponerCambios({ nivel: nivelAct(), equipo: p.equipo, excluidos: p.excluidos, recuperacion: rec.nivel, plan, estados, vetados });
  }
  window.forjaCambios = () => cambiosMotor().propuestas.map(c => ({ tipo: c.tipo, dia: c.d, indice: c.i, texto: c.texto, motivo: c.motivo }));
  function tarjetaCambios(){
    const { propuestas, siguen } = cambiosMotor(); if (!propuestas.length && !siguen.length) return null;
    const card = nodo('article', 'tarjeta cambios', el('h3', null, 'Cambios en tu programa'));
    if (!propuestas.length) card.append(el('p', null, 'Ninguno por ahora: ' + plural(siguen.length, 'ejercicio sigue', 'ejercicios siguen') + ' mejorando y conviene mantenerlos.'));
    propuestas.forEach(c => { const d = PLAN.find(x => x.n === c.d), listo = tipo => { S.over['dec|cambio-' + c.id] = { f: hoyISO(), a: tipo }; };
      card.append(nodo('div', 'propuesta', el('b', null, c.texto), el('p', null, c.motivo), nodo('div', 'acciones', boton('Aplicar a mi plan', 'btn gold', () => { listo('si'); ajustarEj(d, c.i, c.patch); }), boton('Mantenerlo', 'link', () => { listo('no'); persistPlan(); renderAll(); })))); });
    if (propuestas.length && siguen.length) card.append(el('p', 'tnote', plural(siguen.length, 'ejercicio sigue', 'ejercicios siguen') + ' mejorando: esos no se tocan.'));
    return card;
  }


  // ---------- cuestionario ----------
  pintarGenerador(); renderQuiz();
  $('#genOut').replaceChildren(vacio_('Todavía no hay ninguna rutina', 'Elige tus opciones y pulsa «Generar rutina». La verás aquí completa antes de decidir si la usas.'));

  // ---------- siguiente sesión ----------
  function renderNext(){
    const box = $('#nextUp'); if (!box) return; box.replaceChildren();
    const w = S.week, nd = nextDay(w);
    const ws = weekStats(w), left = el('div'), right = el('div','cta');
    if (nd) {
      const s = dayStats(w, nd.n), exs = exFor(w, nd);
      left.append(el('div','eyebrow','Siguiente sesión · semana '+w), el('h3',null,'D'+nd.n+' · '+nd.t));
      const m = el('div','nx-meta'); [exs.length+' ejercicios', (s.tot-s.done)+' series por hacer', durDe(w, nd), ws.days+'/'+PLAN.length+' días listos'].forEach(x => m.append(el('span','chip',x))); left.append(m);
      const go = el('button','btn gold','Empezar'); go.type='button'; go.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); });
      right.append(go);
    } else {
      left.append(el('div','eyebrow','Semana '+w), el('h3',null,'Semana completa'), el('p','mut', fmt(ws.vol)+' kg movidos en '+ws.days+' días. Descansa, come bien y prepara la siguiente.'));
      if (w < SEM.length) { const go = el('button','btn gold','Ir a la semana '+(w+1)); go.type='button'; go.addEventListener('click', () => { S.week = w+1; S.day = 1; persistState(); renderAll(); }); right.append(go); }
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
    if (ago) { const rate = (last.kg - ago.kg)/((Date.parse(last.d) - Date.parse(ago.d))/86400000)*7, pct = rate/last.kg*100; box.append(el('p','tnote', pct > 0.6 ? 'Subes más de 0,6 % por semana. En pocos días puede ser agua: fíjate en la tendencia de varias semanas.' : pct > 0.2 ? 'Subes despacio, entre 0,2 y 0,6 % por semana.' : pct > -0.2 ? 'Peso estable.' : pct > -1 ? 'Bajas menos de 1 % por semana.' : 'Bajas más de 1 % por semana, que es rápido. Si no lo buscabas, o te notas débil, consúltalo con un profesional sanitario.')); }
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
      tselect('Objetivo','kg',[['masa','Ganar masa (+300 kcal)'],['mant','Mantener'],['bajar','Bajar grasa (hasta −15 %)']])], 'Calcular', () => {
      out.replaceChildren();
      const age = nm($('#ke').value), kg = nm($('#kw').value), cm = nm($('#kh').value);
      if (!(age >= 18 && age <= 80 && kg >= 35 && kg <= 250 && cm >= 130 && cm <= 220)) { out.append(el('p','tnote','Revisa los datos: edad 18–80, peso 35–250 kg y estatura 130–220 cm. Para menores de edad, embarazo, lactancia o una enfermedad, esta fórmula no sirve: consulta a un profesional.')); return; }
      const bmr = 10*kg + 6.25*cm - 5*age + ($('#kx').value === 'h' ? 5 : -161), tdee = bmr * parseFloat($('#ka').value), goal = $('#kg').value;
      const kcal = Math.round((tdee + (goal==='masa' ? 300 : goal==='bajar' ? -Math.min(450, tdee*0.15) : 0))/10)*10;
      if (kcal < 1200) { out.append(el('p','tnote','El resultado queda por debajo de 1200 kcal al día. La app no propone cantidades tan bajas: consulta a un profesional de la nutrición.')); return; }
      const prot = Math.round(kg*(goal==='bajar' ? 2.2 : 2)), fat = Math.round(kg*0.9), carb = Math.max(0, Math.round((kcal - prot*4 - fat*9)/4));
      const k = el('div','kpis4'); k.append(kbox(fmt(kcal),'Kcal al día'), kbox(prot+' g','Proteína'), kbox(carb+' g','Carbohidratos'), kbox(fat+' g','Grasas')); out.append(k);
      const per = Math.round(prot/4/5)*5, water = r1(kg*0.035 + 0.5).toString().replace('.',','), wkc = goal==='masa' ? '+'+fmtKg(kg*0.0025)+' a +'+fmtKg(kg*0.005)+' kg' : goal==='bajar' ? '−'+fmtKg(kg*0.005)+' a −'+fmtKg(kg*0.0075)+' kg' : 'estable (±0,3 kg)';
      const ul = el('ul','tlist');
      [['Proteína por comida', '4 comidas de unos '+per+' g (por ejemplo 150 g de pollo, 5 claras y 1 huevo, o un batido y un yogur griego)'],
       ['Agua', 'unos '+water+' litros al día, más si sudas mucho'],
       ['Cambio de peso esperado', wkc+' por semana. Pésate en ayunas 3–4 veces y usa la media'],
       ['Mantenimiento estimado', fmt(Math.round(tdee/10)*10)+' kcal: tu referencia si el peso no se mueve como esperas']].forEach(([a, b]) => { const li = el('li'); li.append(el('b',null,a+': '), document.createTextNode(b)); ul.append(li); });
      out.append(ul, el('p','tnote','Estimación con la fórmula Mifflin-St Jeor. Si en 2–3 semanas tu peso no cambia como esperas, ajusta 150 kcal. No sirve durante el embarazo o la lactancia, ni con una enfermedad o un trastorno de la alimentación. Esto no sustituye a un nutricionista.'));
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


  try { if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {})); } catch(e){}
  function rirRange(r){ const n = (String(r).match(/\d+/g) || ['2']).map(Number); return [Math.min(...n), Math.max(...n)]; }
  function rirBadge(r){
    const [lo, hi] = rirRange(r), s = el('span','rirb'); s.dataset.r = Math.min(4, lo); s.title = 'Repeticiones en reserva: ' + r;
    const pips = el('span','pips'); pips.setAttribute('aria-hidden','true');
    for (let k = 0; k <= 4; k++) { const p = el('i'); p.dataset.r = k; if (k >= lo && k <= hi) p.className = 'on'; pips.append(p); }
    s.append(el('span',null,'RIR '+r), pips); return s;
  }
  // [nombre, claves, patrones a los que se pueden aplicar]: un remo para hombro posterior no lleva las claves de un remo de espalda
  const CUES = [
    [/biserie: extensión/i, ['Extensión con pausa de 1 s arriba y pasa al femoral sin descansar.','En el curl sentado inclina el torso hacia delante para estirar más el femoral.','Descansa solo al terminar los dos ejercicios.'], '*'],
    [/crunch|elevación de (piernas|rodillas)|abdomen/i, ['Enrolla la columna: acerca las costillas a la pelvis.','Exhala fuerte al contraer y baja en 2–3 s.','Sin impulso: si balanceas, el trabajo lo hacen los flexores de cadera.'], 'flexion-tronco'],
    [/perfecta|péndulo|hack/i, ['Espalda pegada al respaldo durante todo el recorrido.','Baja hasta el fondo dejando que la rodilla pase la punta del pie.','Sube sin bloquear la rodilla para mantener la tensión.'], 'sentadilla'],
    [/curl femoral/i, ['Pega la cadera al banco; si se levanta, el peso es excesivo.','Baja en 3 s hasta estirar del todo la rodilla.','Apunta los pies ligeramente hacia ti para cargar más el femoral.'], 'curl-rodilla'],
    [/extensión de cuádriceps/i, ['Ajusta el respaldo para que la rodilla quede alineada con el eje de la máquina.','Pausa 1 s arriba apretando el cuádriceps.','Inclina el torso hacia atrás para estirar más el recto femoral.'], 'extension-rodilla'],
    [/press militar/i, ['Antebrazos verticales vistos de frente.','Baja hasta la altura de las orejas, sin rebotar.','Aprieta glúteos y abdomen para no arquear la zona lumbar.'], 'empuje-vertical'],
    [/prensa/i, ['Baja hasta que la cadera empiece a despegarse del respaldo, no más.','Rodillas en la línea de los pies durante todo el recorrido.','No bloquees las rodillas arriba: mantén la tensión.'], 'prensa'],
    [/sentadilla búlgara/i, ['Torso un poco inclinado para glúteo, recto para cuádriceps.','La rodilla de delante avanza por encima del pie.','Empieza por la pierna más débil y haz las mismas reps con la otra.'], 'sentadilla zancada'],
    [/sentadilla/i, ['Respira y bloquea el abdomen antes de bajar.','Baja hasta romper el paralelo si tu movilidad lo permite.','Empuja el suelo con todo el pie, sin que se levanten los talones.'], 'sentadilla'],
    [/peso muerto rumano/i, ['Cadera atrás como si cerraras una puerta con el glúteo.','La barra baja pegada a las piernas; para cuando la espalda deje de estar neutra.','Rodillas ligeramente flexionadas y fijas todo el recorrido.'], 'bisagra'],
    [/hip thrust/i, ['Barbilla al pecho y costillas abajo.','Sube hasta que el torso quede paralelo al suelo y aprieta 1 s.','Tibias verticales en la posición de arriba.'], 'empuje-cadera'],
    [/fondos/i, ['Torso inclinado hacia delante para cargar el pecho.','Baja hasta notar el estiramiento en el pecho; para si molesta el hombro.','Hombros lejos de las orejas en todo momento.'], 'empuje-declinado'],
    [/press|convergente/i, ['Retrae y deprime las escápulas antes de sacar el peso.','Codos a 45–60° del torso, no abiertos a 90°.','Baja controlado y pausa 1 s con el pecho estirado.'], 'empuje-inclinado empuje-horizontal empuje-declinado'],
    [/elevaci/i, ['Sube con el codo, no con la mano.','Detente a la altura del hombro; más arriba trabaja el trapecio.','Inclínate un poco hacia delante y no balancees el cuerpo.'], 'elevacion-lateral'],
    [/remo/i, ['Lleva el codo hacia la cadera, no hacia arriba.','Pausa 1 s con la escápula atrás.','Deja que la escápula se adelante al bajar para estirar la espalda.'], 'traccion-horizontal'],
    [/jalón|dominada|pullover/i, ['Inicia bajando los hombros antes de tirar con los brazos.','Lleva los codos hacia los bolsillos.','Estira por completo arriba en cada repetición.'], 'traccion-vertical extension-hombro'],
    [/face pull|pájaros/i, ['Peso ligero y recorrido completo: es un músculo pequeño.','Codos altos y separa las manos al final.','Pausa 1 s atrás apretando la parte posterior del hombro.'], 'elevacion-posterior'],
    [/aperturas|cruces|peck deck/i, ['Codos ligeramente flexionados y fijos.','Busca el estiramiento abajo sin perder la tensión.','Junta las manos como si abrazaras un árbol.'], 'apertura'],
    [/francés|extensión .*tríceps|extensión sobre la cabeza|pushdown/i, ['Codos fijos: solo se mueve el antebrazo.','Extiende del todo y aprieta 1 s.','En las extensiones sobre la cabeza baja hasta estirar bien el tríceps.'], 'extension-codo extension-codo-cabeza'],
    [/curl/i, ['Codos pegados al costado, sin balanceo.','Baja hasta estirar el brazo por completo.','Gira el meñique hacia arriba al final para apretar el bíceps.'], 'curl'],
    [/pantorrilla/i, ['Pausa 2 s abajo con el talón estirado.','Sube hasta la punta de los dedos y aprieta.','Sin rebotes: el tendón hace el trabajo si rebotas.'], 'talon-recta talon-flexionada']
  ];
  function cuesFor(name){
    const f = MOTOR.porId(MOTOR.ejercicio(name).id), n = f && f.patron ? f.nombre + ' ' + name : name;
    for (const [re, c, pat] of CUES) if (re.test(n) && (!f || !f.patron || pat === '*' || pat.split(' ').includes(f.patron))) return c;
    if (f && f.instrucciones) return [f.instrucciones, 'Evita: ' + f.errores.charAt(0).toLowerCase() + f.errores.slice(1)];
    return ['Controla la bajada en 2–3 s.','Recorrido completo en cada repetición.','Si la técnica se rompe, termina la serie.'];
  }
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
    const blob = new Blob([JSON.stringify({ app:'rir', v:1, fecha:new Date().toISOString(), prog:S.prog, over:S.over, body:S.body, custom:CUSTOM, hist:histTodo(), modulos: MODB.todo ? Object.keys(MOD).reduce((o, m) => { o[m] = MODB.todo(m); return o; }, {}) : undefined }, null, 1)], {type:'application/json'});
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
      for (let w = 1; w <= 12; w++) S.prog['w'+w] = S.prog['w'+w] || {};
      const sinMedidas = !SALUD && S.body.length; if (!SALUD) S.body = [];
      persistAll(); renderAll();
      if (MODB.reponer && d.modulos) { Object.keys(MOD).forEach(m => { const x = modImportar(m, d.modulos[m]); if (x) MODB.reponer(m, x); }); modIniciar(); }
      $('#importMsg').textContent = sinMedidas ? 'Datos importados, salvo las mediciones: falta tu autorización en Cuenta.' : 'Datos importados.';
    } catch(err) { $('#importMsg').textContent = 'Ese archivo no es una copia de RIR. Elige el .json que descargaste con "Descargar mis datos".'; }
  });
  initStore().finally(modIniciar);
})();
