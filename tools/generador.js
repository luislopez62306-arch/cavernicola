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
if (typeof module !== 'undefined' && module.exports) module.exports = crearGenerador;
