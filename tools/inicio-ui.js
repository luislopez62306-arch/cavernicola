  // ---------- inicio modular (tools/inicio-ui.js): resumen de hoy y de la semana, accesos rápidos y qué se ve. Se guarda en el plan y se sincroniza ----------
  const INI_BLOQUES = { hoy: 'Resumen de hoy', semana: 'Tu semana', atajos: 'Accesos rápidos' }, INI_MODULOS = { nutri: 'Alimentación', desc: 'Descanso', evo: 'Evolución' };
  const INI_ATAJOS = { recomendaciones: 'Recomendaciones', programas: 'Programas', calendario: 'Calendario', biblioteca: 'Ejercicios', nutricion: 'Alimentación', descanso: 'Descanso', evolucion: 'Evolución', metas: 'Metas y logros', coach: 'Coach', herramientas: 'Herramientas', editor: 'Editar mi plan' };
  const listaDe = (v, de) => Array.isArray(v) ? v.filter((x, i) => typeof x === 'string' && x in de && v.indexOf(x) === i) : null;
  /** Lo que eligió la persona, siempre con valores conocidos: un dato raro no puede dejar el inicio vacío ni roto. */
  function inicioPref(){
    const c = S.over['inicio'] || {}, o = listaDe(c.o, INI_BLOQUES) || []; Object.keys(INI_BLOQUES).forEach(k => { if (!o.includes(k)) o.push(k); });
    const a = listaDe(c.a, INI_ATAJOS); return { o, x: listaDe(c.x, INI_BLOQUES) || [], a: a && a.length ? a.slice(0, 6) : ['recomendaciones', 'programas', 'calendario', 'biblioteca'], m: listaDe(c.m, INI_MODULOS) || [] };
  }
  const moduloOculto = k => inicioPref().m.includes(k);
  const ponInicio = c => { guardarAjuste('inicio', Object.assign(inicioPref(), c)); renderHoy(); renderMas(); };

  /** Lo de hoy en un vistazo. Solo salen los módulos que la persona usa; un dato vacío nunca se marca como fallo. */
  function resumenHoy(){
    const hoy = hoyISO(), fila = (t, v, ...acc) => nodo('li', null, nodo('div', null, el('b', null, t), el('span', null, v)), ...acc), ul = el('ul', 'ini-hoy');
    if (MOD.desc.si && !moduloOculto('desc')) { const x = MOD.desc.R[hoy]; ul.append(fila('Descanso', x ? [x.h != null && nEs(x.h) + ' h de sueño', x.cal && 'calidad ' + x.cal + ' de 5', x.fat && 'fatiga ' + x.fat + ' de 5'].filter(Boolean).join(' · ') || 'Anotado' : 'Sin anotar', enlace(x ? 'Ver' : 'Anotar', '#descanso', 'btn'))); }
    if (MOD.nutri.si && !moduloOculto('nutri')) {
      const o = nuO(), l = Object.keys(NR()).filter(k => k.startsWith('d|' + hoy + '|')).map(k => NR()[k]), s = NUT.sumar(l);
      ul.append(fila('Alimentación', l.length ? [conCal() && fmt(s.t[0]) + (o.k ? ' de ' + fmt(o.k) : '') + ' kcal', nEs(s.t[1]) + (o.p ? ' de ' + nEs(o.p) : '') + ' g de proteína'].filter(Boolean).join(' · ') : 'Sin anotar', enlace(l.length ? 'Ver' : 'Anotar', '#nutricion', 'btn')));
      if (o.agua) { const k = 'h|' + hoy, ml = (NR()[k] || {}).ml || 0, b = boton('+ 250 ml', 'btn', () => modPoner('nutri', { [k]: { ml: Math.min(10000, ml + 250) } })); b.setAttribute('aria-label', 'Añadir un vaso de 250 mililitros'); b.dataset.ini = 'agua'; ul.append(fila('Agua y otras bebidas', fmt(ml) + (o.a ? ' de ' + fmt(o.a) : '') + ' ml', b)); }
    }
    return ul.children.length ? nodo('article', 'tarjeta', el('h3', null, 'Resumen de hoy'), ul) : null;
  }
  /** La semana de siempre, con las medias de los módulos que se usan. */
  function semanaCompleta(){
    const c = tarjetaSemana(), hoy = hoyISO(), pie = c.lastElementChild, pon = t => c.insertBefore(el('p', 'tnote', t), pie);
    if (MOD.desc.si && !moduloOculto('desc')) { const d = MOTOR.mediaDescanso(MOD.desc.R, hoy, 7); if (d.h !== null) pon('Sueño: ' + nEs(d.h) + ' h de media (' + plural(d.n_h, 'noche anotada', 'noches anotadas') + ')'); }
    if (MOD.nutri.si && !moduloOculto('nutri')) { const r = NUT.resumen(NR(), hoy, 7); if (r.dias) pon('Proteína: ' + nEs(r.media[1]) + ' g de media (' + plural(r.dias, 'día anotado', 'días anotados') + ')'); }
    return c;
  }
  function atajosInicio(){ const n = recomendaciones().filter(r => r.R.accion !== 'mantener').length; return nodo('nav', 'atajos', ...inicioPref().a.map(k => enlace(k === 'recomendaciones' && n ? plural(n, 'recomendación', 'recomendaciones') : INI_ATAJOS[k], '#' + k))); }
  function personalizar(){
    const p = inicioPref(), d = el('details', 'tarjeta ini-conf'); d.open = iniAbierto; d.addEventListener('toggle', () => { iniAbierto = d.open; });
    const chk = (t, si, fn, k) => { const i = el('input'); i.type = 'checkbox'; i.checked = si; i.dataset.ini = k; i.addEventListener('change', () => fn(i.checked)); return nodo('label', 'mas-chk', i, el('span', null, t)); };
    const mover = (k, n) => { const o = p.o.slice(), i = o.indexOf(k); o.splice(i, 1); o.splice(i + n, 0, k); ponInicio({ o }); }, ul = el('ul', 'ini-orden');
    p.o.forEach((k, i) => { const b = (t, l, n, no) => { const x = boton(t, 'btn ed-ic', () => mover(k, n)); x.setAttribute('aria-label', l + ' ' + INI_BLOQUES[k]); x.dataset.ini = k + n; x.disabled = no; return x; }; ul.append(nodo('li', null, chk(INI_BLOQUES[k], !p.x.includes(k), v => ponInicio({ x: v ? p.x.filter(y => y !== k) : p.x.concat(k) }), 'v' + k), b('↑', 'Subir', -1, i === 0), b('↓', 'Bajar', 1, i === p.o.length - 1))); });
    const at = nodo('div', 'ini-at', ...Object.keys(INI_ATAJOS).map(k => { const n = chk(INI_ATAJOS[k], p.a.includes(k), v => ponInicio({ a: v ? p.a.concat(k) : p.a.filter(y => y !== k) }), 'a' + k); const i = n.firstElementChild; i.disabled = i.checked ? p.a.length === 1 : p.a.length >= 6; return n; }));
    const mo = nodo('div', 'ini-at', ...Object.keys(INI_MODULOS).map(k => chk(INI_MODULOS[k], !p.m.includes(k), v => ponInicio({ m: v ? p.m.filter(y => y !== k) : p.m.concat(k) }), 'm' + k)));
    d.append(el('summary', null, 'Personalizar inicio'), el('h4', null, 'Qué se ve y en qué orden'), ul, el('h4', null, 'Accesos rápidos (de 1 a 6)'), at, el('h4', null, 'Módulos'), mo, el('p', 'tnote', 'Ocultar un módulo lo quita de aquí y de «Más». No borra datos ni cambia tus permisos.'), nodo('div', 'acciones', boton('Volver al inicio original', 'btn', () => { guardarAjuste('inicio', null); renderHoy(); renderMas(); }))); return d;
  }
  let iniAbierto = false;
  /** Sustituye a la lista fija de tarjetas: primero lo que pide atención, luego los bloques elegidos. */
  function bloquesInicio(){ const p = inicioPref(), f = { hoy: resumenHoy, semana: semanaCompleta, atajos: atajosInicio }; return p.o.filter(k => !p.x.includes(k)).map(k => f[k]()).filter(Boolean).concat(personalizar()); }
  Object.keys(MOD).forEach(m => MOD[m].oye.push(() => { if (vista === 'hoy' || unaPagina()) renderHoy(); }));
