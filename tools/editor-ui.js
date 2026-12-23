  // ---------- editor de programas (tools/editor-ui.js): el plan actual o una rutina que aún no se usa, ejercicio por ejercicio ----------
  // Se trabaja sobre un borrador. Guardar conserva lo registrado: cada serie sigue a su ejercicio aunque cambie de sitio.
  const ED_MAX = { dias: 6, ej: 12, series: 10 };
  let bor = null, edAbierto = 0;   // borrador en curso: {modo:'plan'|'rutina', nombre, dias:[{o, t, base, ex:[{o, n, row}]}], tocado}
  const filaDe = (nombre, base) => { const e = MOTOR.ejercicio(nombre), f = MOTOR.porId(e.id), r = base ? base.slice() : ['', '', 3, '8–12', '1–2', '3-1-1', '90 s', '', '—', 0, ''];
    if (r[0] === nombre) return r; r[0] = f ? f.nombre : nombre; if (f) { r[1] = f.musculo; r[7] = f.instrucciones; } r[8] = base && base[0] && base[0] !== r[0] ? base[0] : '—'; r[9] = 0; r[10] = ''; return r; };

  /** El plan en uso tal y como está hoy, con los ajustes ya metidos en cada fila. */
  function borradorPlan(){
    return { modo: 'plan', nombre: CUSTOM ? CUSTOM.nombre : 'Mi plan', dias: PLAN.map(d => ({ o: d.n, t: d.t, base: d, ex: d.ex.map((x, i) => {
      const v = S.over[d.n + '|' + i] || {}, ajuste = !CUSTOM && !clasico() && AJUSTE_BASE[d.n + '|' + i]; let row = x.slice();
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
