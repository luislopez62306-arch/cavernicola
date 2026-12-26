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
