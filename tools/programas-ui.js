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
