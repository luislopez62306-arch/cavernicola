// Coach conversacional (solo app PHP). Todo lo que llega del servidor se pinta como texto, nunca como HTML.
(() => {
  if (!window.FORJA_COACH) return;
  const el = (tag, cls, texto) => { const n = document.createElement(tag); if (cls) n.className = cls; if (texto != null) n.textContent = texto; return n; };
  const boton = (texto, cls, fn) => { const b = el('button', cls, texto); b.type = 'button'; b.addEventListener('click', () => fn(b)); return b; };
  const nuevaClave = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  const E = { consentido: false, texto: '', ia: false, perfil: {}, memoria: [], mensajes: [], modulos: {} };
  let pendiente = null, ocupado = false;

  const sec = el('section'); sec.id = 'coach';
  const wrap = el('div', 'wrap'); sec.append(wrap);
  const cab = el('div', 'sec-head'), tit = el('div'); tit.append(el('h2', null, 'Habla con tu coach'));
  cab.append(tit, el('p', 'mut', 'Responde a partir de tu registro. Las cifras salen de tus series, las cargas las calcula el motor y nada cambia en tu rutina sin que lo confirmes. No sustituye a un profesional de la salud.'));
  const permiso = el('div', 'coach-permiso'), estado = el('p', 'tnote'), log = el('div', 'coach-log'), aviso = el('p', 'tnote');
  estado.id = 'coachEstado'; log.setAttribute('role', 'log'); log.setAttribute('aria-label', 'Conversación con el coach'); log.tabIndex = 0; aviso.setAttribute('role', 'status');

  const form = el('form', 'coach-form'), lab = el('label'), area = el('textarea');
  area.id = 'coachTexto'; area.rows = 2; area.maxLength = 2000; area.placeholder = 'Pregunta por tu semana, tus cargas o tu rutina';
  lab.append(el('span', null, 'Tu mensaje'), area);
  const enviar = el('button', 'btn gold', 'Enviar'); enviar.type = 'submit';
  const semana = boton('Analizar mi semana', 'btn', () => turno({ accion: 'semana' }));
  const limpiar = boton('Borrar conversación', 'link', b => {
    if (b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = 'Pulsa otra vez para borrar'; return; }
    b.dataset.seguro = ''; b.textContent = 'Borrar conversación';
    api({ accion: 'borrar_chat' }).then(r => { if (r.ok) { E.mensajes = []; pintarLog(); } });
  });
  const botones = el('div', 'coach-botones'); botones.append(enviar, semana, limpiar);
  form.append(lab, botones);
  form.addEventListener('submit', e => { e.preventDefault(); const t = area.value.trim(); if (t) turno({ accion: 'mensaje', texto: t }); else { aviso.textContent = 'Escribe tu pregunta antes de enviarla.'; area.focus(); } });
  area.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });

  // Preguntas frecuentes: las contestan las cuentas de la app aunque no haya IA
  const rapidas = el('div', 'coach-rapidas'); rapidas.setAttribute('role', 'group'); rapidas.setAttribute('aria-label', 'Preguntas rápidas');
  function pintarRapidas() {
    const l = [['Mi rendimiento', '¿Cómo ha cambiado mi rendimiento este mes?'], ['Constancia', '¿Estoy cumpliendo el programa?'], ['Qué ajustar', '¿Qué me propones ajustar en mi rutina?']];
    if (E.modulos.desc && E.modulos.desc.ver) l.push(['Mi descanso', '¿Cómo va mi descanso?']);
    if (E.modulos.nutri && E.modulos.nutri.ver) l.push(['Mi alimentación', '¿Cómo va mi alimentación?']);
    rapidas.replaceChildren(...l.map(([t, q]) => boton(t, 'btn', () => turno({ accion: 'mensaje', texto: q }))));
  }

  const mem = el('details', 'coach-mem'), memCuerpo = el('div'); mem.append(el('summary', null, 'Lo que recuerda de ti'), memCuerpo);
  const pestanas = el('nav', 'pestanas'); pestanas.setAttribute('aria-label', 'Secciones del coach');
  [['app.php#coach', 'Conversar', true], ['generador.php', 'Crear rutina', false]].forEach(([h, t, act]) => { const a = el('a', null, t); a.href = h; if (act) a.setAttribute('aria-current', 'page'); pestanas.append(a); });
  wrap.append(pestanas, cab, permiso, estado, log, aviso, rapidas, form, mem);
  const antes = document.getElementById('generador') || document.getElementById('herramientas');
  if (antes) antes.before(sec); else document.getElementById('main').append(sec);

  /** Devuelve {ok, datos, error}. */
  async function api(cuerpo) {
    try {
      const r = await fetch('api/coach.php', cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': window.FORJA_CSRF }, body: JSON.stringify(cuerpo), credentials: 'same-origin' } : { credentials: 'same-origin' });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d) { aviso.textContent = (d && d.error) || 'No se pudo completar. Inténtalo de nuevo.'; return { ok: false, status: r.status }; }
      return { ok: true, datos: d };
    } catch (e) { aviso.textContent = 'Sin conexión: el coach necesita internet. Tu entrenamiento sigue guardándose en este dispositivo.'; return { ok: false, status: 0 }; }
  }

  async function turno(cuerpo) {
    if (ocupado) return false;
    // Reintentar el mismo envío reutiliza la clave: no se duplica ni se cobra dos veces
    const firma = JSON.stringify([cuerpo.accion, cuerpo.texto, cuerpo.dia, cuerpo.indice]);
    if (!pendiente || pendiente.firma !== firma) pendiente = { firma, clave: nuevaClave() };
    const extra = { clave: pendiente.clave };
    try { extra.rutina = window.forjaRutina(); extra.informe = window.forjaInforme(); extra.cambios = window.forjaCambios(); } catch (e) {}
    ocupado = true; [enviar, semana].forEach(b => { b.disabled = true; }); aviso.textContent = 'El coach está respondiendo…';
    const r = await api(Object.assign(extra, cuerpo));
    ocupado = false; [enviar, semana].forEach(b => { b.disabled = false; });
    if (!r.ok) return false;
    pendiente = null; aviso.textContent = r.datos.aviso || '';
    if (cuerpo.accion === 'mensaje') area.value = '';
    await cargar();
    return true;
  }

  function pintarMensaje(m) {
    const n = el('div', 'msg ' + (m.rol === 'coach' ? 'msg-coach' : 'msg-yo'));
    n.append(el('b', 'msg-quien', m.rol === 'coach' ? (m.fuente === 'ia' ? 'Coach IA' : 'Coach (reglas de la app)') : 'Tú'), el('p', null, m.texto));
    if (m.datos) {
      const dl = el('dl');
      const fila = (a, b) => dl.append(el('dt', null, a), el('dd', null, b));
      fila('Sesiones (7 días)', m.datos.semana.sesiones + ' · antes ' + m.datos.anterior.sesiones);
      fila('Series', m.datos.semana.series + ' · antes ' + m.datos.anterior.series);
      Object.entries(m.datos.musculos || {}).slice(0, 8).forEach(([k, v]) => fila(k, v + (v === 1 ? ' serie' : ' series')));
      n.append(dl);
    }
    (m.recordar || []).forEach(t => { if (!E.memoria.some(x => x.texto === t)) n.append(boton('Anotar: ' + t, 'link', b => api({ accion: 'memoria_nueva', texto: t }).then(r => { if (r.ok) { E.memoria = r.datos.memoria; b.remove(); pintarMemoria(); } }))); });
    (m.propuestas || []).forEach(p => n.append(pintarPropuesta(p)));
    return n;
  }

  function pintarPropuesta(p) {
    const n = el('div', 'msg-prop'); n.setAttribute('role', 'group'); n.setAttribute('aria-label', 'Propuesta: ' + p.texto);
    n.append(el('b', null, p.texto)); if (p.motivo) n.append(el('p', 'tnote', p.motivo));
    if (p.estado !== 'pendiente') { n.append(el('p', 'sug-dec', p.estado === 'aceptada' ? 'Aplicado' : 'Descartada')); return n; }
    const decidir = async decision => {
      const cambio = { d: p.d, i: p.i, ej: p.ej };
      if (decision === 'aceptar' && !window.forjaPuede(cambio)) { aviso.textContent = 'Ese ejercicio ya no está en tu rutina de esta semana: no se cambió nada.'; return; }
      const r = await api({ accion: 'propuesta', id: p.id, decision });
      if (!r.ok) { if (r.status === 409) await cargar(); return; }
      if (r.datos.cambio && !window.forjaAplicar(r.datos.cambio)) aviso.textContent = 'La rutina cambió y no se pudo aplicar.';
      p.estado = r.datos.estado; pintarLog();
    };
    const fila = el('div', 'sug-act'); fila.append(boton('Aplicar a mi rutina', 'btn gold', () => decidir('aceptar')), boton('Descartar', 'link', () => decidir('rechazar')));
    n.append(fila); return n;
  }

  function pintarLog() {
    log.replaceChildren(...(E.mensajes.length ? E.mensajes.map(pintarMensaje) : [el('p', 'mut', 'Todavía no hay mensajes.')]));
    log.scrollTop = log.scrollHeight;
  }

  function pintarPermiso() {
    permiso.replaceChildren();
    const m = E.modulos, va = [], no = [];
    [['desc', 'descanso'], ['nutri', 'alimentación']].forEach(([k, t]) => { if (m[k] && m[k].ver) (m[k].ia ? va : no).push(t); });
    if (E.consentido) permiso.append(el('p', 'tnote', 'Coach IA autorizado: tus mensajes y tu registro se envían a Anthropic para responderte.' + (va.length ? ' También los promedios de tu ' + va.join(' y ') + '.' : '') + (no.length ? ' No se envía tu ' + no.join(' ni tu ') + '.' : '')),
      ...(va.length || no.length ? [Object.assign(el('a', 'link', 'Elegir qué se comparte'), { href: 'cuenta.php#' + (m.desc && m.desc.ver ? 'descanso' : 'nutricion') })] : []),
      boton('Retirar autorización', 'link', () => api({ accion: 'consentir', otorgado: false }).then(cargar)));
    else permiso.append(el('p', null, E.texto), boton('Autorizar el coach IA', 'btn', () => api({ accion: 'consentir', otorgado: true }).then(cargar)),
      el('p', 'tnote', 'Sin autorizarlo no se envía nada fuera: el coach responde con las reglas de la app.'));
    estado.textContent = E.consentido && !E.ia ? 'La IA no está disponible para tu cuenta ahora: te respondo con las reglas de la app.' : '';
  }

  function pintarMemoria() {
    memCuerpo.replaceChildren(el('p', 'tnote', 'Preferencias que el coach tiene en cuenta. Puedes editarlas o borrarlas cuando quieras.'));
    const guardar = r => { if (r.ok) { E.memoria = r.datos.memoria; aviso.textContent = 'Guardado.'; pintarMemoria(); } };
    const campo = (texto, valor) => { const l = el('label'), i = el('input'); i.value = valor || ''; i.maxLength = 300; l.append(el('span', null, texto), i); return [l, i]; };
    E.memoria.forEach((m, k) => {
      const fila = el('div', 'coach-nota'), [l, i] = campo('Nota ' + (k + 1), m.texto);
      fila.append(l, boton('Guardar', 'btn', () => api({ accion: 'memoria_editar', id: m.id, texto: i.value }).then(guardar)), boton('Borrar', 'link', () => api({ accion: 'memoria_borrar', id: m.id }).then(guardar)));
      memCuerpo.append(fila);
    });
    const nueva = el('div', 'coach-nota'), [l, i] = campo('Nota nueva', '');
    nueva.append(l, boton('Añadir', 'btn', () => { if (i.value.trim()) api({ accion: 'memoria_nueva', texto: i.value }).then(guardar); }));
    const prefs = el('div', 'coach-nota');
    const lista = (texto, clave, opciones) => { const l = el('label'), s = el('select'); opciones.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; o.selected = E.perfil[clave] === v; s.append(o); });
      s.addEventListener('change', () => { E.perfil[clave] = s.value; api(Object.assign({ accion: 'perfil' }, E.perfil)).then(r => { if (r.ok) aviso.textContent = 'Guardado.'; }); }); l.append(el('span', null, texto), s); return l; };
    prefs.append(lista('Tu objetivo', 'objetivo', [['hipertrofia', 'Ganar músculo'], ['fuerza', 'Ganar fuerza'], ['salud', 'Salud general'], ['definicion', 'Definición']]),
      lista('Respuestas', 'detalle', [['breve', 'Breves'], ['detallado', 'Detalladas']]));
    memCuerpo.append(nueva, prefs);
  }

  async function cargar() {
    const r = await api();
    if (!r.ok) return;
    const d = r.datos;
    Object.assign(E, { consentido: d.consentimiento, texto: d.texto_consentimiento, ia: d.ia.disponible, perfil: d.perfil, memoria: d.memoria, mensajes: d.mensajes, modulos: d.modulos || {} });
    pintarRapidas(); pintarPermiso(); pintarLog(); pintarMemoria();
  }

  window.forjaCoach = {
    explicar(dia, indice, R) {
      if (window.forjaIrA) window.forjaIrA('coach');
      sec.scrollIntoView();
      turno({ accion: 'explicar', dia, indice, sugerencia: { accion: R.accion, kg: R.kg, motivo: R.motivo } });
    },
  };
  cargar();
})();
