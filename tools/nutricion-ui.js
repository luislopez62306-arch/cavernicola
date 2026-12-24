  // ---------- alimentación (tools/nutricion-ui.js): diario, alimentos, recetas, objetivos e historial. Los cálculos están en nutricion.js ----------
  const nu = { f: hoyISO(), modo: 'dia', c: 'com', q: '', receta: null, dias: 14 }, NR = () => MOD.nutri.R;
  const nuO = () => NR().o || { cal: 1, agua: 0 }, conCal = () => nuO().cal !== 0;
  const NUTR = [['p', 1, 'Proteína'], ['h', 2, 'Carbohidratos'], ['g', 3, 'Grasa'], ['', 4, 'Fibra']];
  const nEs = n => n == null ? 'sin dato' : n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
  const estadoTxt = e => e && NUT.ESTADOS[e] ? NUT.ESTADOS[e] : '';
  const propios = () => Object.keys(NR()).filter(k => /^[ar]\|/.test(k)).map(k => alimentoDe(k.slice(2))).filter(Boolean);
  /** Alimento por identificador: biblioteca, propio o receta. */
  function alimentoDe(id){
    const b = NUT.porId(id); if (b) return b; const a = NR()['a|' + id]; if (a) return Object.assign({ id, propio: 1 }, a);
    const r = NR()['r|' + id]; if (!r) return null; const c = NUT.receta(r); return { id, n: r.n, v: c.v, e: 'h', u: [['porción', c.racion]], receta: 1 };
  }
  const resumenLinea = (v, g) => { const p = NUT.sumar([{ v, g }]); return (conCal() && v[0] !== null ? p.t[0] + ' kcal · ' : '') + 'P ' + (v[1] === null ? '–' : nEs(p.t[1])) + ' · C ' + (v[2] === null ? '–' : nEs(p.t[2])) + ' · G ' + (v[3] === null ? '–' : nEs(p.t[3])); };
  const nuIr = (modo, extra) => { Object.assign(nu, { frec: null }, extra || {}, { modo }); pintarNutri(true); };
  const campoN = (txt, valor, o) => { const i = el(o && o.lista ? 'select' : 'input'), x = o || {}; if (x.lista) x.lista.forEach(([v, t]) => { const q = el('option', null, t); q.value = v; if (String(v) === String(valor)) q.selected = true; i.append(q); }); else { i.value = valor == null ? '' : String(valor).replace('.', x.txt ? '.' : ','); if (!x.txt) i.inputMode = 'decimal'; i.maxLength = x.max || 10; if (x.ph) i.placeholder = x.ph; i.autocomplete = 'off'; } if (x.id) i.id = x.id; return { n: nodo('label', 'campo', el('span', null, txt), i), i }; };
  const cabecera = (titulo, atras) => { const h = el('h3', null, titulo); h.tabIndex = -1; return nodo('div', 'nu-cab', boton('Volver', 'btn', () => nuIr(atras || 'dia')), h); };

  function pintarNutri(foco){
    const box = $('#nutriBody'); if (!box) return; const act = document.activeElement, clave = act && act.dataset && box.contains(act) ? act.dataset.nu : '';
    const puerta = modPuerta('nutri', ['Lleva tu diario de alimentación', 'Anota lo que comes con alimentos mexicanos, los tuyos o tus recetas. Los objetivos y las calorías son opcionales: puedes ocultarlos.']);
    if (puerta) { box.replaceChildren(puerta); return; }
    // Mientras se escribe en un formulario no se vuelve a dibujar por un guardado en segundo plano
    if (!foco && nu.pintado === nu.modo && (nu.modo !== 'dia' || nu.frec && clave === 'frec')) { const a = $('#nutriAviso'); if (a) a.textContent = MOD.nutri.aviso; return; }
    const aviso = el('p', 'tnote'); aviso.id = 'nutriAviso'; aviso.setAttribute('role', 'status'); aviso.textContent = MOD.nutri.aviso;
    box.replaceChildren(aviso, ...({ dia: nuDia, anadir: nuAnadir, porcion: nuPorcion, alimento: nuAlimento, receta: nuReceta, mios: nuMios, historial: nuHistorial, ajustes: nuAjustes }[nu.modo])()); nu.pintado = nu.modo;
    if (foco) { const h = box.querySelector('h3'); if (nu.modo !== 'dia' && h) { h.focus({ preventScroll: true }); $('#nutricion').scrollIntoView(); } } else if (clave) { const n = box.querySelector('[data-nu="' + clave + '"]'); if (n) n.focus({ preventScroll: true }); }
  }
  MOD.nutri.oye.push(() => pintarNutri());

  // ----- el día -----
  function tarjetaTotales(s, o){
    const card = el('article', 'tarjeta nu-tot'); if (conCal()) card.append(nodo('p', 'nu-kcal', el('b', 'nu-n', fmt(s.t[0])), el('span', null, 'kcal' + (o.k ? ' de ' + fmt(o.k) : ''))));
    const dl = el('dl', 'nu-mac'); NUTR.forEach(([k, i, t]) => { const obj = k && o[k], d = el('div'); d.append(el('dt', null, t), el('dd', 'nu-n', s.n && s.falta[i] === s.n ? 'sin dato' : nEs(s.t[i]) + ' g' + (obj ? ' de ' + obj : ''))); if (obj) { const b = el('div', 'barra'), j = el('i'); j.style.width = Math.min(100, s.t[i] / obj * 100) + '%'; b.setAttribute('aria-hidden', 'true'); b.append(j); d.append(b); } dl.append(d); });
    card.append(dl); const f = NUTR.filter(([, i]) => s.falta[i]).map(([, i, t]) => t.toLowerCase() + ' (' + plural(s.falta[i], 'alimento', 'alimentos') + ')'); if (conCal() && s.falta[0]) f.unshift('calorías (' + plural(s.falta[0], 'alimento', 'alimentos') + ')');
    if (f.length) card.append(el('p', 'tnote', 'Total incompleto: faltan datos de ' + f.join(', ') + '.')); return card;
  }
  /** Nombre de una comida frecuente. Lo escrito vive en nu.frec para que otro redibujado del día no lo borre. */
  function lineaFrecuente(l){
    const i = campoN('Nombre de la comida', nu.frec.t, { txt: 1, max: 80 }); i.i.dataset.nu = 'frec'; i.i.addEventListener('input', () => { if (nu.frec) nu.frec.t = i.i.value; });
    return nodo('div', 'nu-linea', i.n, boton('Guardar', 'btn', () => { const n = i.i.value.trim(); if (!n) return i.i.focus(); nu.frec = null; nu.msg = 'Guardada en tus comidas frecuentes.'; modPoner('nutri', { ['c|' + modId()]: { n, i: l.map(({ k, c, ...r }) => r) } }); }));
  }
  function nuDia(){
    const hoy = hoyISO(), o = nuO(), lista = NUT.deDia(NR(), nu.f), f = el('input'); f.type = 'date'; f.value = nu.f; f.max = hoy; f.setAttribute('aria-label', 'Día'); f.dataset.nu = 'fecha'; f.addEventListener('change', () => { if (/^\d{4}-\d\d-\d\d$/.test(f.value) && f.value <= hoy) nuFecha(f.value); });
    const ir = (t, l, n) => { const b = boton(t, 'btn ed-ic', () => nuFecha(NUT.masDias(nu.f, n))); b.setAttribute('aria-label', l); b.dataset.nu = 'ir' + n; b.disabled = n > 0 && nu.f >= hoy; return b; };
    const h = el('h3', null, nu.f === hoy ? 'Hoy' : nu.f === NUT.masDias(hoy, -1) ? 'Ayer' : fechaLarga(nu.f)); h.setAttribute('aria-live', 'polite');
    const partes = [nodo('div', 'nu-dia', ir('‹', 'Día anterior', -1), h, ir('›', 'Día siguiente', 1), f), tarjetaTotales(NUT.sumar(lista), o)];
    if (nu.msg) { partes.push(el('p', 'tnote', nu.msg)); nu.msg = ''; }
    const grid = el('div', 'nu-comidas');
    Object.entries(NUT.COMIDAS).forEach(([c, t]) => {
      const l = lista.filter(x => x.c === c), ul = el('ul'), s = NUT.sumar(l), art = nodo('article', 'tarjeta nu-comida', nodo('div', 'nu-ch', el('h4', null, t), l.length && conCal() ? el('span', 'nu-n', fmt(s.t[0]) + ' kcal') : null), ul);
      l.forEach(x => { const b = boton('', 'nu-item', () => nuIr('porcion', { ali: { id: x.a || '', n: x.n, v: x.v, e: x.e || '', u: (alimentoDe(x.a || '') || {}).u || [] }, edita: x.k, destino: 'dia', c, q0: x })); b.append(el('b', null, x.n), el('span', null, (x.u ? nEs(x.q) + ' ' + x.u + ' · ' : '') + nEs(x.g) + ' g'), el('small', null, resumenLinea(x.v, x.g))); ul.append(nodo('li', null, b)); });
      const mas = boton('Añadir', 'btn', () => nuIr('anadir', { c, q: '', destino: 'dia' })); mas.setAttribute('aria-label', 'Añadir a ' + t.toLowerCase()); mas.dataset.nu = 'mas' + c;
      const pie = nodo('div', 'acciones', mas); if (l.length > 1) pie.append(nu.frec && nu.frec.c === c ? lineaFrecuente(l) : boton('Guardar como comida frecuente', 'link', () => { nu.frec = { c, t }; pintarNutri(); const i = $('#nutriBody [data-nu="frec"]'); if (i) i.focus(); }));
      art.append(pie); grid.append(art);
    });
    partes.push(grid);
    if (o.agua) partes.push(nuAgua(o));
    partes.push(nodo('nav', 'atajos', boton('Historial', 'btn', () => nuIr('historial')), boton('Mis alimentos y recetas', 'btn', () => nuIr('mios')), boton('Objetivos y ajustes', 'btn', () => nuIr('ajustes'))));
    return partes;
  }
  async function nuFecha(f){ nu.f = f; nu.frec = null; if (MOD.nutri.desde && f < MOD.nutri.desde) { pintarNutri(); if (!await modAtras('nutri', NUT.masDias(f, -31))) nu.msg = 'No se pudo leer ese día. Revisa tu conexión.'; } pintarNutri(); }
  function nuAgua(o){
    const k = 'h|' + nu.f, ml = (NR()[k] || {}).ml || 0, pon = n => modPoner('nutri', { [k]: n > 0 ? { ml: Math.min(10000, n) } : null });
    const b = (t, n, l) => { const x = boton(t, 'btn', () => pon(ml + n)); x.setAttribute('aria-label', l); x.dataset.nu = 'agua' + n; x.disabled = n < 0 && !ml; return x; };
    return nodo('article', 'tarjeta nu-agua', nodo('div', 'nu-ch', el('h4', null, 'Agua y otras bebidas'), el('span', 'nu-n', fmt(ml) + ' ml' + (o.a ? ' de ' + fmt(o.a) : ''))), nodo('div', 'acciones', b('+ 250 ml', 250, 'Añadir un vaso de 250 mililitros'), b('+ 500 ml', 500, 'Añadir medio litro'), b('− 250 ml', -250, 'Quitar 250 mililitros')));
  }

  // ----- añadir -----
  function recientes(){
    const n = {}, ult = {}; Object.keys(NR()).filter(k => k.startsWith('d|') && k.slice(2, 12) >= NUT.masDias(hoyISO(), -30)).sort().forEach(k => { const a = NR()[k].a; if (a) { n[a] = (n[a] || 0) + 1; ult[a] = NR()[k]; } });
    const fav = Object.keys(NR()).filter(k => k.startsWith('f|')).map(k => k.slice(2)); return { ult, ids: fav.concat(Object.keys(n).filter(a => !fav.includes(a)).sort((a, b) => n[b] - n[a])).filter(a => alimentoDe(a)).slice(0, 20) };
  }
  function filaAli(a, ult){
    const b = boton('', 'nu-item', () => nuIr('porcion', { ali: a, edita: null, q0: ult || null })), fav = !!NR()['f|' + a.id], e = estadoTxt(a.e);
    b.append(el('b', null, a.n), el('span', null, [a.receta ? 'receta tuya' : e, a.propio ? 'alimento tuyo' : ''].filter(Boolean).join(' · ')), el('small', null, 'Por 100 g: ' + resumenLinea(a.v, 100)));
    const s = boton(fav ? '★' : '☆', 'btn ed-ic', () => { modPoner('nutri', { ['f|' + a.id]: fav ? null : { t: 1 } }); s.replaceWith(filaAli(a, ult).querySelector('.ed-ic')); }); s.setAttribute('aria-label', (fav ? 'Quitar de favoritos: ' : 'Marcar como favorito: ') + a.n); s.setAttribute('aria-pressed', String(fav)); return nodo('li', 'nu-fila', b, s);
  }
  function nuAnadir(){
    const enReceta = nu.destino === 'receta', q = el('input'), ul = el('ul', 'nu-lista'), cuenta = el('p', 'tnote'); q.type = 'search'; q.placeholder = 'Nopal, tortilla, pollo…'; q.value = nu.q; q.id = 'nuBusca'; cuenta.setAttribute('role', 'status');
    const lista = () => { nu.q = q.value; ul.replaceChildren(); if (q.value.trim()) { const r = NUT.buscar(q.value, propios()); cuenta.textContent = r.length ? plural(r.length, 'resultado', 'resultados') : 'Sin resultados. Puedes escribirlo tú con los datos de la etiqueta.'; r.slice(0, 30).forEach(a => ul.append(filaAli(a))); } else { const r = recientes(); cuenta.textContent = r.ids.length ? 'Tus favoritos y lo que más anotas' : 'Escribe el nombre de un alimento. Hay ' + NUT.ALIMENTOS.length + ' en la biblioteca.'; r.ids.forEach(id => ul.append(filaAli(alimentoDe(id), r.ult[id]))); } };
    q.addEventListener('input', lista); lista();
    const partes = [cabecera(enReceta ? 'Añadir ingrediente' : 'Añadir a ' + NUT.COMIDAS[nu.c].toLowerCase(), enReceta ? 'receta' : 'dia'), nodo('label', 'campo', el('span', null, 'Buscar alimento'), q), nodo('div', 'acciones', boton('Escribir un alimento', 'btn', () => nuIr('alimento', { editaA: null, sugerido: q.value.trim() })))];
    if (!enReceta) {
      const ayer = NUT.masDias(nu.f, -1), la = NUT.deDia(NR(), ayer).filter(x => x.c === nu.c), mete = l => { const c = {}; l.forEach((x, i) => { const { k, c: _, ...r } = x; c['d|' + nu.f + '|' + modId() + i.toString(36)] = Object.assign({ c: nu.c }, r); }); modPoner('nutri', c); nuIr('dia'); };
      if (la.length) partes[2].append(boton('Copiar lo del día anterior (' + la.length + ')', 'btn', () => mete(la)));
      const fr = Object.keys(NR()).filter(k => k.startsWith('c|')); if (fr.length) partes.push(nodo('div', 'nu-frec', el('h4', null, 'Comidas frecuentes'), nodo('div', 'acciones', ...fr.map(k => boton(NR()[k].n + ' (' + NR()[k].i.length + ')', 'btn', () => mete(NR()[k].i))))));
    }
    partes.push(cuenta, ul); return partes;
  }
  function nuPorcion(){
    const a = nu.ali, e = nu.q0, unidades = (a.u || []).map((u, i) => [i, u[0] + ' (' + nEs(u[1]) + ' g)']).concat([['', 'gramos']]);
    let ini = ['1', 0]; if (!(a.u || []).length) ini = ['100', '']; if (e) { const i = (a.u || []).findIndex(u => u[0] === e.u); ini = i >= 0 ? [e.q, i] : [e.g, '']; }
    const q = campoN('Cantidad', ini[0], { id: 'nuCant' }), u = campoN('Medida', ini[1], { lista: unidades }), v = el('p', 'nu-previa'), err = el('p', 'tnote'); v.setAttribute('aria-live', 'polite'); err.setAttribute('role', 'alert');
    const c = nu.destino === 'dia' && campoN('Comida', nu.c, { lista: Object.entries(NUT.COMIDAS) });
    const calc = () => { const g = NUT.gramos(a, q.i.value, u.i.value); v.textContent = g === null ? '' : nEs(g) + ' g · ' + resumenLinea(a.v, g); return g; }; [q, u].forEach(x => x.i.addEventListener('input', () => { err.textContent = ''; calc(); })); calc();
    const guarda = () => {
      const g = calc(); if (g === null) { err.textContent = 'Escribe una cantidad mayor que 0 y de hasta 5000 g.'; q.i.focus(); return; }
      const d = { n: a.n, g, v: a.v }; if (a.id) d.a = a.id; if (a.e) d.e = a.e; if (u.i.value !== '') { d.u = a.u[+u.i.value][0]; d.q = Math.round(NUT.num(q.i.value) * 100) / 100; }
      if (nu.destino === 'receta') { if (nu.editaI != null) nu.receta.i[nu.editaI] = d; else nu.receta.i.push(d); return nuIr('receta'); }
      modPoner('nutri', { [nu.edita || 'd|' + nu.f + '|' + modId()]: Object.assign({ c: c.i.value }, d) }); nuIr('dia');
    };
    const card = nodo('article', 'tarjeta nu-form', el('p', null, estadoTxt(a.e) ? 'Valores del alimento ' + estadoTxt(a.e) + '. ' + (a.e === 'c' ? 'Pésalo antes de cocinarlo.' : a.e === 'h' ? 'Pésalo ya cocinado.' : '') : 'No se indicó si está crudo o cocido.'), nodo('div', 'nu-campos', q.n, u.n, c && c.n), v, err,
      nodo('div', 'acciones', boton(nu.edita || nu.editaI != null ? 'Guardar' : 'Añadir', 'btn gold', guarda), nu.edita && boton('Quitar', 'btn', () => { modPoner('nutri', { [nu.edita]: null }); nuIr('dia'); }), nu.editaI != null && nu.destino === 'receta' && boton('Quitar', 'btn', () => { nu.receta.i.splice(nu.editaI, 1); nuIr('receta'); })));
    q.i.addEventListener('keydown', x => { if (x.key === 'Enter') guarda(); });
    const b = NUT.porId(a.id); if (b) card.append(el('p', 'tnote', 'Fuente: ' + NUT.FUENTE.nombre + ', n.º ' + a.id.slice(1) + ' («' + b.d + '»).'));
    return [cabecera(a.n, nu.edita ? 'dia' : nu.editaI != null ? 'receta' : 'anadir'), card];
  }

  // ----- alimentos y recetas propios -----
  function nuAlimento(){
    const k = nu.editaA, a = k ? NR()[k] : { n: nu.sugerido || '', v: [null, null, null, null, null], e: '', u: [] }, err = el('p', 'tnote'), av = el('p', 'tnote'); err.setAttribute('role', 'alert'); av.setAttribute('role', 'status');
    const n = campoN('Nombre', a.n, { txt: 1, max: 120 }), e = campoN('Estado', a.e, { lista: [['', 'Sin indicar'], ['c', 'Crudo'], ['h', 'Cocido'], ['l', 'Listo para comer']] }), por = campoN('Los valores son por', '100', { lista: [['100', '100 g'], ['x', 'una porción de…']] }), pg = campoN('Gramos de la porción', '', {});
    pg.n.hidden = true; por.i.addEventListener('change', () => { pg.n.hidden = por.i.value === '100'; });
    const c = ['Calorías (kcal)', 'Proteína (g)', 'Carbohidratos (g)', 'Grasa (g)', 'Fibra (g)'].map((t, i) => campoN(t, a.v[i], {})), un = campoN('Medida propia (opcional)', (a.u[0] || [])[0] || '', { txt: 1, max: 40, ph: 'pieza, rebanada, vaso' }), ug = campoN('Gramos de esa medida', (a.u[0] || [])[1], {});
    const lee = () => { const v = c.map(x => x.i.value.trim()); return por.i.value === '100' ? NUT.vector(v.map(x => x === '' ? null : NUT.num(x) === null ? 'x' : x)) : NUT.desdePorcion(v, pg.i.value); };
    c.concat(pg).forEach(x => x.i.addEventListener('input', () => { const v = lee(); av.textContent = v ? NUT.avisoVector(v) : ''; }));
    const guarda = () => {
      const v = lee(), nom = n.i.value.trim(); if (!nom) { err.textContent = 'Escribe un nombre.'; return n.i.focus(); } if (!v) { err.textContent = 'Revisa los valores: hace falta al menos uno de los cuatro primeros, y en 100 g no puede haber más de 100 g de nutrientes. Deja vacío lo que no sepas.'; return c[0].i.focus(); }
      const g = NUT.num(ug.i.value), u = un.i.value.trim(); if (u && !(g > 0 && g <= 5000)) { err.textContent = 'Indica cuántos gramos pesa esa medida.'; return ug.i.focus(); }
      const id = k ? k.slice(2) : modId(), d = { n: nom, v, e: e.i.value, u: u ? [[u, Math.round(g * 10) / 10]] : [] }; modPoner('nutri', { ['a|' + id]: d }); if (k) nuIr('mios'); else nuIr('porcion', { ali: Object.assign({ id, propio: 1 }, d), edita: null, q0: null });
    };
    return [cabecera(k ? 'Editar alimento' : 'Escribir un alimento', k ? 'mios' : 'anadir'), nodo('article', 'tarjeta nu-form', el('p', null, 'Copia los datos de la etiqueta. Lo que no venga, déjalo vacío: se mostrará como «sin dato», no como cero.'), nodo('div', 'nu-campos', n.n, e.n, por.n, pg.n), nodo('div', 'nu-campos', ...c.map(x => x.n)), nodo('div', 'nu-campos', un.n, ug.n), av, err, nodo('div', 'acciones', boton('Guardar', 'btn gold', guarda)))];
  }
  function nuReceta(){
    const r = nu.receta, n = campoN('Nombre de la receta', r.n, { txt: 1, max: 120 }), t = campoN('Peso ya cocinada (g, opcional)', r.tot, {}), p = campoN('Porciones', r.rac || 1, {}), err = el('p', 'tnote'), res = el('div'), ul = el('ul', 'nu-lista'); err.setAttribute('role', 'alert'); res.setAttribute('aria-live', 'polite');
    const lee = () => { r.n = n.i.value.trim(); const a = NUT.num(t.i.value), b = NUT.num(p.i.value); if (a > 0) r.tot = a; else delete r.tot; r.rac = b >= 1 && b <= 50 ? b : 1; };
    const calc = () => { lee(); res.replaceChildren(); if (!r.i.length) return; const c = NUT.receta(r); res.append(el('p', 'nu-previa', 'Por porción (' + nEs(c.racion) + ' g): ' + resumenLinea(c.v, c.racion)), el('p', 'tnote', r.tot ? 'Repartido sobre el peso cocinado.' : 'Usa el peso de los ingredientes (' + nEs(c.crudo) + ' g). Al cocinar cambia el agua: si pesas el plato terminado, la porción será más exacta.')); }; [n, t, p].forEach(x => x.i.addEventListener('input', calc));
    r.i.forEach((x, i) => { const b = boton('', 'nu-item', () => { lee(); nuIr('porcion', { ali: { id: x.a || '', n: x.n, v: x.v, e: x.e || '', u: (alimentoDe(x.a || '') || {}).u || [] }, edita: null, editaI: i, destino: 'receta', q0: x }); }); b.append(el('b', null, x.n), el('span', null, nEs(x.g) + ' g'), el('small', null, resumenLinea(x.v, x.g))); ul.append(nodo('li', null, b)); }); calc();
    const guarda = () => { lee(); if (!r.n) { err.textContent = 'Escribe un nombre.'; return n.i.focus(); } if (!r.i.length) { err.textContent = 'Añade al menos un ingrediente.'; return; } const { k, ...d } = r; modPoner('nutri', { [k || 'r|' + modId()]: d }); nuIr('mios'); };
    return [cabecera(r.k ? 'Editar receta' : 'Nueva receta', 'mios'), nodo('article', 'tarjeta nu-form', n.n, el('h4', null, 'Ingredientes'), r.i.length ? ul : el('p', 'tnote', 'Todavía no hay ingredientes.'), r.i.length < 40 && nodo('div', 'acciones', boton('Añadir ingrediente', 'btn', () => { lee(); nuIr('anadir', { destino: 'receta', q: '', editaI: null }); })), nodo('div', 'nu-campos', t.n, p.n), res, err, nodo('div', 'acciones', boton('Guardar receta', 'btn gold', guarda)))];
  }
  function nuMios(){
    const R = NR(), de = p => Object.keys(R).filter(k => k.startsWith(p + '|')).sort((a, b) => R[a].n.localeCompare(R[b].n, 'es')), quitar = (k, t) => { const b = boton('Borrar', 'link', () => { if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez'; return; } const c = { [k]: null }; if (R['f|' + k.slice(2)]) c['f|' + k.slice(2)] = null; modPoner('nutri', c); nuIr('mios'); }); b.setAttribute('aria-label', 'Borrar ' + t); return b; };
    const sec = (t, p, vacio, fila) => { const l = de(p), ul = el('ul', 'nu-lista'); l.forEach(k => ul.append(nodo('li', 'nu-fila', fila(k), quitar(k, R[k].n)))); return nodo('article', 'tarjeta nu-form', el('h4', null, t), l.length ? ul : el('p', 'tnote', vacio)); };
    const item = (t, d, fn) => { const b = boton('', 'nu-item', fn); b.append(el('b', null, t), el('span', null, d)); return b; };
    const rec = sec('Recetas', 'r', 'Una receta junta varios ingredientes y calcula cada porción.', k => item(R[k].n, plural(R[k].i.length, 'ingrediente', 'ingredientes') + ' · ' + plural(R[k].rac, 'porción', 'porciones'), () => nuIr('receta', { receta: Object.assign(JSON.parse(JSON.stringify(R[k])), { k }) }))); rec.append(nodo('div', 'acciones', boton('Nueva receta', 'btn', () => nuIr('receta', { receta: { n: '', i: [], rac: 1 } }))));
    return [cabecera('Mis alimentos y recetas'), el('p', 'tnote', 'Borrar algo de aquí no cambia lo que ya anotaste en tu diario.'), rec, sec('Alimentos', 'a', 'Aquí aparecen los alimentos que escribas tú.', k => item(R[k].n, 'Por 100 g: ' + resumenLinea(R[k].v, 100), () => nuIr('alimento', { editaA: k }))),
      sec('Comidas frecuentes', 'c', 'Guárdalas desde tu diario cuando una comida tenga dos alimentos o más.', k => nodo('div', 'nu-item', el('b', null, R[k].n), el('span', null, R[k].i.map(x => x.n).join(', '))))];
  }

  // ----- historial -----
  function nuHistorial(){
    const hoy = hoyISO(), R = NR(), sem = NUT.resumen(R, hoy, 7), mes = NUT.resumen(R, hoy, 28), ini = NUT.masDias(hoy, 1 - nu.dias), dias = [...new Set(Object.keys(R).filter(k => k.startsWith('d|')).map(k => k.slice(2, 12)))].filter(f => f >= ini).sort(), sumas = dias.map(f => ({ f, s: NUT.sumar(NUT.deDia(R, f)) }));
    const que = nu.que || (conCal() ? '0' : '1'), i = +que, NOM = ['Calorías', 'Proteína', 'Carbohidratos', 'Grasa', 'Fibra'], ops = NOM.map((t, k) => [k, t]).filter(x => x[0] || conCal());
    const media = (t, r) => nodo('article', 'tarjeta nu-media', el('h4', null, t), r.dias ? nodo('dl', 'nu-mac', ...ops.map(([k, n]) => nodo('div', null, el('dt', null, n), el('dd', 'nu-n', nEs(r.media[k]) + (k ? ' g' : ' kcal'))))) : el('p', 'tnote', 'Sin registros.'), el('p', 'tnote', r.dias ? 'Media de los ' + plural(r.dias, 'día anotado', 'días anotados') + ' de ' + r.de + '. Los días vacíos no cuentan.' + (r.agua ? ' Bebida: ' + fmt(r.agua) + ' ml al día (' + plural(r.diasAgua, 'día', 'días') + ').' : '') : ''));
    const partes = [cabecera('Historial'), nodo('div', 'nu-medias', media('Últimos 7 días', sem), media('Últimos 28 días', mes))];
    if (!dias.length) { partes.push(vacio_('Aún no hay días anotados', 'Cuando registres comidas verás aquí tus medias y cada día.')); } else {
      const pts = sumas.filter(x => x.s.falta[i] < x.s.n).map(x => ({ f: x.f, v: x.s.t[i] })), sel = campoN('Ver', que, { lista: ops }); sel.i.addEventListener('change', () => nuIr('historial', { que: sel.i.value })); partes.push(nodo('article', 'tarjeta nu-form', sel.n, pts.length > 1 ? grafica(pts, NOM[i] + ' por día', i ? 'g' : 'kcal', ['día', 'días']) : el('p', 'tnote', 'La gráfica aparece con dos días anotados.')));
      const tb = el('tbody'), th = nodo('tr', null, ...['Día'].concat(ops.map(x => x[1])).map(t => { const c = el('th', null, t); c.scope = 'col'; return c; })); sumas.slice().reverse().forEach(x => { const b = boton(fechaLarga(x.f), 'link', () => { nu.f = x.f; nuIr('dia'); }); tb.append(nodo('tr', null, nodo('td', null, b), ...ops.map(([k]) => el('td', 'num', x.s.falta[k] === x.s.n ? '–' : nEs(x.s.t[k]) + (x.s.falta[k] ? '*' : ''))))); });
      partes.push(nodo('div', 'tbl', nodo('table', null, nodo('thead', null, th), tb))); if (sumas.some(x => x.s.falta.some(Boolean))) partes.push(el('p', 'tnote', '* Faltan datos de algún alimento de ese día.'));
    }
    partes.push(nodo('div', 'acciones', boton('Ver días anteriores', 'btn', async b => { b.disabled = true; nu.dias += 30; if (await modAtras('nutri', NUT.masDias(hoy, -nu.dias))) nuIr('historial'); else { nu.dias -= 30; b.disabled = false; b.textContent = 'No se pudieron leer. Reintentar'; } }))); return partes;
  }

  // ----- objetivos, mantenimiento y ajustes -----
  function nuAjustes(){
    const o = nuO(), err = el('p', 'tnote'), av = el('div'); err.setAttribute('role', 'alert'); av.setAttribute('role', 'status'); const chk = (t, v) => { const i = el('input'); i.type = 'checkbox'; i.checked = v; return { n: nodo('label', 'mas-chk', i, el('span', null, t)), i }; }, cal = chk('Mostrar calorías', conCal()), agua = chk('Llevar también el agua y otras bebidas', !!o.agua);
    const c = [['k', 'Calorías (kcal)'], ['p', 'Proteína (g)'], ['h', 'Carbohidratos (g)'], ['g', 'Grasa (g)'], ['a', 'Bebida (ml)']].map(([k, t]) => [k, campoN(t, o[k], { max: 5, ph: 'sin objetivo' })]); const ver = () => { c[0][1].n.hidden = !cal.i.checked; c[4][1].n.hidden = !agua.i.checked; }; [cal, agua].forEach(x => x.i.addEventListener('change', ver)); ver();
    const guarda = () => { const x = { cal: cal.i.checked, agua: agua.i.checked, m: nuO().m }; c.forEach(([k, f]) => { x[k] = f.i.value.trim(); }); const r = NUT.objetivo(x); err.textContent = r.errores.join(' '); if (r.errores.length) return; r.o.agua = agua.i.checked ? 1 : 0; modPoner('nutri', { o: r.o }); av.replaceChildren(el('p', 'tnote', 'Guardado.'), ...r.avisos.map(t => el('p', 'alerta', t))); };
    const obj = nodo('article', 'tarjeta nu-form', el('h4', null, 'Objetivos'), el('p', null, 'Todo es opcional. La app no elige cifras por ti: si tienes unas, ponlas aquí.'), cal.n, agua.n, nodo('div', 'nu-campos', ...c.map(x => x[1].n)), err, av, nodo('div', 'acciones', boton('Guardar ajustes', 'btn gold', guarda)));
    return [cabecera('Objetivos y ajustes'), obj, nuEnergia(), nodo('article', 'tarjeta nu-form', el('h4', null, 'De dónde salen los datos'), el('p', null, NUT.FUENTE.nombre + ' (base pública del Departamento de Agricultura de Estados Unidos). ' + NUT.FUENTE.nota), el('p', 'tnote', NUT.FUENTE.cita),
      NUT.fuentes().includes('codigo') ? null : el('p', 'tnote', 'Leer códigos de barras y reconocer alimentos en fotos no está disponible: haría falta conectar un servicio externo.')), nodo('article', 'tarjeta nu-form', modPrivacidad('nutri'))];
  }
  function nuEnergia(){
    const det = el('details', 'tarjeta nu-ener'), out = el('div'); det.append(el('summary', null, 'Estimar mi mantenimiento (opcional)')); out.setAttribute('aria-live', 'polite'); const kg0 = SALUD && S.body.length ? S.body[S.body.length - 1].kg : '';
    const ok = el('input'); ok.type = 'checkbox'; const s = campoN('Sexo para la fórmula', '', { lista: [['', 'Elige'], ['h', 'Hombre'], ['m', 'Mujer']] }), e = campoN('Edad', '', {}), k = campoN('Peso (kg)', kg0, {}), cm = campoN('Estatura (cm)', '', {}), a = campoN('Actividad', '1.55', { lista: NUT.ACTIVIDAD });
    const muestra = (r, t) => { out.replaceChildren(el('p', 'nu-previa', 'Entre ' + fmt(r.desde) + ' y ' + fmt(r.hasta) + ' kcal al día'), el('p', 'tnote', t), boton('Usar ' + fmt(r.centro) + ' kcal como referencia', 'btn', () => { modPoner('nutri', { o: Object.assign({}, nuO(), { m: r.centro }) }); out.append(el('p', 'tnote', 'Guardada. Solo sirve para avisarte si tu objetivo se aleja mucho; no se convierte en objetivo.')); })); };
    det.append(el('p', null, 'Es la energía con la que tu peso se mantendría más o menos estable. Dos personas iguales sobre el papel pueden necesitar cantidades bastante distintas.'), nodo('label', 'mas-chk', ok, el('span', null, 'Tengo 18 años o más, no estoy en embarazo ni lactancia, y no tengo una enfermedad ni un trastorno de la alimentación. Si no es tu caso, consulta a un profesional: esta fórmula no te sirve.')), nodo('div', 'nu-campos', s.n, e.n, k.n, cm.n, a.n),
      nodo('div', 'acciones', boton('Calcular', 'btn', () => { if (!ok.checked) { out.replaceChildren(el('p', 'alerta', 'Marca la casilla para continuar. Si no se cumple, consulta a un profesional de la nutrición.')); return; } const r = NUT.energia({ adulto: true, sexo: s.i.value, edad: e.i.value, kg: k.i.value, cm: cm.i.value, actividad: a.i.value }); if (!r) { out.replaceChildren(el('p', 'alerta', 'Revisa los datos: edad de 18 a 80, peso de 35 a 250 kg y estatura de 130 a 220 cm.')); return; } muestra(r, 'Fórmula de Mifflin-St Jeor (1990) por tu nivel de actividad, con un margen del 10 %. No es una medición ni un objetivo. Estos datos no se guardan.'); }),
        boton('Estimar con mi diario', 'btn', () => { const r = SALUD ? NUT.energiaObservada(NR(), S.body, hoyISO()) : null; if (!r) { out.replaceChildren(el('p', 'tnote', 'Hacen falta, en los últimos 28 días, 14 días anotados sin alimentos con calorías desconocidas y 4 pesajes repartidos en dos semanas' + (SALUD ? '.' : ', y tu autorización para usar medidas corporales.'))); return; } muestra(r, 'Según ' + r.dias + ' días anotados y ' + r.pesos + ' pesajes. Si olvidaste anotar cosas, saldrá más bajo de lo real.'); })), out); return det;
  }
