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

