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
