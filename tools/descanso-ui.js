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
