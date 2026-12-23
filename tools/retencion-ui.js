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
