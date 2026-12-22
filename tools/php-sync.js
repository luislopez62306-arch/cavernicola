  // ---------- guardado en el servidor (solo app PHP; build.py lo inserta en app.js) ----------
  // Se envían SOLO los cambios. Lo pendiente se guarda en el dispositivo y se reintenta hasta que llega.
  const UID = window.FORJA_UID || 'x', PKEY = 'rir-pend-' + UID;
  const copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const vacio = () => ({ gen: null, reset: null, w: {}, over: {}, body: {}, hist: {}, nom: {}, bloque: null });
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
    b.style.display = !!ok || txt === 'Guardando…' || !hayPendiente() ? 'none' : '';   // .btn anula [hidden]
  }
  function hayPendiente(){ return hayOtros() || Object.keys(pend.hist).length > 0; }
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
  function persist(w){
    const actual = wk(w), base = synced.prog['w'+w] || {};
    if (pend.bloque === null) pend.bloque = blockNum();
    for (const k in actual) if (!igual(actual[k], base[k])) pend.nom[w+'|'+k] = nombreDe(w, k);
    if (pend.reset) pend.reset.semanas['w'+w] = copy(actual);
    else for (const k in actual) { if (!igual(actual[k], base[k])) (pend.w[w] = pend.w[w] || {})[k] = copy(actual[k]); else if (pend.w[w]) delete pend.w[w][k]; }
    marcar();
  }
  function persistPlan(){
    if (pend.reset) pend.reset.plan = copy(planActual());
    else {
      for (const k in S.over) if (!igual(S.over[k], synced.over[k])) pend.over[k] = copy(S.over[k]); else delete pend.over[k];
      for (const k in synced.over) if (!(k in S.over)) pend.over[k] = null;
      const hoy = {}; S.body.forEach(m => { hoy[m.d] = m; });
      for (const d in hoy) if (!igual(hoy[d], synced.body[d])) pend.body[d] = copy(hoy[d]); else delete pend.body[d];
      for (const d in synced.body) if (!(d in hoy)) pend.body[d] = null;
      if (!igual(CUSTOM, synced.custom)) pend.custom = copy(CUSTOM); else delete pend.custom;
    }
    marcar();
  }
  // Historial por ejercicio: cambios sueltos (null = quitar). Sobrevive a reinicios de cualquier dispositivo.
  function persistHist(cambios){ for (const k in cambios) pend.hist[k] = copy(cambios[k]); marcar(); }
  function aplicarHist(){ for (const k in pend.hist) { if (pend.hist[k] === null) delete S.hist[k]; else S.hist[k] = copy(pend.hist[k]); } HC = null; }
  // Reemplazo completo (nuevo bloque, otra rutina, importar): el servidor guarda antes una copia de lo anterior.
  function persistAllClear(){
    if (!loaded) { setSave('Sin conexión: este cambio no se ha guardado. Recarga cuando tengas internet y repítelo.', false); return; }
    const rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    pend = Object.assign(vacio(), { hist: pend.hist }); pend.gen = gen; pend.reset = { rid, salud: SALUD, recup: RECUP, semanas: copy(S.prog), plan: copy(planActual()) };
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
    pend = Object.assign(vacio(), { hist: pend.hist }); savePend(); setSave(motivo, false); avisoVivo = true; pintarRec();
    if (hayPendiente()) programar(600);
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
    if (!box) { box = el('section','wrap'); box.id = 'recuperar'; box.setAttribute('aria-label','Cambios sin sincronizar'); const antes = $('.rirg'); if (!antes) return; antes.before(box); }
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
  async function enviar(body){
    const r = await post(body);
    if (r.ok) return r.json();
    const err = new Error(r.status); err.status = r.status; throw err;
  }
  async function flush(){
    if (busy) { again = true; return; }
    if (!loaded) { load(); return; }
    if (!hayPendiente()) { if (!avisoVivo) setSave('Guardado en tu cuenta', true); return; }
    busy = true; clearTimeout(timer);
    try {
      while (Object.keys(pend.hist).length) {
        const claves = Object.keys(pend.hist).slice(0, 200), sent = {}; claves.forEach(k => { sent[k] = copy(pend.hist[k]); });
        try { await enviar({ hist: sent }); }
        catch(e) { if (e.status !== 413 && e.status !== 422) throw e; }   // formato rechazado: no se reintenta sin fin
        claves.forEach(k => { if (igual(pend.hist[k], sent[k])) delete pend.hist[k]; });
        savePend();
      }
      if (pend.reset) {
        const sent = copy(pend.reset);
        const res = await enviar({ reset:true, rid: sent.rid, salud: !!sent.salud, recup: !!sent.recup, gen, semanas: sent.semanas, plan: sent.plan });
        gen = res.gen; pend.gen = gen;
        const ahora = pend.reset; pend.reset = null;
        // "ya": el servidor aplicó un envío anterior (se perdió la respuesta), quizá sin lo último:
        // se reenvía todo como cambios, que solo añaden o actualizan
        synced = res.ya ? { prog: {}, over: {}, body: {}, custom: sent.plan.custom }
          : copy({ prog: sent.semanas, over: sent.plan.over || {}, body: porFecha(sent.plan.body), custom: sent.plan.custom });
        if (res.ya || !igual(ahora, sent)) restoAPatches(ahora);
        savePend();
      }
      for (const w of Object.keys(pend.w)) {
        const sent = copy(pend.w[w]); if (!Object.keys(sent).length) { delete pend.w[w]; continue; }
        await enviar({ semana: +w, gen, sets: sent });
        synced.prog['w'+w] = Object.assign(synced.prog['w'+w] || {}, sent);
        for (const k in sent) if (igual((pend.w[w] || {})[k], sent[k])) delete pend.w[w][k];
        if (pend.w[w] && !Object.keys(pend.w[w]).length) delete pend.w[w];
        savePend();
      }
      if (Object.keys(pend.over).length || Object.keys(pend.body).length || 'custom' in pend) {
        const sent = copy({ over: pend.over, body: pend.body }); if ('custom' in pend) sent.custom = copy(pend.custom);
        const plan = { over_set: {}, over_del: [], body_set: [], body_del: [] };
        for (const k in sent.over) if (sent.over[k] === null) plan.over_del.push(k); else plan.over_set[k] = sent.over[k];
        for (const d in sent.body) if (sent.body[d] === null) plan.body_del.push(d); else plan.body_set.push(sent.body[d]);
        if ('custom' in sent) plan.custom = sent.custom;
        const res0 = await enviar({ semana: 0, gen, plan });
        if (res0.sin_consentimiento) { SALUD = false; S.body = []; synced.body = {}; pend.body = {}; renderAll(); }
        if (res0.sin_permiso_recup) { RECUP = false; [S.over, synced.over, pend.over].forEach(quitarRecup); renderAll(); }
        for (const k in sent.over) { if (sent.over[k] === null) delete synced.over[k]; else synced.over[k] = sent.over[k]; if (igual(pend.over[k], sent.over[k])) delete pend.over[k]; }
        for (const d in sent.body) { if (sent.body[d] === null) delete synced.body[d]; else synced.body[d] = sent.body[d]; if (igual(pend.body[d], sent.body[d])) delete pend.body[d]; }
        if ('custom' in sent) { synced.custom = sent.custom; if (igual(pend.custom, sent.custom)) delete pend.custom; }
        savePend();
      }
      fallos = 0;
      if (!hayPendiente()) { if (!avisoVivo) setSave('Guardado en tu cuenta', true); } else again = true;
    } catch(e) {
      if (e.status === 409) { descartar('Tu registro se reinició en otro dispositivo. Cargando la versión actual…'); loaded = false; busy = false; await load(); return; }
      else if (e.status === 401) setSave('Tu sesión venció. Vuelve a entrar: lo anotado queda en este dispositivo y se enviará.', false);
      else if (e.status === 400) setSave('Recarga la página para seguir guardando. Lo anotado queda en este dispositivo.', false);
      else if (e.status === 413 || e.status === 422) descartar('El servidor rechazó un cambio por formato no válido.');
      else { fallos++; setSave('Sin conexión: guardado en este dispositivo, se enviará solo.', false); programar(Math.min(60000, 2000 * 2 ** Math.min(fallos, 5))); }
    } finally { busy = false; if (again) { again = false; programar(300); } }
  }
  // Un reinicio ya aplicado en el servidor: lo que cambió después se envía como cambios normales
  function restoAPatches(r){
    for (const sem in r.semanas) { const n = +sem.slice(1), base = synced.prog[sem] || {}; for (const k in r.semanas[sem]) if (!igual(r.semanas[sem][k], base[k])) (pend.w[n] = pend.w[n] || {})[k] = copy(r.semanas[sem][k]); }
    const p = r.plan || {}, over = p.over || {}, body = porFecha(p.body);
    for (const k in over) if (!igual(over[k], synced.over[k])) pend.over[k] = copy(over[k]);
    for (const k in synced.over) if (!(k in over)) pend.over[k] = null;
    for (const d in body) if (!igual(body[d], synced.body[d])) pend.body[d] = copy(body[d]);
    for (const d in synced.body) if (!(d in body)) pend.body[d] = null;
    if (!igual(p.custom, synced.custom)) pend.custom = copy(p.custom);
  }
  function porFecha(body){ const o = {}; (body || []).forEach(m => { o[m.d] = m; }); return o; }
  // Aplica encima de lo que llegó del servidor lo que aún no se ha enviado
  function aplicarPendiente(){
    if (pend.reset) { S.prog = copy(pend.reset.semanas) || {}; const p = pend.reset.plan || {}; S.over = copy(p.over) || {}; S.body = copy(p.body) || []; setPlan(copy(p.custom)); return; }
    for (const w in pend.w) Object.assign(wk(+w), copy(pend.w[w]));
    for (const k in pend.over) { if (pend.over[k] === null) delete S.over[k]; else S.over[k] = copy(pend.over[k]); }
    const b = porFecha(S.body); for (const d in pend.body) { if (pend.body[d] === null) delete b[d]; else b[d] = copy(pend.body[d]); }
    S.body = Object.keys(b).sort().map(d => b[d]);
    if ('custom' in pend) setPlan(copy(pend.custom));
  }
  // En otro dispositivo se borraron los datos de salud: tampoco pueden quedar aquí pendientes de enviar o recuperar.
  const SKEY = 'rir-salud-borrada-' + UID;
  const esDeSalud = k => /^(rec|dolor)\|/.test(k);
  function quitarRecup(o){ for (const k in (o || {})) if (esDeSalud(k)) delete o[k]; }
  function purgarRecup(marca){
    const K = 'rir-recup-borrada-' + UID;
    try { const antes = localStorage.getItem(K); localStorage.setItem(K, String(marca || 0)); if (!marca || antes === String(marca)) return; } catch(e){ return; }
    quitarRecup(pend.over); if (pend.reset && pend.reset.plan) quitarRecup(pend.reset.plan.over);
    savePend();
  }
  function limpiarPlanPendiente(c){ if (c && c.salud) { delete c.salud; (c.dias || []).forEach(d => { d.k = []; (d.ex || []).forEach(x => { x[7] = ''; }); }); } }
  function purgarSalud(marca){
    try {
      const antes = localStorage.getItem(SKEY); localStorage.setItem(SKEY, String(marca || 0));
      if (!marca || antes === String(marca)) return;
    } catch(e){ return; }
    pend.body = {}; for (const k in pend.over) if (esDeSalud(k)) delete pend.over[k];
    limpiarPlanPendiente(pend.custom);
    if (pend.reset && pend.reset.plan) { const p = pend.reset.plan; p.body = []; limpiarPlanPendiente(p.custom); for (const k in (p.over || {})) if (esDeSalud(k)) delete p.over[k]; }
    savePend();
    guardarRec(leerRec().map(e => Object.assign(e, { medidas: [] })).filter(e => e.series.length || e.notas.length));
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
      RECUP = d.recup !== false;
      gen = d.gen || 0; SALUD = d.salud !== false; if (!SALUD) window.FORJA_MEDIDAS = d.body_guardadas || 0;
      S.prog = prog; S.over = copy(p0.over) || {}; if (Array.isArray(S.over)) S.over = {}; S.body = Array.isArray(p0.body) ? p0.body : []; setPlan(p0.custom);
      S.hist = d.hist && !Array.isArray(d.hist) ? d.hist : {}; aplicarHist();
      synced = { prog: copy(prog), over: copy(S.over), body: porFecha(copy(S.body)), custom: copy(CUSTOM) };
      if (pend.reset && p0.rid === pend.reset.rid) { const r = pend.reset; pend.reset = null; pend.gen = gen; restoAPatches(r); savePend(); }
      if (S.day > PLAN.length) S.day = 1;
      loaded = true; fallos = 0;
      if (hayOtros() && pend.gen !== null && pend.gen !== gen) descartar('Tu registro se reinició en otro dispositivo; se cargó la versión actual.');
      else { if (hayPendiente()) { pend.gen = gen; aplicarPendiente(); } setSave('Guardado en tu cuenta', true); }
      renderAll(); pintarRec();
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
      try { localStorage.removeItem(PKEY); localStorage.removeItem('rir-descartado-' + UID); } catch(x){}
      location.replace('entrar.php');
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && hayPendiente()) flush(); });
    // Si se cierra la pestaña antes de enviar: último intento (lo pendiente sigue guardado igualmente)
    window.addEventListener('pagehide', () => {
      if (!loaded) return;
      if (Object.keys(pend.hist).length) post({ hist: pend.hist }, { keepalive: true }).catch(() => {});
      if (pend.reset) return;
      for (const w in pend.w) post({ semana: +w, gen, sets: pend.w[w] }, { keepalive: true }).catch(() => {});
    });
    await load();
  }
