  // ---------- módulos opcionales (tools/modulos.js): alimentación y descanso. Aquí lo común; dónde se guarda lo deciden modulos-local.js y modulos-servidor.js ----------
  // Nada se guarda ni se muestra hasta que la persona lo activa. R = { clave: datos }, las mismas claves que src/registros.php.
  const MOD = { nutri: { n: 'Alimentación' }, desc: { n: 'Descanso' } };
  Object.keys(MOD).forEach(m => Object.assign(MOD[m], { si: false, listo: false, error: '', aviso: '', R: {}, desde: '', oye: [] }));
  const MOD_TEXTO = { nutri: 'Quiero guardar los alimentos, el agua y los objetivos que anote, solo para ver mi diario y sus resúmenes. No es una dieta ni un consejo médico. Puedo desactivarlo y borrar los datos cuando quiera.',
    desc: 'Quiero guardar mis horas de sueño y mis respuestas sobre descanso, fatiga, estrés y músculos cargados, solo para ver tendencias y recibir propuestas de sesiones más ligeras. Son impresiones mías, no mediciones ni un diagnóstico. Puedo desactivarlo y borrar los datos cuando quiera.' };
  const modFecha = (m, k) => m === 'desc' ? k : /^[dh]\|/.test(k) ? k.split('|')[1] : '';
  const modId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  function modPintar(m){ MOD[m].oye.forEach(f => f()); if (typeof renderHoy === 'function') renderHoy(); }
  /** Aplica cambios {clave: datos | null} y los manda a guardar. */
  function modPoner(m, cambios){
    const x = MOD[m], c = {}; if (!x.si) return;
    Object.keys(cambios).forEach(k => { const antes = x.R[k]; if (cambios[k] === null) { if (!antes) return; delete x.R[k]; } else x.R[k] = JSON.parse(JSON.stringify(cambios[k])); c[k] = { v: cambios[k] === null ? null : x.R[k], b: antes || null }; });
    MODB.guardar(m, c); modPintar(m);
  }
  /** Lee también lo anterior a lo que ya está cargado. */
  async function modAtras(m, fecha){ const x = MOD[m]; if (!x.si || !x.desde || fecha >= x.desde) return true; try { await MODB.atras(m, fecha); x.desde = fecha; return true; } catch (e) { return false; } }
  async function modCargar(m){ const x = MOD[m]; x.error = ''; try { await MODB.cargar(m); x.listo = true; } catch (e) { x.listo = false; x.error = 'No se pudieron leer tus datos de ' + x.n.toLowerCase() + '.'; } modPintar(m); }
  function modIniciar(){ Object.keys(MOD).forEach(modCargar); }
  /** Puerta de entrada: devuelve null si el módulo se puede usar; si no, lo que hay que mostrar en su lugar. */
  function modPuerta(m, gancho){
    const x = MOD[m];
    if (x.error && !x.listo) return nodo('div', 'estado vacio', el('b', null, x.error), el('p', null, 'Lo que ya anotaste no se ha perdido.'), boton('Reintentar', 'btn', () => modCargar(m)));
    if (!x.listo) return nodo('div', 'estado', el('p', null, 'Cargando…'));
    if (x.si) return null;
    const chk = el('input'), err = el('p', 'tnote'); chk.type = 'checkbox'; chk.id = 'mod-si-' + m; err.setAttribute('role', 'alert');
    const b = boton('Activar', 'btn gold', async () => { if (!chk.checked) { err.textContent = 'Marca la casilla para continuar.'; chk.focus(); return; } b.disabled = true; try { await MODB.permitir(m, true); await modCargar(m); } catch (e) { b.disabled = false; err.textContent = 'No se pudo activar. Revisa tu conexión e inténtalo de nuevo.'; } });
    return nodo('article', 'tarjeta mod-puerta', el('h3', null, gancho[0]), el('p', null, gancho[1]), nodo('label', 'mas-chk', chk, el('span', null, (window.FORJA_TEXTOS || MOD_TEXTO)[m])), err, b);
  }
  /** Módulo de un archivo importado: solo entra lo que tiene la forma esperada. */
  function modImportar(m, d){
    if (!d || !d.si || typeof d.r !== 'object' || !d.r) return null; const r = {}, por = x => x && typeof x.n === 'string' && x.g > 0 && x.g <= 5000 && !!NUT.vector(x.v), F = /^\d{4}-\d\d-\d\d$/;
    Object.keys(d.r).forEach(k => { const x = d.r[k], p = k.split('|'); if (!x || typeof x !== 'object') return;
      const ok = m === 'desc' ? F.test(k) && Object.keys(x).every(c => ['h', 'cal', 'fat', 'est', 'mus'].includes(c) && Number.isFinite(x[c]))
        : p[0] === 'd' ? F.test(p[1]) && !!NUT.COMIDAS[x.c] && por(x) : p[0] === 'a' ? typeof x.n === 'string' && !!NUT.vector(x.v) && Array.isArray(x.u) : 'rc'.includes(p[0]) ? typeof x.n === 'string' && Array.isArray(x.i) && x.i.length > 0 && x.i.every(por) : p[0] === 'f' ? x.t === 1 : p[0] === 'h' ? F.test(p[1]) && x.ml > 0 : k === 'o' && !NUT.objetivo(x).errores.length;
      if (ok) r[k] = x; });
    return { si: 1, r };
  }
  /** Desactivar y borrar. En la app con cuenta se hace en «Mi cuenta», donde queda registrado. */
  function modPrivacidad(m){
    const x = MOD[m], c = el('div', 'mod-priv'); c.append(el('h4', null, 'Tus datos'));
    if (window.FORJA_CSRF) { c.append(el('p', 'tnote', 'En tu cuenta puedes retirar la autorización, borrar estos datos, descargarlos y decidir si el coach IA los puede usar.'), enlace('Abrir los permisos', 'cuenta.php#' + (m === 'nutri' ? 'nutricion' : 'descanso'), 'btn')); return c; }
    const dos = (t, t2, fn) => { const b = boton(t, 'btn', () => { if (b.dataset.seguro) return fn(); b.dataset.seguro = '1'; b.textContent = t2; }); return b; };
    c.append(el('p', 'tnote', MODB.donde()), nodo('div', 'acciones', boton('Desactivar sin borrar', 'btn', async () => { await MODB.permitir(m, false); await modCargar(m); }),
      dos('Borrar estos datos', 'Toca otra vez para borrarlos', async () => { await MODB.borrar(m); await modCargar(m); }))); return c;
  }
