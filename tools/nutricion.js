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
if (typeof module !== 'undefined') module.exports = crearNutricion;
