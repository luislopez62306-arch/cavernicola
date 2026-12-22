(function(){
  const DATA = JSON.parse(document.getElementById('plan-data').textContent);
  const BASE_PLAN = DATA.dias, SEM = DATA.sem; let PLAN = BASE_PLAN; let CUSTOM = null;
  const $ = s => document.querySelector(s);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // ---------- state ----------
  // app con cuentas: sin autorización no se piden ni muestran medidas (en las demás versiones se quedan en el dispositivo)
  let SALUD = window.FORJA_SALUD !== false;
  const S = { week: 1, day: 1, prog: {}, over: {}, body: [] }; // prog["w1"]["d1|i|j"] = {kg, r, ok}

  const isDeload = w => /descarga/i.test(SEM[w-1][1]);
  const setsFor = (w, s) => isDeload(w) ? Math.max(1, Math.ceil(s/2)) : s;
  // Cómo cambia cada ejercicio con la semana: reps, variante, serie extra y ejercicio añadido
  const VAR_WHY = {
    'Sentadilla hack o péndulo':['Sentadilla perfecta inversa: de cara a la máquina, la rodilla avanza más.','Carga el vasto medial y cambia la curva de resistencia, como la usaba el Charro Lomelí.'],
    'Biserie: extensión de cuádriceps + curl femoral sentado':['El femoral pasa a la máquina acostada.','Con la cadera extendida el femoral trabaja en otra longitud; un estímulo distinto para la semana de sobrecarga.'],
    'Crunch en polea alta':['Crunch en máquina: trayectoria guiada.','Te deja cargar más y concentrarte en enrollar la columna.'],
    'Elevaciones laterales en máquina':['Laterales en polea: tensión constante desde abajo.','La polea carga el deltoides también en la parte baja del recorrido, donde la mancuerna no pesa.'],
    'Elevación de piernas colgado':['Elevación de rodillas en banco o paralelas.','Menos agarre y menos balanceo: el abdomen trabaja sin que el antebrazo limite.'],
    'Máquina de press convergente':['Hammer Strength: brazos independientes y trayectoria más abierta.','Cada pecho trabaja por separado y se estira más abajo; el lado fuerte ya no compensa al débil.'],
    'Elevaciones laterales en polea':['Laterales con mancuerna: la carga es mayor en la parte alta del recorrido.','La polea cargaba abajo; la mancuerna carga arriba. El deltoides recibe estímulo en otro punto de la curva.'],
    'Press francés con barra Z':['Press francés en polea con tensión constante en todo el recorrido.','Tras 3 semanas con barra, la polea alivia los codos y no pierde tensión arriba.'],
    'Extensión de tríceps sobre la cabeza en polea':['Una mancuerna a dos manos sobre la cabeza: la carga cae más en el estiramiento.','Cambia la curva de resistencia; el estiramiento es lo que más hipertrofia la cabeza larga.'],
    'Prensa de piernas a 45°':['Hack en máquina: espalda apoyada y torso más vertical.','Más cuádriceps y menos cadera, con otro ángulo de rodilla que la prensa.'],
    'Sentadilla búlgara':['Zancadas caminando: mismo patrón unilateral, más dinámico.','Menos exigencia de equilibrio, más fatiga metabólica y estímulo nuevo para glúteo y cuádriceps.'],
    'Curl femoral sentado':['Curl femoral acostado: cadera extendida en lugar de flexionada.','Cambia el punto de máxima tensión del femoral y trabaja otras fibras.'],
    'Pantorrilla de pie':['Pantorrilla en prensa: misma elevación con la espalda libre de carga.','Puedes subir peso con seguridad y llegar más cerca del fallo.'],
    'Remo en máquina con apoyo en el pecho':['Remo sentado en polea: rango más largo y tensión continua.','La polea no pierde tensión al estirar el dorsal.'],
    'Pullover en polea':['Pullover con mancuerna: la carga máxima cae en el estiramiento.','Justo donde la polea suelta tensión; el dorsal se estira bajo carga.'],
    'Face pull':['Pájaros con mancuernas: aíslan el deltoides posterior.','El trapecio medio deja de robar trabajo y el hombro posterior recibe más tensión.'],
    'Curl inclinado con mancuernas':['Curl bayesiano en polea: el brazo queda por detrás del cuerpo con tensión constante.','Estira más la cabeza larga del bíceps que las mancuernas.'],
    'Curl martillo':['Martillo en polea con cuerda: misma posición neutra con resistencia constante.','Menos inercia y tensión continua en braquial y antebrazo.'],
    'Cruces en polea de abajo hacia arriba':['Aperturas inclinadas con mancuerna: la carga cae en el estiramiento.','La polea carga la contracción; la mancuerna carga el pecho estirado.'],
    'Press militar en máquina':['Press militar con mancuernas: más rango y control de cada hombro.','Obliga a estabilizar y recluta más fibras que la máquina.'],
    'Elevaciones laterales con mancuernas':['Laterales en máquina: tensión constante desde el primer centímetro.','Puedes llevar la serie al fallo sin trampas de balanceo.'],
    'Pushdown de tríceps con cuerda':['Pushdown con barra V: agarre fijo que permite más carga.','Cambia el ángulo de muñeca y el reclutamiento de la cabeza lateral.'],
    'Hip thrust':['Hip thrust en máquina: mismo patrón con carga más cómoda.','Menos fatiga en cadera y menos logística; llegas más cerca del fallo en el glúteo.'],
    'Prensa a una pierna':['Zancada inversa: de empuje guiado a patrón libre.','Más estiramiento de glúteo y control de cadera.'],
    'Sentadilla en Smith con talones elevados':['Sentadilla ciclista con mancuernas: torso vertical y rodilla adelante.','Otra carga y otro ángulo para el vasto medial del cuádriceps.'],
    'Pantorrilla sentado':['Pantorrilla en prensa: rodilla casi extendida.','Pasas de trabajar sóleo a un trabajo más global del gemelo.'],
    'Remo con mancuerna a una mano':['Remo unilateral en máquina: el torso va apoyado.','Subes la carga y todo el trabajo se enfoca en dorsal, no en estabilizar.'],
    'Pájaros en máquina (reverse peck deck)':['Pájaros en polea cruzada: recorrido más libre.','Tensión constante para el hombro posterior y otro ángulo de trabajo.'],
    'Curl con barra':['Curl con barra Z: antebrazos en posición más natural.','Menos estrés en muñeca y codo, más foco en el bíceps.'],
    'Superserie: curl en polea + extensión de tríceps en polea':['Curl y extensión con mancuernas en superserie.','Carga libre con más rango y trabajo independiente de cada brazo.']
  };
  const REPS_OFF = [2,1,0,0,-1,0];
  const BLOQUES = [
    { name:'Hipertrofia base', off:0, swap:false, txt:'Rangos de repeticiones base con los ejercicios principales.' },
    { name:'Tensión', off:-2, swap:true, txt:'Dos repeticiones menos y más carga. Los accesorios cambian por su alternativa durante todo el bloque.' },
    { name:'Metabólico', off:3, swap:false, txt:'Tres repeticiones más con descansos controlados: más estrés metabólico y bombeo.' }
  ];
  const blockNum = () => Math.max(1, parseInt(S.over['bloque'], 10) || 1);
  const blockDef = () => BLOQUES[(blockNum() - 1) % BLOQUES.length];
  const readyOf = (w, dn) => S.over['ready|'+w+'|'+dn] || '';
  const shiftReps = (r, off) => off ? r.replace(/\d+/g, m => String(Math.max(3, parseInt(m,10)+off))) : r;
  function rirFor(w, base, heavy){
    if (isDeload(w)) return '3–4';
    const [lo, hi] = rirRange(base), add = [2, 1, 0, 0, heavy ? 0 : -1][w-1] || 0;
    const a = Math.max(heavy ? 1 : 0, lo + add), b = Math.max(a, hi + add);
    return a === b ? String(a) : a + '–' + b;
  }
  function exFor(w, d){
    const B = blockDef(), off = (REPS_OFF[w-1] || 0) + B.off, deload = isDeload(w), out = [], seenG = {}, tired = readyOf(w, d.n) === 'mal' && !deload;
    d.ex.forEach((x, i) => {
      let [name, mus, series, reps, rir, tempo, rest, tec, alt] = x, tag = x[9] ? 'Mejora' : '', note = '';
      const ov = S.over[d.n+'|'+i]; if (ov) { if (ov.n) series = ov.n; if (ov.reps) reps = ov.reps; }
      if (B.swap && i >= 2 && alt && alt !== '—') { [name, alt] = [alt, name]; tag = tag || 'Bloque '+blockNum(); }
      const variant = w === 4 && i >= 2 && alt && alt !== '—';
      let vr = null;
      if (variant) { const w2 = VAR_WHY[name] || ['Cambia el ángulo y el equipo para estimular fibras distintas.','Un estímulo nuevo evita que el cuerpo se adapte y la progresión se estanque.']; tag = 'Variante'; vr = { from: name, to: alt, why: w2[1] }; tec = w2[0]; [name, alt] = [alt, name]; }
      if (ov && ov.swap && alt && alt !== '—') { [name, alt] = [alt, name]; if (vr) vr = null; tag = tag || 'Alternativa'; }
      let n = setsFor(w, series);
      const g0 = (mus.toLowerCase().match(/pecho|deltoides lateral|deltoides posterior|deltoides|dorsal|espalda|cuádriceps|femoral|glúteo|bíceps|tríceps|gastrocnemio|sóleo|abdomen/) || [mus])[0];
      const firstOfMuscle = !seenG[g0]; seenG[g0] = 1;
      if (w === 1 && n > 2 && !(ov && ov.n)) { n -= 1; note = note || 'Semana de adaptación: una serie menos para empezar con margen.'; }
      if ((w === 4 || w === 5) && firstOfMuscle && !deload && !/superserie|biserie/i.test(name)) { n += 1; tag = tag || '+1 serie'; note = note || (w === 4 ? 'Semana de sobrecarga: una serie más en el primer ejercicio de cada músculo.' : 'Semana pico: mantén la serie extra de la semana 4.'); }
      rir = rirFor(w, rir, parseRest(rest) >= 120);
      if (tired) { n = Math.max(2, n - 1); const [a1, b1] = rirRange(rir); rir = (a1+1) === (b1+1) ? String(a1+1) : (a1+1)+'–'+(b1+1); note = 'Hoy llegas cansado: una serie menos y una repetición más en reserva.'; }
      if (w === 3 && i < 2) note = note || 'Si llegaste al tope del rango en todas las series, sube 2,5–5 % de peso.';
      if (w === 5 && i === d.ex.length-1 && !/superserie|biserie/i.test(name)) { tag = tag || 'Drop set'; note = note || 'Última serie a RIR 0 y al terminar baja 25 % el peso y haz otra al fallo técnico.'; }
      out.push({ i, name, mus, n, reps: (ov && ov.reps) ? reps : shiftReps(reps, deload ? B.off : off), rir, tempo, rest, tec, alt, tag, note, vr });
    });
    if (w === 5 && d.p && d.ex.length > 1) {
      const src = d.ex.find((x, i) => i > 0 && x[8] && x[8] !== '—' && !/superserie|biserie|nórdico/i.test(x[0]+' '+x[8])) || d.ex[1];
      out.push({ i: d.ex.length, name: src[8] && src[8] !== '—' ? src[8] : src[0], mus: src[1], n: 3, reps: shiftReps(src[3], REPS_OFF[w-1] + B.off), rir: w === 5 ? '0–1' : '1–2', tempo: src[5], rest: src[6], tec: 'Ejercicio añadido esta semana para sumar volumen al músculo de este día. Misma técnica que ' + src[0].toLowerCase() + ', carga moderada.', alt: src[0], tag: 'Añadido', note: '' });
    }
    return out;
  }
  const wk = w => (S.prog['w'+w] = S.prog['w'+w] || {});
  const key = (d,i,j) => d+'|'+i+'|'+j;

  function setPlan(c){ CUSTOM = c && c.dias && c.dias.length ? c : null; PLAN = CUSTOM ? CUSTOM.dias : BASE_PLAN; if (S.day > PLAN.length) S.day = 1; }
  // ---------- guardado en el servidor (solo app PHP; build.py lo inserta en app.js) ----------
  // Se envían SOLO los cambios. Lo pendiente se guarda en el dispositivo y se reintenta hasta que llega.
  const UID = window.FORJA_UID || 'x', PKEY = 'rir-pend-' + UID;
  const copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const vacio = () => ({ gen: null, reset: null, w: {}, over: {}, body: {}, nom: {}, bloque: null });
  let pend = vacio(); let synced = { prog: {}, over: {}, body: {}, custom: null };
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
  function hayPendiente(){ return !!pend.reset || Object.keys(pend.w).some(w => Object.keys(pend.w[w]).length) || Object.keys(pend.over).length > 0 || Object.keys(pend.body).length > 0 || 'custom' in pend; }
  function savePend(){ if (salido) return; try { if (hayPendiente()) localStorage.setItem(PKEY, JSON.stringify(pend)); else localStorage.removeItem(PKEY); } catch(e){} }
  function programar(ms){ clearTimeout(timer); timer = setTimeout(flush, ms); }
  function marcar(){ if (pend.gen === null) pend.gen = gen; savePend(); setSave('Guardando…', false); programar(600); }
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
  // Reemplazo completo (nuevo bloque, otra rutina, importar): el servidor guarda antes una copia de lo anterior.
  function persistAllClear(){
    if (!loaded) { setSave('Sin conexión: este cambio no se ha guardado. Recarga cuando tengas internet y repítelo.', false); return; }
    const rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    pend = vacio(); pend.gen = gen; pend.reset = { rid, salud: SALUD, semanas: copy(S.prog), plan: copy(planActual()) };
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
    pend = vacio(); savePend(); setSave(motivo, false); pintarRec();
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
    if (!hayPendiente()) { setSave('Guardado en tu cuenta', true); return; }
    busy = true; clearTimeout(timer);
    try {
      if (pend.reset) {
        const sent = copy(pend.reset);
        const res = await enviar({ reset:true, rid: sent.rid, salud: !!sent.salud, gen, semanas: sent.semanas, plan: sent.plan });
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
        for (const k in sent.over) { if (sent.over[k] === null) delete synced.over[k]; else synced.over[k] = sent.over[k]; if (igual(pend.over[k], sent.over[k])) delete pend.over[k]; }
        for (const d in sent.body) { if (sent.body[d] === null) delete synced.body[d]; else synced.body[d] = sent.body[d]; if (igual(pend.body[d], sent.body[d])) delete pend.body[d]; }
        if ('custom' in sent) { synced.custom = sent.custom; if (igual(pend.custom, sent.custom)) delete pend.custom; }
        savePend();
      }
      fallos = 0;
      if (!hayPendiente()) setSave('Guardado en tu cuenta', true); else again = true;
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
      purgarSalud(d.salud_borrada);
      gen = d.gen || 0; SALUD = d.salud !== false; if (!SALUD) window.FORJA_MEDIDAS = d.body_guardadas || 0;
      S.prog = prog; S.over = copy(p0.over) || {}; if (Array.isArray(S.over)) S.over = {}; S.body = Array.isArray(p0.body) ? p0.body : []; setPlan(p0.custom);
      synced = { prog: copy(prog), over: copy(S.over), body: porFecha(copy(S.body)), custom: copy(CUSTOM) };
      if (pend.reset && p0.rid === pend.reset.rid) { const r = pend.reset; pend.reset = null; pend.gen = gen; restoAPatches(r); savePend(); }
      if (S.day > PLAN.length) S.day = 1;
      loaded = true; fallos = 0;
      if (hayPendiente() && pend.gen !== null && pend.gen !== gen) descartar('Tu registro se reinició en otro dispositivo; se cargó la versión actual.');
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
    if (hayPendiente()) aplicarPendiente();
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
      if (!loaded || pend.reset) return;
      for (const w in pend.w) post({ semana: +w, gen, sets: pend.w[w] }, { keepalive: true }).catch(() => {});
    });
    await load();
  }
  // ---------- metrics ----------
  function dayStats(w, d){
    const day = PLAN[d-1]; let tot = 0, done = 0, vol = 0;
    exFor(w, day).forEach(x => { const i = x.i; for (let j = 0; j < x.n; j++) { tot++; const v = wk(w)[key(d,i,j)]; if (v && v.ok) { done++; vol += (parseFloat(v.kg)||0) * (parseInt(v.r)||0); } } });
    return { tot, done, vol };
  }
  function weekStats(w){ let tot=0,done=0,vol=0,days=0; for (let d=1; d<=PLAN.length; d++){ const s = dayStats(w,d); tot+=s.tot; done+=s.done; vol+=s.vol; if (s.tot && s.done===s.tot) days++; } return {tot,done,vol,days}; }
  const fmt = n => Math.round(n).toLocaleString('es-ES');
  // ---------- registro: e1RM, récords y series por músculo ----------
  const kgNum = v => { const n = parseFloat(String(v == null ? '' : v).replace(',','.')); return isFinite(n) ? n : 0; };
  const fmtKg = n => String(Math.round(n*10)/10).replace('.',',');
  const e1rm = (kg, r) => !(kg > 0) || !(r > 0) ? 0 : r === 1 ? kg : kg * (1 + Math.min(r, 15)/30);
  const groupsOf = mus => { const m = String(mus).toLowerCase(), g = []; MUS_KEYS.forEach(([k,v]) => { if (m.includes(k) && !g.includes(v)) g.push(v); }); return g; };
  function nextDay(w){ for (const d of PLAN) { const s = dayStats(w, d.n); if (s.tot && s.done < s.tot) return d; } return null; }
  // Mejor serie (por e1RM) de cada ejercicio, recorriendo las 6 semanas del plan actual
  function bestSets(){
    const best = {}, order = [];
    SEM.forEach(([w]) => PLAN.forEach(d => exFor(w, d).forEach(x => { for (let j = 0; j < x.n; j++) {
      const v = wk(w)[key(d.n, x.i, j)]; if (!v || !v.ok) continue;
      const kg = kgNum(v.kg), r = parseInt(v.r, 10) || 0, e = e1rm(kg, r); if (!e) continue;
      let b = best[x.name]; if (!b) { b = best[x.name] = { name: x.name, mus: x.mus, first: e, firstW: w, e: 0 }; order.push(x.name); }
      if (w === b.firstW && e > b.first) b.first = e;
      if (e > b.e) Object.assign(b, { e, kg, r, w, d: d.n });
    } })));
    return order.map(n => best[n]);
  }
  // Récords conseguidos en una semana (y opcionalmente en un día): e1RM por encima de todo lo anterior
  function prsIn(w, dn){
    const prev = {}, out = [];
    for (let q = 1; q < w; q++) PLAN.forEach(d => exFor(q, d).forEach(x => { for (let j = 0; j < x.n; j++) { const v = wk(q)[key(d.n, x.i, j)]; if (v && v.ok) { const e = e1rm(kgNum(v.kg), parseInt(v.r,10)||0); if (e > (prev[x.name]||0)) prev[x.name] = e; } } }));
    PLAN.forEach(d => { if (dn && d.n !== dn) return; exFor(w, d).forEach(x => { let top = null; for (let j = 0; j < x.n; j++) { const v = wk(w)[key(d.n, x.i, j)]; if (v && v.ok) { const kg = kgNum(v.kg), r = parseInt(v.r,10)||0, e = e1rm(kg, r); if (e && (!top || e > top.e)) top = { name: x.name, kg, r, e }; } }
      if (top && prev[x.name] && top.e > prev[x.name] + 0.05) out.push(Object.assign(top, { gain: top.e - prev[x.name] })); }); });
    return out;
  }
  // Series planeadas y hechas por grupo muscular en una semana
  function muscleSets(w){
    const g = {};
    PLAN.forEach(d => exFor(w, d).forEach(x => { const gs = groupsOf(x.mus); let done = 0; for (let j = 0; j < x.n; j++) { const v = wk(w)[key(d.n, x.i, j)]; if (v && v.ok) done++; }
      gs.forEach(k => { g[k] = g[k] || { plan: 0, done: 0 }; g[k].plan += x.n; g[k].done += done; }); }));
    return Object.keys(g).map(k => ({ k, label: MUS_LABEL[k], plan: g[k].plan, done: g[k].done })).sort((a, b) => b.plan - a.plan);
  }

  // ---------- render: hero ----------
  function renderHero(){
    const s = weekStats(S.week), p = s.tot ? s.done/s.tot : 0, c = 2*Math.PI*48;
    $('#ringArc').setAttribute('stroke-dasharray', (p*c).toFixed(1)+' '+c.toFixed(1));
    $('#ringPct').textContent = Math.round(p*100)+'%';
    $('#ringWk').textContent = 'Semana ' + S.week;
    $('#ringSvg').setAttribute('aria-label', 'Semana ' + S.week + ': ' + Math.round(p*100) + '% completado');
    $('#heroPhase').textContent = SEM[S.week-1][1];
    $('#heroPhaseTxt').textContent = SEM[S.week-1][2];
    $('#kSets').textContent = s.done; $('#kVol').textContent = fmt(s.vol); $('#kDays').textContent = s.days+'/'+PLAN.length;
    const hn = $('#heroNext'), nd = nextDay(S.week);
    if (hn) { hn.replaceChildren(); if (nd) { const ds = dayStats(S.week, nd.n); hn.append(el('span',null,ds.done ? 'Sesión a medias' : 'Hoy toca'), el('b',null,'Día '+nd.n+' · '+nd.t), el('span',null,(ds.tot-ds.done)+' series · '+nd.dur)); } else hn.append(el('span',null,'Semana '+S.week), el('b',null,'Semana completa'), el('span',null, S.week < 6 ? 'Pasa a la semana '+(S.week+1)+' cuando quieras' : 'Terminaste las 6 semanas')); }
    const ct = $('#ctaToday'); if (ct) ct.textContent = nd ? (dayStats(S.week, nd.n).done ? 'Seguir con el día '+nd.n : 'Entrenar hoy: día '+nd.n) : 'Ver el plan';
  }
  { const ct = $('#ctaToday'); if (ct) ct.addEventListener('click', () => { const nd = nextDay(S.week); if (nd && nd.n !== S.day) { S.day = nd.n; persistState(); renderDays(); renderSession(); } }); }

  // ---------- render: plan ----------
  const WEEK_GUIDE = [
    ['Usa esta semana para encontrar el peso de cada ejercicio: termina cada serie sabiendo que te quedaban 2–3.','Anota peso y repeticiones de todo: es la marca que vas a superar.','Si un ejercicio te molesta, cámbialo ahora por su alternativa y mantenlo todo el bloque.'],
    ['Mismo peso que la semana 1 con una repetición más, o el mismo número de reps con un poco más de peso.','Entran los finishers: hazlos con 30–45 s de descanso, sin llegar al fallo.','Cuida el sueño: a partir de aquí la fatiga se acumula.'],
    ['Doble progresión: cuando llegues al tope del rango en todas las series, sube 2,5–5 %.','Las técnicas de intensidad van solo en la última serie del ejercicio marcado.','Si una marca baja dos semanas seguidas, revisa sueño y comida antes de forzar.'],
    ['Una serie más en el primer ejercicio de cada músculo: es la semana de más trabajo útil.','Los accesorios cambian por su variante para dar un estímulo nuevo.','Come en ligero superávit; si el rendimiento cae mucho, quita la serie extra.'],
    ['Pico de esfuerzo: aislamientos al fallo técnico; compuestos siguen a RIR 1–2.','Los días prioritarios suman un ejercicio extra; la última serie del día lleva drop set.','Es normal terminar la semana cansado: la descarga viene justo después.'],
    ['La mitad de las series y RIR 3–4: el músculo crece mientras se recupera.','Mantén el peso o bájalo un 10 %; nada de técnicas ni finishers.','Al terminar, empieza el bloque siguiente: cambia el rango de repeticiones y te propone el peso de cada ejercicio a partir de tus mejores series.']
  ];
  function renderWeeks(){
    const box = $('#weeks'); box.replaceChildren();
    SEM.forEach(([n, fase]) => {
      const b = el('button','wk'); b.type='button'; b.setAttribute('aria-pressed', String(n===S.week));
      if (isDeload(n)) b.classList.add('deload');
      b.append(el('b',null,'S'+n), el('small',null,fase));
      const s = weekStats(n), bar = el('span','bar'); bar.style.width = (s.tot? s.done/s.tot*100:0)+'%'; b.append(bar);
      b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); });
      box.append(b);
    });
    const ph = $('#phase'); ph.replaceChildren();
    const [n, fase, det] = SEM[S.week-1];
    const t = el('span','tag','Semana '+n+': '+fase); const p = el('p',null,det); p.style.fontSize='14px';
    const bk = el('div','blk-line'); bk.append(el('b',null,'Bloque '+blockNum()+' · '+blockDef().name), el('span',null,blockDef().txt));
    ph.append(bk, t, p);
    { // cifras de la semana y curva del bloque
      const tots = SEM.map(([k]) => weekStats(k).tot), cur = tots[n-1], prev = n > 1 ? tots[n-2] : null, dl = isDeload(n);
      const facts = el('dl','wk-facts');
      const fact = (k, v, sub) => { const d = el('div'); d.append(el('dt',null,k), el('dd',null,v)); if (sub) d.append(el('dd','sub',sub)); facts.append(d); };
      fact('Series de la semana', String(cur), prev === null ? 'Punto de partida' : (cur - prev === 0 ? 'Igual que la semana '+(n-1) : (cur > prev ? '+' : '−')+Math.abs(cur - prev)+' frente a la semana '+(n-1)));
      fact('RIR en compuestos', rirFor(n, '1–2', true), dl ? 'Muy lejos del fallo' : n < 3 ? 'Con margen' : 'Cerca, nunca al fallo');
      fact('RIR en aislamientos', rirFor(n, '0–1', false), n === 5 ? 'Al fallo técnico' : '');
      fact('Repeticiones', REPS_OFF[n-1] > 0 ? '+'+REPS_OFF[n-1]+' sobre el rango' : REPS_OFF[n-1] < 0 ? REPS_OFF[n-1]+' (más carga)' : 'Rango base', REPS_OFF[n-1] < 0 ? 'Sube 2,5–5 % el peso' : '');
      fact('Técnicas y finishers', n === 1 || dl ? 'No' : 'Sí', n === 1 || dl ? 'Solo series rectas' : 'Técnica en la última serie');
      const curve = el('div','wk-curve'); curve.setAttribute('role','img'); curve.setAttribute('aria-label','Series por semana: '+tots.map((v, i) => 'semana '+(i+1)+' '+v).join(', '));
      const mx = Math.max(...tots, 1);
      tots.forEach((v, i) => { const c = el('div','wc'); if (i === n-1) c.classList.add('on'); if (isDeload(i+1)) c.classList.add('dl'); const bar = el('i'); bar.style.height = Math.round(Math.max(6, v/mx*80))+'px'; c.append(el('b',null,String(v)), bar, el('span',null,'S'+(i+1))); curve.append(c); });
      const g = el('ul','wk-guide'); (WEEK_GUIDE[n-1] || []).forEach(x => g.append(el('li',null,x)));
      ph.append(facts, curve, g);
      if (isDeload(n)) {
        const nb = BLOQUES[blockNum() % BLOQUES.length], box = el('div','blk-next');
        box.append(el('b',null,'Siguiente: bloque '+(blockNum()+1)+' · '+nb.name), el('p',null,nb.txt+' Guardamos tu mejor serie de cada ejercicio para proponerte el peso de la semana 1; el registro de este bloque se vacía.'));
        const go = el('button','btn gold','Empezar el bloque '+(blockNum()+1)); go.type = 'button';
        go.addEventListener('click', () => { if (go.dataset.sure !== '1') { go.dataset.sure = '1'; go.textContent = 'Pulsa otra vez para confirmar'; return; } startBlock(); });
        box.append(go); ph.append(box);
      }
    }
    if (CUSTOM) { const bar = el('div','mine'); bar.append(el('b',null,'Tu rutina: '+CUSTOM.nombre)); const rb = el('button','link','Volver al plan original'); rb.type='button'; rb.addEventListener('click', () => { setPlan(null); S.over = {}; S.prog = {}; persistAllClear(); renderAll(); }); bar.append(rb); ph.append(bar); }
    if (isDeload(S.week)) { const q = el('p','mut','Las series ya están reducidas a la mitad en esta semana.'); q.style.fontSize='13px'; ph.append(q); }
  }


  function renderDays(){
    const box = $('#days'); box.replaceChildren(); const nd = nextDay(S.week);
    PLAN.forEach(d => {
      const b = el('button','day'); b.type='button'; b.setAttribute('aria-pressed', String(d.n===S.day));
      const s = dayStats(S.week, d.n), full = s.tot && s.done===s.tot; if (full) b.classList.add('done');
      b.append(el('b',null,'D'+d.n+(full?' ✓':'')), el('small',null,d.t.charAt(0)+d.t.slice(1).toLowerCase()));
      if (nd && nd.n === d.n) { b.classList.add('is-next'); b.append(el('span','day-now', s.done ? 'A medias' : 'Toca hoy')); }
      else if (!full && s.done) b.append(el('span','day-now part', s.done+'/'+s.tot));
      b.addEventListener('click', () => { S.day = d.n; persistState(); renderSession(); renderDays(); });
      box.append(b);
    });
  }

  const checkSvg = () => { const ns='http://www.w3.org/2000/svg', s=document.createElementNS(ns,'svg'); s.setAttribute('width','20'); s.setAttribute('height','20'); s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('fill','none'); s.setAttribute('stroke','currentColor'); s.setAttribute('stroke-width','2.6'); s.setAttribute('stroke-linecap','round'); s.setAttribute('stroke-linejoin','round'); s.setAttribute('aria-hidden','true'); const p=document.createElementNS(ns,'path'); p.setAttribute('d','M5 12l5 5 9-10'); s.append(p); return s; };

  // ---------- mapa muscular ----------
  const MUS_KEYS = [['pecho','pecho'],['deltoides','hombro'],['hombro','hombro'],['bíceps','biceps'],['braquial','biceps'],['tríceps','triceps'],['cuádriceps','cuadriceps'],['femoral','femoral'],['glúteo','gluteo'],['dorsal','dorsal'],['espalda','dorsal'],['trapecio','trapecio'],['romboides','trapecio'],['gastrocnemio','pantorrilla'],['sóleo','pantorrilla'],['pantorrilla','pantorrilla'],['abdomen','abs']];
  const MUS_LABEL = { pecho:'Pecho', hombro:'Hombros', biceps:'Bíceps', triceps:'Tríceps', cuadriceps:'Cuádriceps', femoral:'Femoral', gluteo:'Glúteo', dorsal:'Dorsal', trapecio:'Trapecio', pantorrilla:'Pantorrillas', abs:'Abdomen' };
  const SIL = [['circle',{cx:50,cy:19,r:12}],['rect',{x:44,y:30,width:12,height:12,rx:4}],['rect',{x:33,y:42,width:34,height:70,rx:14}],['rect',{x:13,y:46,width:14,height:72,rx:7}],['rect',{x:73,y:46,width:14,height:72,rx:7}],['rect',{x:35,y:108,width:14.5,height:128,rx:7}],['rect',{x:50.5,y:108,width:14.5,height:128,rx:7}]];
  const FRONT = [['hombro','ellipse',{cx:29,cy:52,rx:9,ry:8}],['hombro','ellipse',{cx:71,cy:52,rx:9,ry:8}],
    ['pecho','path',{d:'M38 49 Q50 45 50 51 L50 73 Q41 77 36 69 Q34 58 38 49Z'}],['pecho','path',{d:'M62 49 Q50 45 50 51 L50 73 Q59 77 64 69 Q66 58 62 49Z'}],
    ['biceps','ellipse',{cx:20,cy:71,rx:5.5,ry:13}],['biceps','ellipse',{cx:80,cy:71,rx:5.5,ry:13}],
    ['abs','rect',{x:42,y:77,width:16,height:31,rx:6}],
    ['cuadriceps','path',{d:'M36 114 Q33 152 40 184 L48 184 Q51 148 49 114Z'}],['cuadriceps','path',{d:'M64 114 Q67 152 60 184 L52 184 Q49 148 51 114Z'}],
    ['pantorrilla','ellipse',{cx:42,cy:210,rx:6,ry:19}],['pantorrilla','ellipse',{cx:58,cy:210,rx:6,ry:19}]];
  const BACK = [['trapecio','path',{d:'M50 36 L36 48 Q50 64 64 48Z'}],
    ['hombro','ellipse',{cx:29,cy:52,rx:9,ry:8}],['hombro','ellipse',{cx:71,cy:52,rx:9,ry:8}],
    ['dorsal','path',{d:'M37 60 Q49 66 49 100 L42 103 Q33 82 37 60Z'}],['dorsal','path',{d:'M63 60 Q51 66 51 100 L58 103 Q67 82 63 60Z'}],
    ['triceps','ellipse',{cx:20,cy:71,rx:5.5,ry:13}],['triceps','ellipse',{cx:80,cy:71,rx:5.5,ry:13}],
    ['gluteo','ellipse',{cx:42,cy:118,rx:8.5,ry:8}],['gluteo','ellipse',{cx:58,cy:118,rx:8.5,ry:8}],
    ['femoral','path',{d:'M36 128 Q33 158 40 184 L48 184 Q51 156 49 128Z'}],['femoral','path',{d:'M64 128 Q67 158 60 184 L52 184 Q49 156 51 128Z'}],
    ['pantorrilla','ellipse',{cx:42,cy:210,rx:6,ry:19}],['pantorrilla','ellipse',{cx:58,cy:210,rx:6,ry:19}]];
  function bodyMap(list){
    const on = new Set();
    list.forEach(x => { const m = x.mus.toLowerCase(); MUS_KEYS.forEach(([k,g]) => { if (m.includes(k)) on.add(g); }); });
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 210 240'); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Mapa muscular: '+[...on].map(g => MUS_LABEL[g]).join(', '));
    const draw = (parent, shapes, cls) => shapes.forEach(([g, tag, a]) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); n.setAttribute('class', cls + (g && on.has(g) ? ' on' : '')); parent.append(n); });
    const f = document.createElementNS(ns,'g'), b = document.createElementNS(ns,'g'); b.setAttribute('transform','translate(110,0)'); f.setAttribute('transform','translate(0,0)');
    [f,b].forEach(g => draw(g, SIL.map(s => [null, s[0], s[1]]), 'sil'));
    draw(f, FRONT.map(([g,tag,a]) => [g,tag,a]), 'mz'); draw(b, BACK.map(([g,tag,a]) => [g,tag,a]), 'mz');
    svg.append(f, b);
    const wrap = el('div','sh-fig'); wrap.append(svg);
    const cap = el('div','sh-cap'); cap.append(el('span',null,'Frente'), el('span',null,'Espalda')); wrap.append(cap);
    const tags = el('div','sh-tags'); [...on].forEach(g => tags.append(el('span',null,MUS_LABEL[g]))); wrap.append(tags);
    return wrap;
  }
  function updateHead(){
    const d = PLAN[S.day-1], st = dayStats(S.week, d.n);
    const a = document.querySelector('#sessHead .shS'), v = document.querySelector('#sessHead .shV'), bar = document.querySelector('#sessHead .sh-bar i');
    if (a) a.textContent = st.done+'/'+st.tot; if (v) v.textContent = fmt(st.vol); if (bar) bar.style.width = (st.tot ? st.done/st.tot*100 : 0)+'%';
  }

  function renderSession(){
    const d = PLAN[S.day-1], w = S.week, st = dayStats(w, d.n);
    const head = $('#sessHead'); head.replaceChildren();
    const ey = el('div','eyebrow','Semana '+w+' · Día '+d.n);
    const h = el('h3',null,d.t); h.style.fontSize='30px';
    const sub = el('div',null,d.s); sub.style.cssText='color:var(--gold);font-weight:600';
    const chips = el('div','chips');
    chips.append(el('span','chip',SEM[w-1][1])); if (d.p) chips.append(el('span','chip gold','Prioridad'));
    const obj = el('p',null,d.obj); obj.style.cssText='font-size:14px;color:var(--fg2)';
    const ghost = el('div','sh-ghost','D'+d.n); ghost.setAttribute('aria-hidden','true');
    const main = el('div','sh-main');
    const stats = el('div','sh-stats');
    [['Duración', d.dur, ''],['Ejercicios', String(exFor(w,d).length), ''],['Series', st.done+'/'+st.tot, 'shS'],['Kilos movidos', fmt(st.vol), 'shV']].forEach(([k,val,c]) => { const s = el('div','sh-stat'); s.append(el('b', c, val), el('span',null,k)); stats.append(s); });
    const bar = el('div','sh-bar'); const bi = el('i'); bi.style.width = (st.tot ? st.done/st.tot*100 : 0)+'%'; bar.append(bi);
    const rd = el('div','ready'); rd.setAttribute('role','group'); rd.setAttribute('aria-label','¿Cómo llegas hoy?');
    rd.append(el('span',null,'¿Cómo llegas hoy?'));
    [['bien','Con energía'],['normal','Normal'],['mal','Cansado o con agujetas']].forEach(([v, l]) => { const b = el('button','chip',l); b.type = 'button'; b.setAttribute('aria-pressed', String(readyOf(w, d.n) === v));
      b.addEventListener('click', () => { const k = 'ready|'+w+'|'+d.n; if (S.over[k] === v) delete S.over[k]; else S.over[k] = v; persistPlan(); renderAll(); }); rd.append(b); });
    const rv = readyOf(w, d.n), rt = { bien:'Buen día para superar tus marcas: intenta una repetición más en la primera serie de cada ejercicio.', normal:'Sigue el plan tal cual.', mal:'Hoy quitamos una serie a cada ejercicio y dejamos una repetición más en reserva. Mejor una sesión corta y limpia que forzar.' }[rv];
    if (rt && !isDeload(w)) rd.append(el('p','ready-msg',rt));
    main.append(ey,h,sub,chips,obj,rd,stats,bar);
    head.append(ghost, main, bodyMap(exFor(w,d)));

    const list = $('#exList'); list.replaceChildren();
    // Calentamiento primero
    const wuCard = el('article','panel wu'); wuCard.append(el('div','eyebrow','Primero: calentamiento'));
    const wuList = el('div','wu-list');
    d.wu.forEach((t, idx) => {
      const k = key(d.n, 90, idx), on = !!(wk(w)[k]||{}).ok;
      const b = el('button','wu-item'); b.type='button'; b.setAttribute('aria-pressed', String(on));
      b.append(el('span','wu-n', String(idx+1)), el('span','wu-t', t), (()=>{ const c = el('span','wu-c'); c.append(checkSvg()); return c; })());
      b.addEventListener('click', () => { const ok = !(wk(w)[k]||{}).ok; wk(w)[k] = {ok}; persist(w); b.setAttribute('aria-pressed', String(ok)); });
      wuList.append(b);
    });
    wuCard.append(wuList); list.append(wuCard);
    const ch = exFor(w, d).filter(x => x.tag || x.note);
    if (ch.length) { const cw = el('div','chg'); cw.append(el('b',null,'Cambia esta semana')); ch.forEach(x => cw.append(el('span',null,x.name + (x.vr ? ' (antes: ' + x.vr.from + ')' : (x.tag ? ' · ' + x.tag.toLowerCase() : ''))))); list.append(cw); }
    exFor(w, d).forEach(X => {
      const { i, name, mus, n, reps, rir, tempo, rest, tec, alt } = X;
      const card = el('article','panel ex');
      const top = el('div','ex-top'); const num = el('div','ex-n', String(i+1).padStart(2,'0'));
      const info = el('div'); info.style.minWidth='0';
      info.append(el('div','ex-name',name), el('span','mtag',mus)); if (X.tag) info.append(el('span','chip gold vtag',X.tag));
      top.append(num, info);
      const rx = el('div','rx'); rx.append(el('span','big',n+' × '+reps), rirBadge(rir), el('span',null,'Tempo '+tempo), el('span',null,'Descanso '+rest));
      const tcx = el('p','ex-tec',tec); const al = el('p','ex-alt','Alternativa: '+alt+' · '); const vl = el('a','vid','Ver técnica en video ↗'); vl.href = 'https://www.youtube.com/results?search_query='+encodeURIComponent(name+' técnica correcta ejecución'); vl.target = '_blank'; vl.rel = 'noopener noreferrer'; al.append(vl);
      const sets = el('div','sets'); let allOk = true; const coach = el('div','set-coach'); coach.setAttribute('aria-live','polite');
      const drawCoach = () => { let p = -1; for (let q = 0; q < n; q++) if (!(wk(w)[key(d.n,i,q)]||{}).ok) { p = q; break; } coach.replaceChildren(); if (p < 0) { coach.classList.add('done'); coach.append(el('b',null,'Ejercicio terminado'), el('span',null,'Buen trabajo. Pasa al siguiente con el descanso indicado.')); return; } coach.classList.remove('done'); coach.append(el('b',null,'Serie '+(p+1)+' de '+n), el('span',null,setCue(X, p, w, tkey))); };
      for (let j = 0; j < n; j++) {
        const k = key(d.n,i,j), v = wk(w)[k] || {}, prev = w>1 ? (S.prog['w'+(w-1)]||{})[k] : null; const sg = prev ? suggestLoad(prev, reps) : (w === 1 ? startLoad(S.over['hist|'+d.n+'|'+i], reps, rir) : null);
        if (!v.ok) allOk = false;
        const row = el('div','set');
        const idb = 's-'+w+'-'+d.n+'-'+i+'-'+j;
        const lb = el('label',null,'S'+(j+1)); lb.htmlFor = idb+'-kg';
        const kg = el('input'); kg.id = idb+'-kg'; kg.inputMode='decimal'; kg.placeholder = sg ? 'kg · prueba '+sg.kg : (prev && prev.kg ? 'kg (antes '+prev.kg+')' : 'kg'); if (sg) kg.title = sg.why; kg.value = v.kg || ''; kg.setAttribute('aria-label', name+', serie '+(j+1)+', kilos');
        const rp = el('input'); rp.id = idb+'-r'; rp.inputMode='numeric'; rp.placeholder = prev && prev.r ? 'reps (antes '+prev.r+')' : 'reps '+reps; rp.value = v.r || ''; rp.setAttribute('aria-label', name+', serie '+(j+1)+', repeticiones');
        const tk = el('button','tick'); tk.type='button'; tk.setAttribute('aria-pressed', String(!!v.ok)); tk.setAttribute('aria-label','Marcar serie '+(j+1)+' de '+name+' como hecha'); tk.append(checkSvg());
        const upd = (patch) => { wk(w)[k] = Object.assign({}, wk(w)[k] || {}, patch); persist(w); };
        kg.addEventListener('input', () => upd({kg: kg.value.trim()}));
        rp.addEventListener('input', () => upd({r: rp.value.trim()}));
        tk.addEventListener('click', () => { const ok = !(wk(w)[k]||{}).ok; upd({ok}); tk.setAttribute('aria-pressed', String(ok)); refreshCounts(); drawCoach(); if (ok) startRest(parseRest(rest), name, j+1, n); });
        row.append(lb, kg, rp, tk); sets.append(row);
      }
      if (allOk) card.classList.add('complete');
      card.append(top, rx);
      if (X.vr) { const vb = el('div','variant'); [['Antes',X.vr.from],['Ahora',X.vr.to],['Por qué',X.vr.why]].forEach(([k,v]) => { const r = el('div','vrow'); r.append(el('b',null,k), el('span',null,v)); vb.append(r); }); card.append(vb); }
      const ed = el('div','edit'); ed.append(el('span',null,'Ajustar'));
      const bs = d.ex[i] || [], ovr = S.over[d.n+'|'+i] || {}; const sug = !!bs[10] && S.week > 1 && !isDeload(S.week);
      const tkey = ovr.tech ? (ovr.tech === 'none' ? '' : ovr.tech) : (sug ? bs[10] : '');
      const mkF = (lab, ph, val, cb, w) => { const l = el('label'); l.append(el('span',null,lab)); const inp = el('input'); inp.value = val || ''; inp.placeholder = ph; inp.inputMode = w; inp.setAttribute('aria-label', name+': '+lab); inp.addEventListener('change', () => cb(inp.value.trim())); l.append(inp); return l; };
      const setOv = (patch) => { const k = d.n+'|'+i, o = Object.assign({}, S.over[k] || {}, patch); if (!o.n) delete o.n; if (!o.reps) delete o.reps; if (!o.swap) delete o.swap; if (!o.tech) delete o.tech; if (o.n || o.reps || o.swap || o.tech) S.over[k] = o; else delete S.over[k]; persistPlan(); renderAll(); };
      if (i < d.ex.length) {
        ed.append(mkF('Series', String(bs[2]), ovr.n, v => { const n = parseInt(v,10); setOv({ n: n >= 1 && n <= 10 ? n : 0 }); }, 'numeric'),
                  mkF('Reps', String(bs[3]), ovr.reps, v => setOv({ reps: v.slice(0,12) }), 'text'));
        const sel = el('select'); sel.setAttribute('aria-label', name+': técnica de intensidad'); const o0 = el('option',null,'Sin técnica'); o0.value=''; if (ovr.tech === 'none') o0.selected = true; sel.append(o0);
        TECH_ORDER.forEach(k => { const o = el('option',null,TECH[k][0]); o.value = k; if ((ovr.tech || (sug ? bs[10] : '')) === k) o.selected = true; sel.append(o); });
        sel.addEventListener('change', () => setOv({ tech: sel.value || 'none' }));
        const tl = el('label'); tl.append(el('span',null,'Técnica'), sel); ed.append(tl);
        if (bs[8] && bs[8] !== '—') { const sb = el('button','link', ovr.swap ? 'Volver al ejercicio original' : 'Cambiar por la alternativa'); sb.type='button'; sb.addEventListener('click', () => setOv({ swap: !ovr.swap })); ed.append(sb); }
        if (ovr.n || ovr.reps || ovr.swap || ovr.tech) { const rb = el('button','link','Restaurar todo'); rb.type='button'; rb.addEventListener('click', () => { delete S.over[d.n+'|'+i]; persistPlan(); renderAll(); }); ed.append(rb); }
        card.append(ed);
      }
      if (tkey && TECH[tkey]) { const tb = el('div','tech'); tb.append(el('b',null,'Técnica: '+TECH[tkey][0]+(ovr.tech ? '' : ' (sugerida)')), el('span',null,TECH[tkey][2])); card.append(tb); }
      { const sp = exSpark(d.n, i); if (sp) card.append(sp); }
      drawCoach(); const cz = el('details','cues'); cz.append(el('summary',null,'Claves de ejecución')); const cl = el('ul'); cuesFor(name).forEach(c => cl.append(el('li',null,c))); cz.append(cl);
      card.append(tcx, cz); if (X.note) card.append(el('p','ex-note',X.note)); card.append(al, coach, sets);
      list.append(card);
    });
    if (d.fin) { const f = el('div','fin'); f.append(el('b',null,'Finisher FST-7'), document.createTextNode(isDeload(w) ? 'Semana de descarga: hoy no hay finisher.' : (w===1 ? 'Semana 1: sin finisher. Empieza en la semana 2. · ' + d.fin : d.fin))); list.append(f); }

    const sum = el('div','panel sess-sum'); sum.id = 'sessSum'; sum.setAttribute('aria-live','polite'); list.append(sum); drawSessSum();

    const side = $('#side'); side.replaceChildren();
    const ks = el('ul'); d.k.forEach(t => ks.append(el('li',null,t)));
    side.append(el('div','eyebrow','Claves de la sesión'), ks, el('p','quote','“'+d.fr+'”'));
    // nota de la sesión (se guarda con tus ajustes del plan)
    const nk = 'nota|'+w+'|'+d.n, nw = el('div','sess-note'), lab = el('label',null,'Notas de esta sesión'); lab.htmlFor = 'sessNote';
    const ta = el('textarea'); ta.id = 'sessNote'; ta.rows = 4; ta.maxLength = 500; ta.placeholder = 'Cómo te fue y qué peso probar la próxima vez…'; ta.value = (S.over[nk] || {}).t || '';
    const nst = el('span','sn-state'); nst.setAttribute('aria-live','polite'); let nT = null;
    ta.addEventListener('input', () => { clearTimeout(nT); nT = setTimeout(() => { const v = ta.value.trim().slice(0, 500); if (v) S.over[nk] = { t: v }; else delete S.over[nk]; persistPlan(); nst.textContent = v ? 'Nota guardada' : ''; }, 500); });
    nw.append(lab, ta, nst);
    const pn = w > 1 ? (S.over['nota|'+(w-1)+'|'+d.n] || {}).t : '';
    if (pn) { const q = el('p','sn-prev'); q.append(el('b',null,'La semana pasada anotaste'), el('span',null,pn)); nw.append(q); }
    side.append(nw);
  }
  function drawSessSum(){
    const box = $('#sessSum'); if (!box) return; const d = PLAN[S.day-1], w = S.week, st = dayStats(w, d.n);
    box.replaceChildren(); box.hidden = !(st.tot && st.done === st.tot); if (box.hidden) return;
    const prev = w > 1 ? dayStats(w-1, d.n) : null, prs = prsIn(w, d.n);
    box.append(el('div','eyebrow','Sesión completada · semana '+w+', día '+d.n), el('h3',null, prs.length ? (prs.length === 1 ? 'Hoy batiste un récord' : 'Hoy batiste '+prs.length+' récords') : 'Día '+d.n+' terminado'));
    const k = el('div','ss-kpis'), dv = prev && prev.vol ? Math.round((st.vol/prev.vol - 1)*100) : null;
    [[String(st.done), 'Series hechas'], [fmt(st.vol)+' kg', 'Kilos movidos'], [dv == null ? '—' : (dv > 0 ? '+' : dv < 0 ? '−' : '')+Math.abs(dv)+' %', w > 1 ? 'Frente a la semana '+(w-1) : 'Primera semana: tu base']].forEach(([v, l]) => { const b = el('div'); b.append(el('b',null,v), el('span',null,l)); k.append(b); });
    box.append(k);
    if (prs.length) { prs.sort((a, b) => b.gain/b.e - a.gain/a.e); const ul = el('ul','ss-prs'); prs.slice(0, 3).forEach(p => { const li = el('li'); li.append(el('b',null,p.name), el('span',null,fmtKg(p.kg)+' kg × '+p.r+' · 1RM estimado '+fmtKg(p.e)+' kg (+'+fmtKg(p.gain)+' kg)')); ul.append(li); }); box.append(ul); if (prs.length > 3) box.append(el('p','mut','Y '+(prs.length-3)+' más. Los tienes todos en Progreso.')); }
    else box.append(el('p','mut', w === 1 ? 'Estas marcas son tu punto de partida. La semana que viene intenta sumar una repetición o 2,5 kg en cada ejercicio.' : dv != null && dv < 0 ? 'Moviste menos que la semana pasada. Si dormiste o comiste peor, es normal; si se repite, revisa la recuperación.' : 'Sin récords hoy, pero cada serie cuenta. Revisa tus cargas sugeridas para la próxima semana.'));
    const nd = nextDay(w), act = el('div','cta');
    if (nd) { const b = el('button','btn gold','Siguiente: día '+nd.n+' · '+nd.t); b.type = 'button'; b.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); }); act.append(b); }
    else if (w < 6) { const b = el('button','btn gold','Semana completa: ir a la semana '+(w+1)); b.type = 'button'; b.addEventListener('click', () => { S.week = w+1; S.day = 1; persistState(); renderAll(); }); act.append(b); }
    const pg = el('a','btn','Ver mi progreso'); pg.href = '#progreso'; act.append(pg);
    box.append(act);
  }

  const TECH = {
    fst7:['FST-7','7 series de 8–12 reps con 30–45 s de descanso','Úsala al final del último ejercicio de un músculo. Haz 7 series de 8–12 repeticiones con carga moderada, descansando solo 30–45 s y buscando bombeo y estiramiento en cada una. No es para ir al fallo.','Semana 2 en adelante · nivel intermedio o avanzado'],
    drop:['Drop set','Baja el peso y sigue sin descansar','Haz la serie hasta el fallo técnico, baja 20–30 % del peso sin descansar y continúa hasta el fallo otra vez. Repite 1–3 caídas. Solo en la última serie del ejercicio.','Mejor en máquinas y poleas, donde cambiar el peso es rápido'],
    rp:['Rest-pause','Serie al fallo, pausa corta y más reps','Llega al fallo, descansa 15–20 s con el mismo peso y haz 3–5 repeticiones más. Repite 2–3 veces. Cuenta como una sola serie.','Para compuestos y aislamiento con buen control; evita en ejercicios con riesgo si fallas'],
    ss:['Superserie','Dos ejercicios seguidos sin descanso','Haz el ejercicio A y pasa directo al B. Descansa 60–90 s al terminar el par. Funciona con músculos opuestos (bíceps y tríceps) o con dos ejercicios del mismo músculo.','Ahorra tiempo y sube el volumen; baja un poco el peso respecto a hacerlos por separado'],
    parc:['Series cortitas (parciales)','Repeticiones parciales tras el fallo','Después del fallo con rango completo, sigue con 5–8 repeticiones cortas en el tramo más difícil, normalmente el estirado. Mantén la tensión, sin rebotar.','Ideal en aislamiento: curl, laterales, extensiones, aperturas'],
    comp:['Series completas','Rango completo y controlado','Recorrido entero del movimiento, 3 s bajando, 1 s de pausa en el estiramiento y 1 s subiendo. Es la forma base: úsala siempre que no elijas otra técnica.','Base de todo el plan'],
    neg:['Negativas (excéntricas)','Baja muy lento, sube con ayuda o más fácil','Baja el peso en 4–5 s con una carga algo mayor a la que subes normalmente, y sube con ayuda de un compañero, de la otra mano o de la máquina. Haz 3–5 repeticiones y para antes del fallo total.','Requiere compañero o máquina; deja 48–72 h de recuperación del músculo'],
    pos:['Positivas (concéntricas)','Enfócate en subir con fuerza máxima','Baja controlado en 2 s y sube con toda la fuerza sin rebotar ni usar impulso. Con peso exigente, de 4 a 8 repeticiones. Aprieta el músculo 1 s arriba.','Para ganar fuerza en los compuestos'],
    exp:['Explosivas','Sube lo más rápido posible','Baja controlado y sube con la intención de mover la carga lo más rápido posible, sin soltarla. Usa 60–75 % de tu máximo, 4–6 repeticiones y descansos largos de 2–3 min.','Recluta fibras rápidas; no uses cargas que te obliguen a sacrificar la técnica']
  };
  const TECH_ORDER = ['fst7','drop','rp','ss','parc','comp','neg','pos','exp'];
  // Ejemplo concreto y cuándo no usar cada técnica
  const TECH_MORE = {
    fst7:['Último ejercicio de hombro: laterales en polea, 7 × 12 con 35 s de descanso y 10 s de estiramiento del deltoides entre series.','En compuestos pesados, en semana 1 o de descarga, o si ese músculo ya lleva más de 20 series esa semana.'],
    drop:['Curl en máquina: 30 kg × 10 al fallo, bajas a 22,5 kg × 6, luego a 15 kg × 5. Todo cuenta como una serie.','En sentadilla, peso muerto o press con barra: cambiar discos lleva demasiado y fallar con barra es peligroso.'],
    rp:['Prensa: 160 kg × 12 al fallo, 15 s de pausa, 4 reps más, otros 15 s y 3 más.','Si la técnica ya se rompió en la serie principal, o en ejercicios donde fallar te deja atrapado bajo la barra.'],
    ss:['Curl con barra Z 3 × 10 y, sin descanso, pushdown con cuerda 3 × 12; descansa 75 s al acabar el par.','En dos compuestos pesados seguidos (por ejemplo, sentadilla y peso muerto): la fatiga cae en la zona lumbar.'],
    parc:['Laterales con mancuerna: 12 completas al fallo y 6 parciales en la mitad baja, sin balanceo.','Como sustituto del rango completo, o en ejercicios donde la parte corta carga la articulación (fondos profundos).'],
    comp:['Press inclinado 3 × 8 a tempo 3-1-1 con 2 min de descanso: la serie base del plan.','Nunca hay que evitarla: si dudas, elige esta.'],
    neg:['Dominada: subes con un salto desde el banco y bajas en 5 s. 4 repeticiones por serie.','Más de una vez por semana por músculo, con tendones irritados o sin compañero que te ayude a subir.'],
    pos:['Remo con barra: 5 × 6 con 2 min de descanso, subiendo lo más fuerte posible y aguantando 1 s arriba.','En aislamiento ligero o si notas dolor en la articulación al acelerar.'],
    exp:['Press plano con 60 % del 1RM: 5 × 5 subiendo rápido; si la barra se frena, termina la serie.','Si eres principiante o con lesión reciente: primero domina la técnica a velocidad controlada.']
  };
  (function(){ const box = $('#techList'); TECH_ORDER.forEach(k => { const [n, s, h, u] = TECH[k], [ex, no] = TECH_MORE[k] || []; const c = el('article','panel tch'); c.append(el('div','eyebrow',s), el('h3',null,n), el('p',null,h));
    if (ex) { const dl = el('dl','tch-more'); [['Ejemplo', ex], ['Evítala', no]].forEach(([a, b]) => { const d = el('div'); d.append(el('dt',null,a), el('dd',null,b)); dl.append(d); }); c.append(dl); }
    c.append(el('small',null,'Cuándo: '+u)); box.append(c); }); })();
  function parseRest(s){ const m = String(s).match(/(\d+(?:[,.]\d+)?)\s*(?:[–-]\s*\d+(?:[,.]\d+)?\s*)?(min|s)/i); if (!m) return 90; const v = parseFloat(m[1].replace(',','.')); return Math.round(/min/i.test(m[2]) ? v*60 : v); }
  let restEnd = 0, restTotal = 0, restTick = null, restCtx = {}, wakeLock = null, silentEl = null, lockOn = false;
  try { lockOn = localStorage.getItem('forja-lock') === '1'; } catch(e){}
  const ICON = 'assets/icons/icon-192.png';
  function notifyRest(t, o){ if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(r => r.showNotification(t, o)).catch(() => { try { new Notification(t, o); } catch(e){} }); else { try { new Notification(t, o); } catch(e){} } }
  function startLoad(h, reps, rir){
    if (!h || !(h.kg > 0) || !(h.r > 0)) return null;
    const nums = String(reps).match(/\d+/g); if (!nums) return null;
    const top = parseInt(nums[nums.length-1], 10), rr = rirRange(rir)[0], e1 = h.kg * (1 + h.r/30);
    const kg = Math.round(e1 / (1 + (top + rr)/30) / 2.5) * 2.5;
    if (!(kg > 0)) return null;
    return { kg: String(kg).replace('.',','), why: 'Tu mejor serie del bloque anterior: '+String(h.kg).replace('.',',')+' kg × '+h.r+'. Para '+top+' reps a RIR '+rr+' empieza con unos '+String(kg).replace('.',',')+' kg.' };
  }
  function startBlock(){
    const hist = {};
    for (let w = 2; w <= 5; w++) { const o = S.prog['w'+w] || {}; for (const k in o) { const m = k.match(/^(\d+)\|(\d+)\|\d+$/), v = o[k]; if (!m || !v || !v.ok || +m[2] >= 90) continue; const kg = parseFloat(String(v.kg).replace(',','.')), r = parseInt(v.r, 10); if (!(kg > 0) || !(r > 0)) continue; const id = m[1]+'|'+m[2], e = kg*(1+r/30); if (!hist[id] || e > hist[id].e) hist[id] = { kg, r, e }; } }
    const nb = blockNum() + 1, keep = {};
    for (const k in S.over) if (!/^(hist|ready|nota)\|/.test(k)) keep[k] = S.over[k];
    for (const id in hist) keep['hist|'+id] = { kg: hist[id].kg, r: hist[id].r };
    keep['bloque'] = nb; S.over = keep; S.prog = {}; S.week = 1; S.day = 1;
    persistAllClear(); persistState(); renderAll();
    $('#plan').scrollIntoView({behavior:'smooth', block:'start'});
  }
  function suggestLoad(prev, reps){
    if (!prev || !prev.kg || !prev.r) return null;
    const kg = parseFloat(String(prev.kg).replace(',','.')), r = parseInt(prev.r,10), nums = String(reps).match(/\d+/g);
    if (!(kg > 0) || !(r > 0) || !nums) return null;
    const top = parseInt(nums[nums.length-1],10), fmt = x => String(Math.round(x*4)/4).replace('.',',');
    if (r >= top) return { kg: fmt(kg + (kg >= 40 ? 2.5 : 1.25)), why: 'Llegaste a '+r+' reps (tope '+top+') con '+prev.kg+' kg: sube la carga.' };
    return { kg: fmt(kg), why: 'Hiciste '+r+' reps con '+prev.kg+' kg: mantén la carga e intenta '+(r+1)+' reps.' };
  }
  const fmtT = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  const restLeft = () => Math.max(0, Math.ceil((restEnd - Date.now())/1000));
  function drawRest(){ $('#restT').textContent = fmtT(restLeft()); }
  function silentAudio(){
    if (silentEl) return silentEl;
    const n = 8000, buf = new Uint8Array(44 + n), dv = new DataView(buf.buffer), w4 = (o, s) => { for (let i = 0; i < 4; i++) buf[o+i] = s.charCodeAt(i); };
    w4(0,'RIFF'); dv.setUint32(4, 36+n, true); w4(8,'WAVE'); w4(12,'fmt '); dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true); dv.setUint32(24,8000,true); dv.setUint32(28,8000,true); dv.setUint16(32,1,true); dv.setUint16(34,8,true); w4(36,'data'); dv.setUint32(40,n,true); buf.fill(128,44);
    silentEl = new Audio(URL.createObjectURL(new Blob([buf], {type:'audio/wav'}))); silentEl.loop = true; silentEl.volume = 0.02; return silentEl;
  }
  const MS = () => ('mediaSession' in navigator) ? navigator.mediaSession : null;
  function mediaUpdate(){
    const m = MS(); if (!m || !lockOn) return; const left = restLeft();
    try {
      m.metadata = new MediaMetadata({ title: left > 0 ? 'Descanso · '+fmtT(left) : '¡Descanso terminado!', artist: restCtx.name || 'RIR Hipertrofia', album: restCtx.set ? 'Serie '+restCtx.set+(restCtx.n ? ' de '+restCtx.n : '')+' hecha' : 'RIR' });
      m.playbackState = 'playing';
      if (m.setPositionState && restTotal > 0) m.setPositionState({ duration: restTotal, position: Math.min(restTotal, Math.max(0, restTotal-left)), playbackRate: 1 });
    } catch(e){}
  }
  function mediaActions(){
    const m = MS(); if (!m) return; const on = (a, f) => { try { m.setActionHandler(a, f); } catch(e){} };
    on('nexttrack', () => markNextSet()); on('previoustrack', () => addRest(30)); on('pause', () => skipRest()); on('stop', () => skipRest()); on('play', () => addRest(30));
  }
  async function keepAwake(){ try { if (lockOn && navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch(e){} }
  function releaseAwake(){ try { if (wakeLock) wakeLock.release(); } catch(e){} wakeLock = null; }
  function finishRest(){
    clearInterval(restTick); restTick = null; $('#restT').textContent = '¡Listo!';
    try { navigator.vibrate && navigator.vibrate([200,100,200]); } catch(e){}
    mediaUpdate();
    if (lockOn) { try { if ('Notification' in window && Notification.permission === 'granted') notifyRest('Descanso terminado', { body: restCtx.name ? 'A la siguiente serie de '+restCtx.name : 'A la siguiente serie', tag:'forja-rest', icon:ICON, vibrate:[200,100,200] }); } catch(e){} }
    setTimeout(() => { if (restLeft() <= 0 && !restTick) { $('#restBar').hidden = true; try { silentEl && silentEl.pause(); } catch(e){} releaseAwake(); } }, 5000);
  }
  function startRest(sec, name, set, n){
    restCtx = { name, set, n }; restTotal = sec; restEnd = Date.now() + sec*1000; $('#restBar').hidden = false; drawRest(); clearInterval(restTick);
    if (lockOn) { try { silentAudio().play().catch(() => {}); } catch(e){} mediaActions(); keepAwake(); }
    mediaUpdate();
    restTick = setInterval(() => { if (restLeft() <= 0) finishRest(); else { drawRest(); mediaUpdate(); } }, 500);
  }
  function addRest(sec){ if ($('#restBar').hidden) return; if (!restTick) { startRest(sec, restCtx.name, restCtx.set, restCtx.n); return; } restEnd += sec*1000; restTotal += sec; drawRest(); mediaUpdate(); }
  function skipRest(){ clearInterval(restTick); restTick = null; restEnd = 0; $('#restBar').hidden = true; try { silentEl && silentEl.pause(); } catch(e){} releaseAwake(); try { const m = MS(); if (m) m.playbackState = 'none'; } catch(e){} }
  function markNextSet(){
    const w = S.week, d = PLAN[S.day-1]; if (!d) return;
    for (const x of exFor(w, d)) for (let j = 0; j < x.n; j++) {
      const k = key(d.n, x.i, j), v = wk(w)[k] || {};
      if (!v.ok) {
        const prev = j > 0 ? (wk(w)[key(d.n, x.i, j-1)] || {}) : {};
        wk(w)[k] = Object.assign({}, v, { ok:true, kg: v.kg || prev.kg || '', r: v.r || prev.r || '' });
        persist(w); renderSession(); refreshCounts(); startRest(parseRest(x.rest), x.name, j+1, x.n); return;
      }
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (restTick) drawRest(); if (lockOn && restTick) keepAwake(); } });
  $('#restSkip').addEventListener('click', skipRest);
  $('#restAdd').addEventListener('click', () => addRest(30));
  function drawLockBtn(){ const b = $('#btnLock'); if (!b) return; b.setAttribute('aria-pressed', String(lockOn)); b.textContent = 'Pantalla de bloqueo: ' + (lockOn ? 'activada' : 'apagada'); }
  $('#btnLock').addEventListener('click', async () => {
    lockOn = !lockOn; try { localStorage.setItem('forja-lock', lockOn ? '1' : '0'); } catch(e){}
    drawLockBtn();
    if (lockOn) { try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch(e){} try { const a = silentAudio(); await a.play(); a.pause(); } catch(e){} mediaActions(); }
    else { try { silentEl && silentEl.pause(); } catch(e){} releaseAwake(); }
    drawLockBtn();
  });
  drawLockBtn();
  $('#btnPrint').addEventListener('click', () => { try { window.print(); } catch(e){} });
  function exSpark(dn, i){
    const pts = []; let best = null;
    for (let w = 1; w <= 6; w++) { let mx = 0; Object.keys(wk(w)).forEach(k => { const p = k.split('|'); if (+p[0]===dn && +p[1]===i) { const v = wk(w)[k]; if (v && v.ok) { const kg = parseFloat(String(v.kg).replace(',','.'))||0; if (kg > mx) mx = kg; if (kg && (!best || kg > best.kg)) best = { kg, r: v.r, w }; } } }); pts.push(mx); }
    if (!best) return null;
    const box = el('div','spark'); box.append(el('span',null,'Tu mejor serie: '+fmtKg(best.kg)+' kg × '+(best.r||'?')+' · semana '+best.w));
    const mxv = Math.max(...pts), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 120 28'); svg.setAttribute('width','120'); svg.setAttribute('height','28'); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Kilos máximos por semana: '+pts.map((v,k)=>'S'+(k+1)+' '+v).join(', '));
    pts.forEach((v,k) => { const h = mxv ? Math.max(2, v/mxv*24) : 2, r = document.createElementNS(ns,'rect'); r.setAttribute('x', k*20+3); r.setAttribute('y', 26-h); r.setAttribute('width', 14); r.setAttribute('height', h); r.setAttribute('rx', 2); r.setAttribute('fill', v ? 'var(--done)' : 'var(--line)'); svg.append(r); });
    box.append(svg); return box;
  }
  function refreshCounts(){ renderNext(); renderHero(); renderWeeks(); renderDays(); renderProgress();
    const d = PLAN[S.day-1]; const cards = document.querySelectorAll('#exList .ex');
    exFor(S.week, d).forEach((x,idx) => { let ok = true; for (let j=0;j<x.n;j++){ const v = wk(S.week)[key(d.n,x.i,j)]; if (!v||!v.ok) ok=false; } if (cards[idx]) cards[idx].classList.toggle('complete', ok); });
    updateHead(); drawSessSum();
  }

  // ---------- render: progress ----------
  function renderProgress(){
    const vals = SEM.map(([n]) => weekStats(n).vol), max = Math.max(1, ...vals);
    const W = 600, H = 260, pl = 48, pb = 34, pt = 22, bw = (W-pl-16)/6;
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 '+W+' '+H); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Volumen por semana: '+vals.map((v,i)=>'S'+(i+1)+' '+fmt(v)+' kg').join(', '));
    const mk = (t, a) => { const n = document.createElementNS(ns,t); for (const k in a) n.setAttribute(k,a[k]); return n; };
    const nice = (() => { const raw = max/4, p = Math.pow(10, Math.floor(Math.log10(raw))); const m = raw/p; return (m<=1?1:m<=2?2:m<=5?5:10)*p; })();
    const top = nice*4, y = v => pt + (H-pt-pb) * (1 - v/top);
    for (let g = 0; g <= 4; g++) { const v = nice*g; svg.append(mk('line',{x1:pl,x2:W-8,y1:y(v),y2:y(v),stroke:'var(--line)','stroke-width':1})); const t = mk('text',{x:pl-8,y:y(v)+4,'text-anchor':'end','font-size':11,fill:'#A6A6AE','font-family':'Geist, sans-serif'}); t.textContent = max<=1 && g>0 ? '' : fmt(v); svg.append(t); }
    vals.forEach((v,i) => {
      const x = pl + 8 + i*bw, bh = Math.max(0, (H-pt-pb) - (y(v)-pt)), col = isDeload(i+1) ? 'var(--p1)' : (i+1===S.week ? 'var(--fg)' : 'var(--line-2)');
      svg.append(mk('rect',{x, y:y(v), width:bw-16, height:Math.max(bh, v>0?2:0), rx:5, fill:col}));
      const lab = mk('text',{x:x+(bw-16)/2,y:H-12,'text-anchor':'middle','font-size':12,fill:'var(--fg)','font-family':'Geist, sans-serif'}); lab.textContent = 'S'+(i+1); svg.append(lab);
      if (v>0){ const vt = mk('text',{x:x+(bw-16)/2,y:y(v)-6,'text-anchor':'middle','font-size':11,fill:'var(--fg)','font-family':'Geist, sans-serif'}); vt.textContent = fmt(v); svg.append(vt); }
    });
    $('#chart').replaceChildren(svg);
    if (max <= 1) { const p = el('p','mut','Aún no hay series marcadas. Marca tu primera serie en el plan y aquí aparecerá tu volumen.'); p.style.cssText='font-size:13px;margin-top:10px'; $('#chart').append(p); }

    const heat = $('#heat'); heat.replaceChildren(); heat.append(el('span'));
    PLAN.forEach(d => { const s = el('span',null,'D'+d.n); s.style.textAlign='center'; heat.append(s); });
    SEM.forEach(([n]) => {
      heat.append(el('span',null,'S'+n));
      PLAN.forEach(d => { const s = dayStats(n,d.n), c = el('div','cell'); const full = s.tot && s.done===s.tot; c.style.background = full ? 'var(--done)' : s.done ? 'var(--line-2)' : 'var(--surface-2)'; if (full) c.textContent='✓'; c.title = 'Semana '+n+', día '+d.n+': '+s.done+'/'+s.tot+' series'; heat.append(c); });
    });
    renderWeekSum(); renderPRs();
  }
  const VOL_RANGE = { principiante:[8,12], intermedio:[12,18], avanzado:[16,22] };
  function renderWeekSum(){
    const box = $('#weekSum'), emp = $('#progEmpty'); if (!box) return; box.replaceChildren(); if (emp) emp.replaceChildren();
    const any = SEM.some(([n]) => weekStats(n).done > 0);
    if (!any && emp) {
      const e = el('div','panel prog-empty'); const tx = el('div');
      tx.append(el('h3',null,'Aquí verás tu progreso desde la primera serie'), el('p','mut','Anota kilos y repeticiones y marca cada serie como hecha. Con eso calculamos tus series por músculo, tu volumen semanal y tus récords de 1RM estimado.'));
      const nd = nextDay(S.week) || PLAN[0], b = el('button','btn gold','Empezar el día '+nd.n+' · '+nd.t); b.type = 'button';
      b.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); });
      e.append(tx, b); emp.append(e);
    }
    const w = S.week, s = weekStats(w), pv = w > 1 ? weekStats(w-1) : null, prs = any ? prsIn(w) : [];
    const head = el('div','ws-head'); const ht = el('div'); ht.append(el('div','eyebrow','Resumen de la semana '+w+' · '+SEM[w-1][1]), el('h3',null, s.done === 0 ? 'Semana sin empezar' : s.done >= s.tot ? 'Semana completa' : 'Llevas '+Math.round(s.done/s.tot*100)+' % de la semana'));
    const nav = el('div','ws-nav'); nav.setAttribute('role','group'); nav.setAttribute('aria-label','Semana del resumen');
    [['‹', w-1, 'Semana anterior'], ['›', w+1, 'Semana siguiente']].forEach(([s2, n, l]) => { const b = el('button','ws-btn',s2); b.type = 'button'; b.setAttribute('aria-label', l); b.disabled = n < 1 || n > 6; b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); const f = document.querySelector('.ws-btn[aria-label="'+l+'"]'); if (f && !f.disabled) f.focus(); }); nav.append(b); });
    head.append(ht, nav); box.append(head);
    const k = el('div','ws-kpis'), dv = pv && pv.vol && s.done >= s.tot ? Math.round((s.vol/pv.vol - 1)*100) : null;
    [[s.done+'/'+s.tot, 'Series hechas'], [s.days+'/'+PLAN.length, 'Días completos'], [fmt(s.vol)+' kg', dv == null ? 'Kilos movidos' : 'Kilos movidos ('+(dv >= 0 ? '+' : '−')+Math.abs(dv)+' % vs. S'+(w-1)+')'], [String(prs.length), prs.length === 1 ? 'Récord nuevo' : 'Récords nuevos']].forEach(([v, l]) => k.append(kbox(v, l)));
    if (any) box.append(k);
    const ms = muscleSets(w), lv = (CUSTOM && VOL_RANGE[CUSTOM.nivel]) ? CUSTOM.nivel : 'intermedio', [lo, hi] = VOL_RANGE[lv];
    const mw = el('div','ws-mus'); mw.append(el('h4',null, any ? 'Series por músculo' : 'Series planeadas por músculo'), el('p','mut','Barra verde: series hechas. Marca vertical: lo planeado. Zona rayada: '+lo+'–'+hi+' series por músculo y semana, la referencia para hipertrofia.'));
    const ul = el('ul','mbars');
    ms.forEach(m => { const li = el('li'), top = Math.max(m.plan, hi, 1); const lab = el('span','mb-l',m.label), val = el('span','mb-v',m.done+' de '+m.plan);
      const bar = el('span','mb-bar'); bar.setAttribute('aria-hidden','true'); const f = el('i'); f.style.width = (m.done/top*100)+'%'; const pl = el('em'); pl.style.left = (m.plan/top*100)+'%'; const rg = el('b'); rg.style.left = (lo/top*100)+'%'; rg.style.width = ((hi-lo)/top*100)+'%'; bar.append(rg, f, pl);
      li.append(lab, val, bar); if (m.plan < lo && !isDeload(w)) li.append(el('small',null,'Por debajo de '+lo+' series: mantenimiento'));
      ul.append(li); });
    mw.append(ul); box.append(mw);
    if (prs.length) { const pw = el('div','ws-prs'); pw.append(el('h4',null,'Récords de esta semana')); const u = el('ul'); prs.sort((a, b) => b.gain/b.e - a.gain/a.e); if (prs.length > 4) pw.append(el('p','mut','Los 4 con más mejora de '+prs.length+'.')); prs.slice(0, 4).forEach(p => { const li = el('li'); li.append(el('b',null,p.name), el('span',null,fmtKg(p.kg)+' kg × '+p.r+' · +'+fmtKg(p.gain)+' kg de 1RM estimado')); u.append(li); }); pw.append(u); box.append(pw); }
  }
  function renderPRs(){
    const box = $('#prList'); if (!box) return; box.replaceChildren();
    const list = bestSets(); box.hidden = !list.length; if (!list.length) return;
    box.append(el('div','eyebrow','Récords personales'), el('h3',null,'Tu mejor serie en cada ejercicio'), el('p','mut','Ordenados por el plan. El 1RM estimado (fórmula de Epley) permite comparar series con distinto peso y repeticiones.'));
    const wrap = el('div','twrap'); wrap.tabIndex = 0; wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Récords personales');
    const tb = el('table','mtbl'), hr = el('tr'); ['Ejercicio','Mejor serie','1RM estimado','Desde la primera semana'].forEach(h => { const th = el('th',null,h); th.scope = 'col'; hr.append(th); }); tb.append(hr);
    const SHOW = 8; let shown = list.length <= SHOW + 2 ? list.length : SHOW;
    list.forEach((b, n) => { const tr = el('tr'), gain = b.e - b.first; if (n >= shown) { tr.hidden = true; tr.className = 'pr-more'; } const c = el('td'); c.append(el('b',null,b.name), el('small',null,b.mus)); tr.append(c, el('td','num',fmtKg(b.kg)+' kg × '+b.r+' · S'+b.w), el('td','num',fmtKg(b.e)+' kg'), el('td','num'+(gain > 0.05 ? ' up' : ''), gain > 0.05 ? '+'+fmtKg(gain)+' kg ('+Math.round(gain/b.first*100)+' %)' : b.w === b.firstW ? 'Primera marca' : '='));
      tb.append(tr); });
    wrap.append(tb); box.append(wrap);
    if (shown < list.length) { const mb = el('button','btn','Ver los '+(list.length - shown)+' ejercicios restantes'); mb.type = 'button'; mb.setAttribute('aria-expanded','false'); mb.style.alignSelf = 'flex-start';
      mb.addEventListener('click', () => { const open = mb.getAttribute('aria-expanded') !== 'true'; tb.querySelectorAll('.pr-more').forEach(r => { r.hidden = !open; }); mb.setAttribute('aria-expanded', String(open)); mb.textContent = open ? 'Ver menos' : 'Ver los '+(list.length - shown)+' ejercicios restantes'; }); box.append(mb); }
  }

  function updTotals(){ let e = 0, s = 0; PLAN.forEach(d => { e += d.ex.length; d.ex.forEach(x => s += (S.over[d.n+'|'+d.ex.indexOf(x)]||{}).n || x[2]); }); const E = document.getElementById('stE'), S2 = document.getElementById('stS'); if (E) E.textContent = e; if (S2) S2.textContent = s; }
  let toolsKey = null;
  // Migra registros guardados con la rutina v1 (claves por posición) a la v2, emparejando por nombre.
  const PLAN_V1 = [["Press inclinado con barra a 30°", "Press plano con mancuernas", "Máquina de press convergente", "Elevaciones laterales en polea", "Press francés con barra Z", "Extensión de tríceps sobre la cabeza en polea"], ["Extensión de cuádriceps (pre-activación)", "Sentadilla libre o hack", "Prensa de piernas, pies bajos", "Sentadilla búlgara", "Curl femoral sentado", "Pantorrilla de pie"], ["Dominadas lastradas", "Remo con barra", "Remo en máquina con apoyo en el pecho", "Pullover en polea", "Face pull", "Curl inclinado con mancuernas", "Curl martillo"], ["Press inclinado con mancuernas a 30°", "Fondos con lastre, torso inclinado", "Cruces en polea de abajo hacia arriba", "Press militar en máquina", "Elevaciones laterales con mancuernas", "Pushdown de tríceps con cuerda"], ["Peso muerto rumano", "Curl femoral acostado", "Hip thrust", "Prensa a una pierna", "Sentadilla en Smith con talones elevados", "Pantorrilla sentado"], ["Remo en T", "Jalón al pecho con agarre neutro", "Remo con mancuerna a una mano", "Pájaros en máquina (reverse peck deck)", "Curl con barra", "Superserie: curl en polea + extensión de tríceps en polea"]];
  const RENAME_V1 = { 'Sentadilla libre o hack':'Sentadilla libre profunda', 'Prensa de piernas, pies bajos':'Prensa de piernas a 45°' };
  // Solo en el guardado local: es el único sitio donde pueden quedar datos del plan antiguo sin marca.
  // En una cuenta (servidor o artifact) no se reasigna nada: hacerlo podía borrar series válidas.
  let origenLocal = false;
  function migratePlan(){
    if (!origenLocal || CUSTOM || S.over['plan|v'] === 2) return;
    const hasData = Object.keys(S.over).some(k => /^\d+\|\d+$/.test(k)) || Object.values(S.prog).some(o => o && Object.keys(o).length);
    S.over['plan|v'] = 2; if (!hasData) { persistPlan(); return; }
    try { localStorage.setItem('rir-antes-migracion', JSON.stringify({ prog: S.prog, over: S.over })); } catch(e){}
    const map = {};
    PLAN_V1.forEach((names, di) => { const day = BASE_PLAN[di]; if (!day) return; names.forEach((nm, i) => { const j = day.ex.findIndex(x => x[0] === (RENAME_V1[nm] || nm)); if (j >= 0) map[(di+1)+'|'+i] = (di+1)+'|'+j; }); });
    for (const w in S.prog) { const o = S.prog[w], n = {}; for (const k in o) { const m = k.match(/^(\d+\|\d+)\|(\d+)$/); if (!m) { n[k] = o[k]; continue; } if (map[m[1]]) n[map[m[1]]+'|'+m[2]] = o[k]; } S.prog[w] = n; }
    const ov = {}; for (const k in S.over) { if (/^\d+\|\d+$/.test(k)) { if (map[k]) ov[map[k]] = S.over[k]; } else ov[k] = S.over[k]; } S.over = ov;
    persistAll();
  }
  function renderAll(){ migratePlan(); const tk = SALUD + '|' + S.body.length + '|' + ((S.body[S.body.length-1]||{}).d || '') + (toolTab === 'rm' ? '|' + bestSets().length : ''); if (tk !== toolsKey) { toolsKey = tk; renderTools(); } updTotals(); renderNext(); renderHero(); renderWeeks(); renderDays(); renderSession(); renderProgress(); }

  // ---------- generator ----------
  const POOL = {
    pecho:[['Press inclinado con barra a 30°','Pecho superior','c','Escápulas retraídas; baja la barra a la clavícula con los codos a ~60°.','Smith inclinado'],
           ['Press plano con mancuernas','Pecho medio','c','Pausa de 1 s abajo con el pecho estirado; no choques las mancuernas arriba.','Press plano en máquina'],
           ['Fondos con torso inclinado','Pecho inferior','a','Torso adelante y codos algo abiertos; baja hasta sentir el estiramiento.','Press declinado en máquina'],
           ['Cruces en polea de abajo hacia arriba','Pecho superior','i','Poleas bajas, sube hacia el mentón y aprieta 1 s.','Aperturas inclinadas con mancuerna'],
           ['Aperturas en peck deck','Pecho','i','Codos ligeramente flexionados; abre hasta estirar y junta sin chocar.','Cruces en polea alta'],
           ['Press inclinado con mancuernas a 30°','Pecho superior','a','Baja hasta notar el pecho estirado; codos a 45–60°.','Press inclinado en máquina']],
    espalda:[['Dominadas lastradas','Dorsal ancho','c','Baja con los brazos extendidos; lleva el pecho a la barra deprimiendo escápulas.','Jalón al pecho pesado'],
           ['Remo con barra','Espalda media','c','Torso a ~45°, espalda neutra; tira al ombligo y aprieta 1 s.','Remo en T con apoyo'],
           ['Remo con apoyo en el pecho','Dorsal · romboides','a','Lleva el codo hacia la cadera y deja estirar las escápulas adelante.','Remo sentado en polea'],
           ['Jalón al pecho, agarre neutro','Dorsal ancho','a','Inclínate apenas atrás; codos a las costillas, estira completo arriba.','Dominadas neutras asistidas'],
           ['Pullover en polea','Dorsal (aislado)','i','Brazos casi rectos, cadera atrás; estira arriba y lleva la cuerda a los muslos.','Pullover con mancuerna'],
           ['Remo con mancuerna a una mano','Dorsal · espalda baja del dorsal','a','Deja que el hombro baje para estirar y lleva el codo a la cadera.','Remo unilateral en máquina'],
           ['Jalón unilateral en polea','Dorsal ancho','i','Estira completo arriba y tira con el codo hacia el bolsillo.','Jalón con agarre neutro']],
    hombro:[['Press militar sentado con mancuernas','Deltoides anterior y lateral','c','Respaldo a 80°, antebrazos verticales; baja a la altura de las orejas.','Press de hombro en máquina'],
           ['Elevación lateral en polea a una mano','Deltoides lateral','i','Cable por detrás del cuerpo; sube con el codo hasta la altura del hombro.','Laterales con mancuerna'],
           ['Pájaros en máquina','Deltoides posterior','i','Brazos casi rectos; empuja hacia afuera sin juntar escápulas.','Pájaros con mancuernas'],
           ['Elevaciones laterales con mancuernas','Deltoides lateral','i','Inclínate un poco adelante y lidera con el codo; rest-pause en la última serie.','Laterales en máquina'],
           ['Elevaciones laterales en máquina','Deltoides lateral','i','Hombro pegado al pad; sube con el codo y baja en 3 s.','Laterales en polea']],
    cuadriceps:[['Sentadilla libre profunda','Cuádriceps · glúteo','c','Pirámide: sube el peso en cada serie. Por debajo del paralelo, rodillas siguiendo los pies, abdomen firme.','Sentadilla hack'],
           ['Prensa de piernas a 45°','Cuádriceps','c','Pies bajos a la anchura de la cadera; baja sin despegar la pelvis y para 1 s abajo.','Prensa horizontal'],
           ['Sentadilla hack o péndulo','Cuádriceps (vasto lateral)','a','Pies juntos y bajos para el vasto lateral; espalda pegada al respaldo.','Sentadilla perfecta inversa'],
           ['Sentadilla búlgara','Cuádriceps · glúteo','a','Torso erguido, paso corto; baja vertical con la rodilla por delante del pie.','Zancadas caminando'],
           ['Extensión de cuádriceps','Cuádriceps','i','Aprieta 1 s arriba y baja en 3 s; sin balancear la cadera.','Sissy squat asistida'],
           ['Sentadilla en Smith con talones elevados','Cuádriceps (vasto medial)','a','Talones sobre un disco, torso vertical; baja profundo.','Sentadilla perfecta inversa']],
    femoral:[['Peso muerto rumano','Femoral · glúteo','c','Cadera atrás, barra pegada a las piernas, espalda neutra.','Rumano con mancuernas'],
           ['Curl femoral sentado','Femoral','i','Inclínate adelante para estirar más el femoral; baja en 3 s.','Curl femoral acostado'],
           ['Curl femoral acostado','Femoral','i','Cadera pegada al banco; bajada de 3 s y contracción completa.','Curl femoral sentado'],
           ['Hip thrust','Glúteo mayor','a','Barbilla al pecho, tibias verticales arriba; pausa de 1 s.','Hip thrust en máquina'],
           ['Sentadilla búlgara con torso inclinado','Glúteo · femoral','a','Inclina el torso 30° y baja hasta estirar el glúteo.','Zancada atrás en Smith']],
    biceps:[['Curl inclinado con mancuernas','Bíceps (cabeza larga)','i','Banco a 45–60°, brazos colgando atrás; sin balanceo.','Curl bayesiano en polea'],
           ['Curl bayesiano en polea','Bíceps (cabeza larga)','i','Polea detrás del cuerpo; el brazo empieza estirado atrás.','Curl inclinado con mancuernas'],
           ['Curl con barra Z','Bíceps','i','Codos fijos a los costados; bajada controlada.','Curl en máquina predicador'],
           ['Curl martillo','Braquial · antebrazo','i','Agarre neutro, codos pegados.','Curl martillo en polea']],
    triceps:[['Press francés con barra Z','Tríceps (cabeza larga)','i','Baja la barra por detrás de la cabeza; codos al techo.','Press francés en polea'],
           ['Extensión sobre la cabeza en polea','Tríceps (cabeza larga)','i','Codos junto a las orejas; estiramiento completo atrás.','Extensión con mancuerna'],
           ['Pushdown con cuerda','Tríceps (cabeza lateral)','i','Abre la cuerda abajo y bloquea 1 s; codos fijos.','Pushdown con barra V'],
           ['Fondos en máquina','Tríceps','a','Torso vertical para cargar el tríceps; bloquea arriba.','Press cerrado en Smith']],
    pantorrilla:[['Pantorrilla de pie','Gastrocnemio','i','Pausa de 2 s abajo en estiramiento total; sin rebote.','Pantorrilla en prensa'],
           ['Pantorrilla sentado','Sóleo','i','Rodilla a 90°; pausa de 2 s abajo.','Pantorrilla en prensa']]
  };
  const SPLITS = {
    3:[['Full body A',['cuadriceps','pecho','espalda','hombro','femoral','biceps','triceps']],['Full body B',['femoral','espalda','pecho','cuadriceps','hombro','triceps','pantorrilla']],['Full body C',['cuadriceps','pecho','espalda','hombro','femoral','biceps','pantorrilla']]],
    4:[['Torso A',['pecho','espalda','hombro','biceps','triceps']],['Pierna A',['cuadriceps','femoral','pantorrilla']],['Torso B',['espalda','pecho','hombro','triceps','biceps']],['Pierna B',['femoral','cuadriceps','pantorrilla']]],
    5:[['Empuje',['pecho','hombro','triceps']],['Tirón',['espalda','biceps','hombro']],['Pierna',['cuadriceps','femoral','pantorrilla']],['Torso',['pecho','espalda','hombro','biceps','triceps']],['Pierna y brazos',['femoral','cuadriceps','biceps','triceps']]],
    6:[['Empuje A',['pecho','hombro','triceps']],['Tirón A',['espalda','biceps','hombro']],['Pierna A',['cuadriceps','femoral','pantorrilla']],['Empuje B',['pecho','hombro','triceps']],['Tirón B',['espalda','biceps','hombro']],['Pierna B',['femoral','cuadriceps','pantorrilla']]]
  };
  const SWAP = {
    rodilla:{'Sentadilla libre profunda':['Prensa 45° con rango limitado (hasta 90°)','Cuádriceps','c','Para a 90° de flexión, sin rebote; empuja con todo el pie.','Prensa horizontal'],'Sentadilla búlgara':['Puente de glúteo a una pierna','Glúteo','a','Tibia vertical arriba y pelvis nivelada; pausa de 1 s.','Hip thrust ligero'],'Extensión de cuádriceps':['Extensión de cuádriceps en rango corto','Cuádriceps','i','Solo en el tramo sin dolor (90°→45°), carga ligera, sin bloqueo.','Isométrico en prensa 3×30 s']},
    hombro:{'Press militar sentado con mancuernas':['Press en máquina con agarre neutro','Deltoides anterior','c','Recorrido hasta la barbilla; sin dolor en la parte de adelante del hombro.','Elevación frontal con disco ligera'],'Fondos con torso inclinado':['Press declinado en máquina','Pecho inferior','a','Recorrido controlado, escápulas atrás.','Cruces en polea alta'],'Press inclinado con barra a 30°':['Press inclinado con mancuernas, agarre neutro','Pecho superior','c','Codos a 45°, baja solo hasta donde no moleste.','Press inclinado en máquina']},
    lumbar:{'Remo con barra':['Remo con apoyo en el pecho','Espalda media','c','Pecho apoyado; tira al abdomen sin cargar la zona lumbar.','Remo sentado en polea'],'Peso muerto rumano':['Curl femoral nórdico asistido','Femoral','c','Cadera extendida, baja lento con ayuda de banda.','Curl femoral acostado'],'Sentadilla libre profunda':['Prensa de piernas, pies bajos','Cuádriceps','c','Pelvis pegada al respaldo; no redondees abajo.','Hack en máquina']}
  };
  const PRIO_MAP = { brazos:['biceps','triceps'] };
  const G = { dias:5, nivel:'intermedio' };

  POOL.abs=[['Elevación de piernas colgado','Abdomen','i','Cuelga sin balancear; sube las rodillas curvando la pelvis, no solo las piernas.','Elevación de rodillas en banco'],
    ['Crunch en polea alta','Abdomen','i','Arrodillado, redondea la columna llevando los codos hacia las rodillas; no tires con los brazos.','Crunch en máquina'],
    ['Rueda abdominal','Abdomen','i','Costillas hacia la pelvis y cadera bajo control; llega hasta donde no se hunda la zona lumbar.','Plancha larga']];
  const LEGS = ['cuadriceps','femoral','pantorrilla'];
  const WEAK_MAP = { brazos:['biceps','triceps'] };
  const META = {
    masa:{ label:'Ganar masa', t:'Volumen limpio: superávit pequeño y progresión de cargas cada semana.',
      notas:['Superávit de 250–400 kcal y 2 g de proteína por kilo; sube 0,25–0,5 % de tu peso por semana.'] },
    bajar:{ label:'Bajar de peso', t:'Pierdes grasa sin perder músculo: cargas altas, descansos cortos y cardio suave.',
      notas:['Déficit de 300–500 kcal (más es perder músculo) y proteína de 2–2,2 g por kilo.','Mantén las cargas: si bajan mucho, el déficit es demasiado agresivo.','Camina 8–10 mil pasos y suma 2–3 sesiones de 25 min de cardio suave, lejos de los días de pierna pesada.','Meta realista: perder 0,5–0,75 % de tu peso corporal por semana.'] },
    classic:{ label:'Classic Physique', t:'Proporción estética: hombros anchos, cintura estrecha y piernas completas hasta la pantorrilla.',
      notas:['Classic Physique premia la simetría: hombros anchos, dorsal en V, cintura pequeña y piernas completas hasta las pantorrillas.','Abdomen con crunch y elevación de piernas, sin cargar oblicuos; practica el vacío abdominal en ayunas.','Controla el peso corporal respecto a tu estatura: busca masa limpia, no volumen en cintura.','Practica poses (frontal, lateral, espalda) 5 min al terminar.'] },
    mens:{ label:"Men's Physique", t:'V-taper: hombros, dorsal, pecho superior, brazos y abdomen; piernas a mantenimiento.',
      notas:["Men's Physique se compite en shorts largos que cubren las piernas: se prioriza la parte superior y las piernas quedan a mantenimiento.",'Hombro lateral y dorsal ancho dan la V; pecho superior y brazos completan el torso.','Abdomen con crunch y elevación de piernas; evita lateralizaciones con carga que engrosan la cintura.','Mantén las piernas con una sola sesión pesada de compuestos por día de pierna; no las descuides por salud y simetría.'] }
  };
  const WEAK_LABEL = { pecho:'Pecho', espalda:'Espalda', hombro:'Hombros', brazos:'Brazos', cuadriceps:'Cuádriceps', femoral:'Femoral y glúteo', pantorrilla:'Pantorrillas', abs:'Abdomen' };

  function rx(type, lvl, meta){
    const base = { c:{s:4,r:'6–10',rir:'0–1',t:'3-1-1',d:'3 min'}, a:{s:4,r:'8–12',rir:'0–1',t:'3-1-1',d:'2 min'}, i:{s:4,r:'12–15',rir:'0',t:'2-1-1',d:'60–90 s'} }[type];
    const o = Object.assign({}, base);
    if (lvl==='principiante'){ o.s = type==='i' ? 3 : 3; o.rir = type==='i' ? '1–2' : '2–3'; o.d = type==='c' ? '2,5 min' : type==='a' ? '2 min' : '60 s'; }
    if (lvl==='avanzado' && type!=='i') o.s = 5;
    if (lvl==='intermedio' && type==='a') o.s = 3;
    if (meta==='bajar'){ o.d = type==='c' ? '2 min' : type==='a' ? '90 s' : '45 s'; if (type==='a') o.r = '10–14'; if (type==='i') o.r = '15–20'; }
    return o;
  }
  // Generador v2: cada músculo recibe un presupuesto semanal de series según nivel, prioridad y puntos débiles.
  // El presupuesto se reparte entre los días que lo entrenan con un tope por sesión (rendimiento decreciente a partir de ~10–12 series).
  const GEN_BASE = { principiante:10, intermedio:14, avanzado:18 }, GEN_CAP = { principiante:8, intermedio:11, avanzado:12 }, GEN_MAXS = { principiante:3, intermedio:4, avanzado:4 }, GEN_SESS = { principiante:18, intermedio:26, avanzado:30 };
  const GEN_ORDER = { pecho:['c','a','i','c','i'], espalda:['c','a','i','c','a','i'], hombro:['i','c','i','i'], cuadriceps:['c','c','a','i','a'], femoral:['c','i','a','i'], biceps:['i','i','i'], triceps:['i','i','a'], pantorrilla:['i','i'], abs:['i'] };
  function weeklyTarget(m, opts, prios, weakM, meta){
    let v = GEN_BASE[opts.nivel] || 14;
    if (m === 'biceps' || m === 'triceps') v -= 4;
    if (m === 'pantorrilla' || m === 'abs') v = 8;
    if (prios.includes(m)) v += 4; else if (weakM.includes(m)) v += 2;
    if (meta === 'mens' && LEGS.includes(m) && !prios.includes(m) && !weakM.includes(m)) v = m === 'pantorrilla' ? 0 : 6;
    if (meta === 'classic' && (m === 'hombro' || m === 'pantorrilla')) v += 2;
    if (meta === 'bajar') v = Math.round(v * 0.85);
    return v;
  }
  function genRx(type, lvl, meta){
    const o = { c:{s:4,r:'6–10',rir:'1–2',t:'3-1-1',d:'3 min'}, a:{s:3,r:'8–12',rir:'1',t:'3-1-1',d:'2 min'}, i:{s:3,r:'10–15',rir:'0–1',t:'2-1-2',d:'75 s'} }[type];
    const r = Object.assign({}, o);
    if (lvl === 'principiante') { r.rir = type === 'i' ? '1–2' : '2–3'; r.d = type === 'c' ? '2,5 min' : type === 'a' ? '2 min' : '60 s'; }
    if (meta === 'bajar') { r.d = type === 'c' ? '2 min' : type === 'a' ? '90 s' : '60 s'; if (type === 'i') r.r = '12–20'; }
    return r;
  }
  function localRoutine(opts){
    const meta = opts.meta || 'masa', weak = opts.weak || [];
    const weakM = weak.flatMap(k => WEAK_MAP[k] || [k]);
    const prios = PRIO_MAP[opts.prio] || [opts.prio];
    const split = SPLITS[opts.dias];
    const freq = {}; split.forEach(([, ms]) => ms.forEach(m => freq[m] = (freq[m]||0) + 1));
    const absDays = (weakM.includes('abs') || meta !== 'masa') ? [0, 2, 4] : [1, 4];
    const occ = {}, lim = opts.nivel==='principiante' ? (opts.dias<=3 ? 8 : 7) : (opts.nivel==='avanzado' ? (opts.dias<=3 ? 10 : 9) : (opts.dias<=3 ? 9 : 8));
    const mk = (x, r, extra) => Object.assign({nombre:x[0], musculo:x[1], series:r.s, reps:r.r, rir:r.rir, tempo:r.t, descanso:r.d, tecnica:x[3], alternativa:x[4]}, extra||{});
    const swap = x => (SWAP[opts.les]||{})[x[0]] || x;
    const days = split.map(([nombre, muscles], di) => {
      const ms = muscles.slice();
      if (absDays.includes(di) && !ms.includes('abs')) ms.push('abs');
      const order = ms.slice().sort((a,b) => (prios.includes(b)?1:0) - (prios.includes(a)?1:0));
      const ex = [], bud = {};
      order.forEach(m => { if (!POOL[m]) return; const f = m === 'abs' ? absDays.length : (freq[m] || 1); bud[m] = Math.min(GEN_CAP[opts.nivel] || 11, Math.round(weeklyTarget(m, opts, prios, weakM, meta) / f)); });
      { const cap = GEN_SESS[opts.nivel] || 24, tot = Object.values(bud).reduce((a, v) => a + v, 0);
        if (tot > cap) { const fixed = Object.keys(bud).filter(m => prios.includes(m) || m === 'abs').reduce((a, m) => a + bud[m], 0), rest = tot - fixed, sc = Math.max(0.3, (cap - fixed) / rest);
          Object.keys(bud).forEach(m => { if (!prios.includes(m) && m !== 'abs') bud[m] = Math.max(bud[m] > 0 ? 3 : 0, Math.round(bud[m] * sc)); }); } }
      order.forEach(m => {
        if (!POOL[m]) return;
        const k = occ[m] = (occ[m] === undefined ? 0 : occ[m] + 1);
        let budget = bud[m];
        if (budget <= 0) return;
        const byType = { c:POOL[m].filter(x => x[2]==='c'), a:POOL[m].filter(x => x[2]==='a'), i:POOL[m].filter(x => x[2]==='i') };
        const charro = m === 'cuadriceps' && k % 2 === 0 && opts.les !== 'rodilla' && opts.les !== 'lumbar' && order[0] === 'cuadriceps';
        const seq = charro ? ['Sentadilla libre profunda','Prensa de piernas a 45°','Sentadilla hack o péndulo','Extensión de cuádriceps'].map(n => POOL.cuadriceps.find(x => x[0] === n)) : null;
        const types = GEN_ORDER[m] || ['i'], cnt = {c:0,a:0,i:0};
        for (let s = 0; budget > 0 && s < (seq ? seq.length : types.length); s++) {
          let x;
          if (seq) x = seq[s];
          else { const tp = types[s], list = byType[tp].length ? byType[tp] : POOL[m]; x = list[(k + cnt[tp]++) % list.length]; }
          x = swap(x); if (ex.some(e => e.nombre === x[0])) continue;
          const r = genRx(x[2], opts.nivel, meta);
          let sets = Math.min(GEN_MAXS[opts.nivel] || 4, x[2] === 'c' ? 4 : 3, budget);
          if (budget - sets === 1) sets += 1;
          if (sets < 2) break;
          r.s = sets; budget -= sets;
          if (m === 'abs') { r.rir = '1'; r.d = '60 s'; }
          ex.push(mk(x, r, { m, tp:x[2], mejora: weakM.includes(m) && !prios.includes(m) && x[2] !== 'c' }));
        }
        if (charro) { const e = ex.find(y => y.nombre === 'Sentadilla libre profunda'); if (e) e.tecnica = 'Estilo Charro Lomelí: pirámide subiendo el peso en cada serie (12-10-10-8), por debajo del paralelo. Después prensa, hack y extensiones.'; }
      });
      const main = ex.slice(0, lim + 1);
      if (opts.nivel !== 'principiante') {
        const tseq = meta==='bajar' ? ['ss','drop','rp'] : ['drop','rp','parc'], seen = {}; let q = di;
        for (let j = main.length-1; j >= 0; j--) { const e = main[j]; if (!e.m || e.m === 'abs' || seen[e.m] || e.tp==='c') continue; seen[e.m] = 1; e.tech = tseq[q++ % tseq.length]; }
      }
      const pm = order.find(m => prios.includes(m));
      let finisher = '';
      if (meta==='bajar') finisher = /pierna/i.test(nombre) ? 'Cierra con 10 min de bici suave para soltar las piernas.' : 'Cardio de cierre: 15–20 min de caminadora inclinada (6–7 km/h, 8–10 %) o 8 rondas de 30 s fuerte y 60 s suave.';
      else if (pm && opts.nivel !== 'principiante') { const iso = POOL[pm].filter(x => x[2]==='i'); const f = iso[iso.length-1] || POOL[pm][0]; finisher = f[0]+' · FST-7: 7×10–15 con 30–45 s de descanso, sin llegar al fallo. Desde la semana 2.'; }
      return { nombre, ejercicios: main, finisher, prioridad: !!pm };
    });
    const notas = [
      'Series repartidas por músculo: '+(GEN_BASE[opts.nivel]||14)+' series semanales de base, +4 para tu prioridad y +2 para tus puntos a mejorar, con un máximo de '+(GEN_CAP[opts.nivel]||11)+' series por músculo y sesión.',
      opts.nivel==='principiante' ? 'Compuestos a 2–3 repeticiones del fallo y aislamientos a 1–2.' : 'Compuestos a RIR 1–2 (nunca al fallo) y aislamientos a RIR 0–1. La semana 1 deja 2 repeticiones más y la semana 2, una más.',
      'Doble progresión: al llegar al tope del rango en todas las series, sube 2,5–5 % de carga.'
    ];
    if (days.some(d => d.ejercicios.some(e => /Estilo Charro/.test(e.tecnica)))) notas.push('Los días de cuádriceps siguen el orden del Charro Lomelí: sentadilla profunda en pirámide, prensa, hack y extensiones.');
    if (weak.length) notas.push('Puntos a mejorar ('+weak.map(k => WEAK_LABEL[k]).join(', ').toLowerCase()+'): reciben 2 series más por semana, marcadas como «Mejora».');
    if (opts.les !== 'ninguna') notas.push('Por tu molestia en '+(opts.les==='lumbar'?'la zona lumbar':opts.les==='rodilla'?'la rodilla':'el hombro')+' cambié los ejercicios que la cargan. Si el dolor pasa de 3/10, usa la alternativa; si es agudo o persistente, consulta a un profesional.');
    const label = {pecho:'pecho',espalda:'espalda',hombro:'hombros',cuadriceps:'cuádriceps',femoral:'femoral y glúteo',brazos:'brazos'}[opts.prio];
    return { nombre: 'Plan '+opts.dias+' días · '+META[meta].label+' · prioridad '+label, nivel: opts.nivel, resumen: 'Objetivo: '+META[meta].label.toLowerCase()+'. Nivel '+opts.nivel+'. '+META[meta].t+' El músculo prioritario abre sus sesiones'+(meta!=='bajar'&&opts.nivel!=='principiante'?' y recibe un finisher FST-7':'')+'.', dias: days, notas, salud: opts.les !== 'ninguna' || undefined };
  }
  // En la app con cuentas la molestia es un dato de salud: sin autorización no se usa.
  const faltaPermiso = les => les !== 'ninguna' && !SALUD;
  function avisoPermiso(){ const p = el('span'); const a = el('a',null,'Autorizar en mi cuenta'); a.href = 'cuenta.php#salud'; p.append('Para adaptar la rutina a una molestia necesitamos tu autorización: es un dato de salud. ', a, ' (o elige «Ninguna»).'); return p; }
  function fixLesNote(r, les){ r.notas = r.notas.map(n => n.replace('el rodilla','la rodilla').replace('el hombro','el hombro')); return r; }

  function renderRoutine(r){
    const out = $('#genOut'); out.replaceChildren();
    const meta = el('div','panel gen-meta');
    const t = el('h3',null,String(r.nombre||'Rutina')); t.style.fontSize='26px';
    meta.append(el('div','eyebrow','Rutina generada'), t, el('p','mut',String(r.resumen||'')));
    const actions = el('div','cta'); actions.style.marginTop='6px';
    const copy = el('button','btn','Copiar rutina'); copy.type='button';
    copy.addEventListener('click', async () => { const txt = toText(r); try { await navigator.clipboard.writeText(txt); copy.textContent='Copiada'; } catch(e) { copy.textContent='No se pudo copiar'; } setTimeout(()=>copy.textContent='Copiar rutina',1800); });
    const use = el('button','btn gold','Usar como mi plan'); use.type='button'; use.addEventListener('click', () => adoptRoutine(r, use));
    actions.append(use, copy); meta.append(actions); out.append(meta);
    // volumen semanal por músculo de la rutina generada
    const lv = VOL_RANGE[r.nivel] ? r.nivel : (VOL_RANGE[G.nivel] ? G.nivel : 'intermedio'), [lo, hi] = VOL_RANGE[lv], vol = {}, freq = {};
    (r.dias||[]).forEach((d, di) => (d.ejercicios||[]).forEach(x => groupsOf(x.musculo||'').forEach(g => { vol[g] = (vol[g]||0) + (parseInt(x.series,10)||0); (freq[g] = freq[g] || new Set()).add(di); })));
    const gk = Object.keys(vol).sort((a, b) => vol[b] - vol[a]);
    if (gk.length) {
      const vb = el('div','panel gen-vol'); vb.append(el('div','eyebrow','Series por músculo y semana'), el('p','mut','Referencia para nivel '+lv+': '+lo+'–'+hi+' series. La banda marca ese rango.'));
      const ul = el('ul','mbars');
      gk.forEach(g => { const top = Math.max(vol[g], 24), li = el('li'), bar = el('span','mb-bar'); bar.setAttribute('aria-hidden','true'); const rg = el('b'); rg.style.left = (lo/top*100)+'%'; rg.style.width = ((hi-lo)/top*100)+'%'; const f = el('i'); f.style.width = (vol[g]/top*100)+'%'; bar.append(rg, f);
        const fq = freq[g].size; li.append(el('span','mb-l',MUS_LABEL[g]), el('span','mb-v',vol[g]+' series · '+fq+(fq === 1 ? ' día' : ' días')), bar);
        if (vol[g] < lo && g !== 'abs' && g !== 'trapecio') li.append(el('small',null,'Volumen de mantenimiento')); else if (vol[g] > 24) li.append(el('small',null,'Mucho volumen: vigila la recuperación'));
        ul.append(li); });
      vb.append(ul); out.append(vb);
    }
    (r.dias||[]).forEach((d, i) => {
      const box = el('div','panel gday'); const h = el('h3',null,'Día '+(i+1)+' · '+String(d.nombre||'')); box.append(h);
      const ns = (d.ejercicios||[]).reduce((a, x) => a + (parseInt(x.series,10)||0), 0); box.append(el('p','gday-meta',(d.ejercicios||[]).length+' ejercicios · '+ns+' series · unos '+(15 + Math.round(ns*3.2))+' min'));
      const wrap = el('div','tbl'); wrap.tabIndex = 0; wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Ejercicios de '+(d.nombre||'este día')); const tb = el('table'); const hr = el('tr'); ['#','Ejercicio','Músculo','Series × reps','RIR','Tempo','Descanso'].forEach(x => hr.append(el('th',null,x))); tb.append(hr);
      (d.ejercicios||[]).forEach((x, k) => { const tr = el('tr'); tr.append(el('td','num',String(k+1)));
        const c = el('td','ex-c'); const nb = el('b',null,String(x.nombre||'')); if (x.mejora) nb.append(el('span','chip gold vtag','Mejora')); c.append(nb, el('small',null,String(x.tecnica||'')), el('small',null,'Alternativa: '+String(x.alternativa||''))); tr.append(c);
        tr.append(el('td',null,String(x.musculo||'')), el('td','num',String(x.series||'')+' × '+String(x.reps||'')), el('td','num',String(x.rir||'')), el('td','num',String(x.tempo||'')), el('td',null,String(x.descanso||''))); tb.append(tr); });
      wrap.append(tb); box.append(wrap);
      if (d.finisher) { const f = el('div','fin'); f.style.marginTop='12px'; f.append(el('b',null,'Finisher'), document.createTextNode(String(d.finisher))); box.append(f); }
      out.append(box);
    });
    if (r.notas && r.notas.length) { const n = el('div','panel gen-meta'); n.append(el('div','eyebrow','Notas del coach')); const ul = el('ul'); ul.style.cssText='margin:0;padding-left:18px;font-size:14px;color:var(--fg2);display:flex;flex-direction:column;gap:4px'; r.notas.forEach(x => ul.append(el('li',null,String(x)))); n.append(ul); out.append(n); }
  }
  function toText(r){ let s = r.nombre+'\n'+(r.resumen||'')+'\n'; (r.dias||[]).forEach((d,i)=>{ s += '\nDía '+(i+1)+' · '+d.nombre+'\n'; (d.ejercicios||[]).forEach((x,k)=>{ s += (k+1)+'. '+x.nombre+' ('+x.musculo+') '+x.series+'×'+x.reps+' · RIR '+x.rir+' · Tempo '+x.tempo+' · '+x.descanso+'\n   '+x.tecnica+' | Alt: '+x.alternativa+'\n'; }); if (d.finisher) s += 'Finisher: '+d.finisher+'\n'; }); (r.notas||[]).forEach(n=> s+='\n- '+n); return s; }

  function opts(){ return { dias: G.dias, nivel: G.nivel, prio: $('#gPrio').value, les: $('#gLes').value, meta: $('#gMeta').value, weak: G.weak || [] }; }
  document.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.k;
    const sync = () => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(G[k])===b.dataset.v)));
    seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G[k] = k==='dias' ? parseInt(b.dataset.v) : b.dataset.v; sync(); });
    sync();
  });
  $('#genForm').addEventListener('submit', e => { e.preventDefault(); const o = opts(); if (faltaPermiso(o.les)) { $('#genOut').replaceChildren(); $('#genStatus').className='status err'; $('#genStatus').replaceChildren(avisoPermiso()); return; } const r = localRoutine(o); r.notas = r.notas.map(n => n.replace('el rodilla','la rodilla')); renderRoutine(r); $('#genStatus').className='status'; $('#genStatus').textContent = 'Rutina generada con las reglas del método.'; });


  // ---------- cuestionario ----------
  const QZ = [
    { id:'anios', t:'¿Cuánto llevas entrenando con pesas de forma constante?', h:'Cuenta solo el tiempo que entrenaste con regularidad.', o:[['0','Menos de 1 año','Estás aprendiendo los patrones'],['1','De 1 a 3 años','Ya dominas lo básico'],['3','Más de 3 años','Años de constancia']] },
    { id:'prog', t:'¿Cómo va tu progreso de cargas en los ejercicios principales?', h:'Press, sentadilla, remo… los que más pesan.', o:[['0','Subo peso o reps casi cada semana','Progreso rápido'],['1','Subo cada 2–4 semanas','Progreso moderado'],['2','Llevo meses estancado','Necesitas más estímulo']] },
    { id:'meta', t:'¿Cuál es tu objetivo principal?', h:'Define cómo se arma toda la rutina.', o:[['bajar','Bajar de peso y marcar','Cargas altas, descansos cortos y cardio'],['masa','Ganar masa muscular','Volumen y progresión de cargas'],['classic','Classic Physique','Proporción: hombros, cintura y piernas'],['mens',"Men's Physique",'Torso en V; piernas a mantenimiento']] },
    { id:'dias', t:'¿Cuántos días por semana puedes entrenar?', h:'Elige los que de verdad vas a cumplir.', o:[['3','3 días','Full body'],['4','4 días','Torso / pierna'],['5','5 días','Empuje, tirón, pierna'],['6','6 días','Empuje / tirón / pierna ×2']] },
    { id:'weak', multi:true, t:'¿Qué puntos quieres mejorar?', h:'Elige hasta 3. Cada uno recibe un ejercicio extra; el primero es tu prioridad.', o:[['pecho','Pecho',''],['espalda','Espalda',''],['hombro','Hombros',''],['brazos','Brazos',''],['cuadriceps','Cuádriceps',''],['femoral','Femoral y glúteo',''],['pantorrilla','Pantorrillas',''],['abs','Abdomen','']] },
    { id:'les', t:'¿Tienes alguna molestia?', h:'Cambiamos los ejercicios que cargan esa zona.', o:[['ninguna','Ninguna',''],['rodilla','Rodilla',''],['hombro','Hombro',''],['lumbar','Zona lumbar','']] }
  ];
  const WEAK_TIP = {
    pecho:'Press inclinado con pausa en el estiramiento; pecho superior primero en la sesión.',
    espalda:'Dorsal con jalones y pullover; remos con pausa de 1 s y codos hacia la cadera.',
    hombro:'Laterales dos veces por semana con series cercanas al fallo; deltoides posterior con reps altas.',
    brazos:'Bíceps estirado (inclinado) y tríceps de cabeza larga sobre la cabeza.',
    cuadriceps:'Extensión y prensa con pies bajos; baja profundo y controla 3 s.',
    femoral:'Curl femoral y rumano con bajada lenta; hip thrust con pausa arriba.',
    pantorrilla:'Pausa de 2 s en el estiramiento; entrénalas con descansos cortos.',
    abs:'Crunch en polea y elevaciones de piernas; sin cargar oblicuos.'
  };
  const Z = { step: 0, ans: {} };
  function profile(){
    const a = Z.ans, score = (parseInt(a.anios)||0) + (parseInt(a.prog)||0);
    const nivel = a.anios === '0' ? 'principiante' : score >= 4 ? 'avanzado' : 'intermedio';
    return { nivel, meta: a.meta || 'masa', dias: parseInt(a.dias) || 4, weak: a.weak || [], les: a.les || 'ninguna' };
  }
  const NIVEL_WHY = {
    principiante:'Llevas menos de un año: te conviene técnica, progresión simple y sin finishers hasta la semana 3.',
    intermedio:'Ya dominas lo básico y aún progresas: te corresponde más volumen y los finishers FST-7 desde la semana 2.',
    avanzado:'Muchos años y poco margen de progreso: necesitas más volumen, técnicas de intensidad y variantes cada pocas semanas.'
  };
  function renderQuiz(){
    const box = $('#quiz'); box.replaceChildren();
    if (Z.step >= QZ.length) return renderProfile(box);
    const q = QZ[Z.step], cur = Z.ans[q.id];
    const bar = el('div','qbar'); const fill = el('i'); fill.style.width = (Z.step/QZ.length*100)+'%'; bar.append(fill);
    box.append(el('div','eyebrow','Pregunta '+(Z.step+1)+' de '+QZ.length), bar, el('h3','qt',q.t), el('p','mut qh',q.h));
    const grid = el('div','qopts'); grid.setAttribute('role','group'); grid.setAttribute('aria-label',q.t);
    q.o.forEach(([v, l, d]) => {
      const b = el('button','opt'); b.type='button';
      const on = q.multi ? (cur||[]).includes(v) : cur === v; b.setAttribute('aria-pressed', String(on));
      b.append(el('b',null,l)); if (d) b.append(el('small',null,d));
      b.addEventListener('click', () => {
        if (q.multi) { const arr = (Z.ans[q.id] = Z.ans[q.id] || []); const i = arr.indexOf(v); if (i >= 0) arr.splice(i,1); else if (arr.length < 3) arr.push(v); }
        else Z.ans[q.id] = v;
        renderQuiz();
      });
      grid.append(b);
    });
    box.append(grid);
    const nav = el('div','qnav');
    const back = el('button','btn','Atrás'); back.type='button'; back.disabled = Z.step === 0; back.addEventListener('click', () => { Z.step--; renderQuiz(); });
    const next = el('button','btn gold', Z.step === QZ.length-1 ? 'Ver mi perfil' : 'Siguiente'); next.type='button';
    next.disabled = !q.multi && !Z.ans[q.id];
    next.addEventListener('click', () => { Z.step++; renderQuiz(); try { $('#quiz').scrollIntoView({block:'nearest'}); } catch(e){} });
    nav.append(back, next); box.append(nav);
  }
  function renderProfile(box){
    const p = profile(), M = META[p.meta];
    box.append(el('div','eyebrow','Tu perfil'));
    const h = el('h3','qt',p.nivel.charAt(0).toUpperCase()+p.nivel.slice(1)+' · '+M.label+' · '+p.dias+' días'); box.append(h);
    const [vlo, vhi] = VOL_RANGE[p.nivel], prio = profPrio(p);
    const SPLIT_N = { 3:'Cuerpo completo, 3 sesiones', 4:'Torso y pierna, 2 veces cada uno', 5:'Empuje, tirón, pierna, torso y pierna', 6:'Empuje, tirón y pierna, 2 veces' };
    const fig = el('dl','pplan');
    [['Series por músculo', vlo+'–'+vhi+' por semana'+(p.nivel !== 'principiante' ? ' (hasta 24 en '+PRIO_LABEL[prio]+')' : '')], ['Esfuerzo', p.nivel === 'principiante' ? 'RIR 2–3 casi siempre' : 'RIR 2–3 la semana 1, luego RIR 1–2'], ['Reparto', SPLIT_N[p.dias]], ['Prioridad', PRIO_LABEL[prio].charAt(0).toUpperCase()+PRIO_LABEL[prio].slice(1)+', primero en sus sesiones']].forEach(([a, b]) => { const d = el('div'); d.append(el('dt',null,a), el('dd',null,b)); fig.append(d); });
    box.append(fig);
    const cards = el('div','pcards');
    const c1 = el('div','pcard'); c1.append(el('b',null,'Tu nivel'), el('p',null,NIVEL_WHY[p.nivel]));
    const c2 = el('div','pcard'); c2.append(el('b',null,'Tu estrategia: '+M.label), el('p',null,M.t));
    const ul = el('ul'); M.notas.slice(0,3).forEach(n => ul.append(el('li',null,n))); c2.append(ul);
    const c3 = el('div','pcard'); c3.append(el('b',null,'Puntos a mejorar'));
    if (!p.weak.length) c3.append(el('p',null,'No marcaste ninguno: el volumen se reparte parejo.'));
    else { const u3 = el('ul'); p.weak.forEach((k,i) => { const li = el('li'); li.append(el('strong',null,WEAK_LABEL[k]+(i===0 && k!=='pantorrilla' && k!=='abs' ? ' (prioridad)' : '')+': '), document.createTextNode(WEAK_TIP[k])); u3.append(li); }); c3.append(u3); }
    cards.append(c1,c2,c3); box.append(cards);
    const st = el('div','psteps'); st.append(el('b',null,'Tu primera semana, paso a paso'));
    const ol = el('ol');
    [p.nivel === 'principiante' ? 'Aprende la técnica: elige pesos con los que te sobren 2–3 repeticiones y graba de lado tu serie más pesada.' : 'Encuentra tus pesos de trabajo: deja 2–3 repeticiones en reserva y anota kilos y repeticiones de cada serie.',
     'Entrena los '+p.dias+' días en orden. Si fallas uno, sigue con el siguiente; no acumules dos sesiones el mismo día.',
     p.meta === 'bajar' ? 'Ajusta la dieta: calcula tu déficit en Herramientas y pésate 3–4 mañanas por semana.' : 'Calcula tus calorías y tu proteína en Herramientas y pésate una vez por semana en ayunas.',
     p.les !== 'ninguna' ? 'Vigila tu molestia: si pasa de 3 sobre 10, usa la alternativa del ejercicio desde "Ajustar".' : 'La semana 2 la app te sugerirá el peso de cada serie a partir de lo que anotes.'].forEach(x => ol.append(el('li',null,x)));
    st.append(ol); box.append(st);
    const nav = el('div','qnav');
    const redo = el('button','btn','Repetir cuestionario'); redo.type='button'; redo.addEventListener('click', () => { Z.step = 0; Z.ans = {}; renderQuiz(); });
    const go = el('button','btn gold','Generar mi rutina y llevarla a mi plan'); go.type='button'; go.id='qGo'; go.addEventListener('click', () => applyProfile(p));
    nav.append(redo, go); box.append(nav);
  }
  function toPlanDay(d, i, r){
    const ex = (d.ejercicios||[]).map(x => [String(x.nombre), String(x.musculo), Math.max(1, Math.min(10, parseInt(x.series,10)||3)), String(x.reps), String(x.rir), String(x.tempo), String(x.descanso), String(x.tecnica||''), String(x.alternativa||'—'), x.mejora ? 1 : 0, x.tech || '']);
    const first = ex[0] ? ex[0][0].toLowerCase() : 'el primer ejercicio';
    const grp = []; ex.forEach(x => { const m = x[1].toLowerCase(); MUS_KEYS.forEach(([k,g]) => { if (m.includes(k) && !grp.includes(g)) grp.push(g); }); });
    const WU = { pecho:'Aperturas con banda y 2×10 flexiones lentas', hombro:'Rotaciones externas con banda 2×15 y face pull ligero', dorsal:'Jalón ligero 2×12 con retracción de escápulas', trapecio:'Encogimientos sin peso y retracciones escapulares', biceps:'Curl ligero 1×15', triceps:'Extensión ligera de tríceps 1×15', cuadriceps:'Sentadilla con peso corporal 2×12 y movilidad de cadera', femoral:'Buenos días con barra vacía 2×12', gluteo:'Puente de glúteo 2×15', pantorrilla:'Elevaciones de talón 2×15', abs:'Plancha 2×30 s' };
    const wu = ['5 min de cardio suave'].concat(grp.slice(0,3).map(g => WU[g]).filter(Boolean), ['Aproximación a '+first+': 40 %×10 · 60 %×6 · 80 %×3']);
    return { n:i+1, t:String(d.nombre||'Día '+(i+1)), s:grp.slice(0,4).map(g => MUS_LABEL[g]).join(' · '), dur:'≈ '+(15 + Math.round(ex.reduce((a,x) => a + x[2], 0)*3.2))+' min', p: d.prioridad === undefined ? i===0 : !!d.prioridad,
      obj:'Hoy trabajas '+grp.map(g => MUS_LABEL[g].toLowerCase()).join(', ')+'. Anota peso y reps y busca superar tus marcas de la semana anterior.',
      wu,
      k:[ex[0] ? ex[0][7] : 'Controla la bajada y anota cada serie.','Anota peso y reps y supéralos cada semana.','Deja entre 1 y 3 repeticiones en reserva según la semana.'],
      fr:'La constancia gana a la motivación.', fin:String(d.finisher||''), ex };
  }
  function adoptRoutine(r, btn){
    const hasData = Object.values(S.prog).some(w => w && Object.keys(w).length);
    if (hasData && btn && btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Esto reemplaza tu registro actual. Pulsa otra vez para confirmar'; return; }
    S.prog = {}; S.over = {}; S.week = 1; S.day = 1;
    setPlan({ salud: r.salud || undefined, nombre: String(r.nombre||'Rutina'), nivel: VOL_RANGE[r.nivel] ? r.nivel : (VOL_RANGE[G.nivel] ? G.nivel : 'intermedio'), dias: (r.dias||[]).map((d,i) => toPlanDay(d,i,r)) });
    persistAllClear(); renderAll();
    $('#plan').scrollIntoView({behavior:'smooth', block:'start'});
  }
  const PRIO_LABEL = { pecho:'pecho', espalda:'espalda', hombro:'hombros', cuadriceps:'cuádriceps', femoral:'femoral y glúteo', brazos:'brazos' };
  function profPrio(p){ return p.weak.find(k => PRIO_LABEL[k]) || ({classic:'hombro', mens:'hombro', bajar:'cuadriceps', masa:'pecho'})[p.meta]; }
  function applyProfile(p){
    if (faltaPermiso(p.les)) { const box = $('#quiz'); let m = box.querySelector('.sin-permiso'); if (!m) { m = el('p','status err sin-permiso'); m.setAttribute('role','alert'); box.append(m); } m.replaceChildren(avisoPermiso()); return; }
    G.dias = p.dias; G.nivel = p.nivel; G.weak = p.weak.slice();
    const first = profPrio(p);
    $('#gPrio').value = first; $('#gLes').value = p.les; $('#gMeta').value = p.meta;
    document.querySelectorAll('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(G[seg.dataset.k])===b.dataset.v))));
    const r = localRoutine(opts()); r.notas = r.notas.map(n => n.replace('el rodilla','la rodilla'));
    renderRoutine(r); adoptRoutine(r, document.getElementById('qGo'));
  }
  renderQuiz();

  // ---------- siguiente sesión ----------
  function renderNext(){
    const box = $('#nextUp'); if (!box) return; box.replaceChildren();
    const w = S.week; let nd = null;
    for (const d of PLAN) { const s = dayStats(w, d.n); if (s.tot && s.done < s.tot) { nd = d; break; } }
    const ws = weekStats(w), left = el('div'), right = el('div','cta');
    if (nd) {
      const s = dayStats(w, nd.n), exs = exFor(w, nd);
      left.append(el('div','eyebrow','Siguiente sesión · semana '+w), el('h3',null,'D'+nd.n+' · '+nd.t));
      const m = el('div','nx-meta'); [exs.length+' ejercicios', (s.tot-s.done)+' series por hacer', nd.dur, ws.days+'/'+PLAN.length+' días listos'].forEach(x => m.append(el('span','chip',x))); left.append(m);
      const go = el('button','btn gold','Empezar'); go.type='button'; go.addEventListener('click', () => { S.day = nd.n; persistState(); renderDays(); renderSession(); const h = $('#sessHead'); if (h) h.scrollIntoView({behavior:'smooth', block:'start'}); });
      right.append(go);
    } else {
      left.append(el('div','eyebrow','Semana '+w), el('h3',null,'Semana completa'), el('p','mut', fmt(ws.vol)+' kg movidos en '+ws.days+' días. Descansa, come bien y prepara la siguiente.'));
      if (w < 6) { const go = el('button','btn gold','Ir a la semana '+(w+1)); go.type='button'; go.addEventListener('click', () => { S.week = w+1; S.day = 1; persistState(); renderAll(); }); right.append(go); }
    }
    box.append(left, right);
  }

  // ---------- herramientas ----------
  const TOOLS = [['peso','Peso y medidas'],['kcal','Calorías y proteína'],['rm','1RM y cargas'],['disc','Discos y calentamiento']];
  let toolTab = 'peso';
  const nm = v => { const n = parseFloat(String(v).replace(',','.')); return isFinite(n) ? n : NaN; };
  const r1 = n => Math.round(n*10)/10;
  function tfield(lab, id, ph, val){ const l = el('label','tf'); l.append(el('span',null,lab)); const i = el('input'); i.id = id; i.placeholder = ph || ''; i.inputMode = 'decimal'; if (val != null && val !== '') i.value = val; l.append(i); return l; }
  function tselect(lab, id, opts, val){ const l = el('label','tf'); l.append(el('span',null,lab)); const s = el('select'); s.id = id; opts.forEach(([v,t]) => { const o = el('option',null,t); o.value = v; if (val != null && String(val) === String(v)) o.selected = true; s.append(o); }); l.append(s); return l; }
  function kbox(v, l){ const b = el('div','kbox'); b.append(el('b',null,v), el('span',null,l)); return b; }
  // Formulario de calculadora: calcula al enviar y, después, en cada cambio
  function tcalc(box, fields, label, onCalc){
    const f = el('form','tcalc'); f.noValidate = true; const g = el('div','tform'); fields.forEach(x => g.append(x));
    const go = el('button','btn gold',label); go.type = 'submit'; f.append(g, go);
    f.addEventListener('submit', e => { e.preventDefault(); f.dataset.done = '1'; onCalc(); });
    f.addEventListener('change', () => { if (f.dataset.done) onCalc(); });
    box.append(f); return f;
  }
  function renderTools(){
    const tabs = $('#toolTabs'); if (!tabs) return; tabs.replaceChildren();
    const box = $('#toolBody'); box.setAttribute('role','tabpanel'); box.setAttribute('aria-labelledby','tt-'+toolTab);
    TOOLS.forEach(([k,l], n) => {
      const b = el('button','tab',l); b.type='button'; b.id = 'tt-'+k; b.setAttribute('role','tab'); b.setAttribute('aria-controls','toolBody'); b.setAttribute('aria-selected', String(k===toolTab)); b.tabIndex = k===toolTab ? 0 : -1;
      b.addEventListener('click', () => { toolTab = k; renderTools(); });
      b.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); toolTab = TOOLS[(n + d + TOOLS.length) % TOOLS.length][0]; renderTools(); const nb = $('#tt-'+toolTab); if (nb) nb.focus(); });
      tabs.append(b);
    });
    box.replaceChildren();
    if (toolTab==='peso') toolPeso(box); else if (toolTab==='kcal') toolKcal(box); else if (toolTab==='rm') toolRm(box); else toolDisc(box);
  }
  function bodyChart(rows){
    const pts = rows.slice(-20), ns = 'http://www.w3.org/2000/svg', W = 560, H = 160, p = 28;
    const min = Math.min(...pts.map(x => x.kg)) - 1, max = Math.max(...pts.map(x => x.kg)) + 1;
    const X = i => pts.length < 2 ? W/2 : p + i*(W-2*p)/(pts.length-1), Y = v => H-p - (v-min)/(max-min)*(H-2*p);
    const svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 '+W+' '+H); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Peso corporal: '+pts.map(x => x.d+' '+x.kg+' kg').join(', ')); svg.style.cssText = 'width:100%;height:auto;max-width:640px';
    const mk = (tag, a) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); return n; };
    svg.append(mk('polyline',{points:pts.map((x,i) => X(i)+','+Y(x.kg)).join(' '), fill:'none', stroke:'var(--fg)', 'stroke-width':2.5, 'stroke-linejoin':'round'}));
    pts.forEach((x,i) => svg.append(mk('circle',{cx:X(i), cy:Y(x.kg), r:4, fill:'var(--fg)'})));
    [[0,pts[0]],[pts.length-1,pts[pts.length-1]]].forEach(([i,x]) => { const tx = mk('text',{x:X(i), y:Y(x.kg)-10, 'text-anchor': i===0 ? 'start' : 'end', 'font-size':12, fill:'var(--fg)', 'font-family':'Geist, sans-serif'}); tx.textContent = x.kg+' kg'; svg.append(tx); });
    return svg;
  }
  function toolPeso(box){
    if (!SALUD) {
      const n = window.FORJA_MEDIDAS || 0, a = el('a','btn gold','Autorizar en mi cuenta'); a.href = 'cuenta.php#salud'; a.style.alignSelf = 'flex-start';
      box.append(el('p','tnote','Para guardar tu peso y medidas necesitamos tu autorización: son datos de salud.'));
      if (n) box.append(el('p','tnote','Tienes '+n+(n === 1 ? ' medición guardada' : ' mediciones guardadas')+'. No se muestran hasta que autorices; también puedes borrarlas desde tu cuenta.'));
      box.append(a); return;
    }
    const f = el('div','tform');
    f.append(tfield('Peso (kg)','bw','78,5'), tfield('Cintura (cm)','bc','82'), tfield('Pecho (cm)','bp','104'), tfield('Brazo (cm)','bb','38'), tfield('Muslo (cm)','bm','60'));
    const go = el('button','btn gold','Guardar medición'); go.type='button'; go.style.alignSelf = 'flex-start';
    const msg = el('p','tnote'); msg.setAttribute('role','status');
    go.addEventListener('click', () => {
      const kg = nm($('#bw').value);
      if (!(kg >= 30 && kg <= 300)) { msg.textContent = 'Escribe tu peso entre 30 y 300 kg.'; return; }
      const row = { d: new Date().toISOString().slice(0,10), kg: r1(kg) };
      [['bc','c'],['bp','p'],['bb','b'],['bm','m']].forEach(([id,k]) => { const v = nm($('#'+id).value); if (v >= 10 && v <= 250) row[k] = r1(v); });
      S.body = S.body.filter(x => x.d !== row.d).concat(row).slice(-150); persistPlan(); renderTools();
    });
    box.append(f, go, msg);
    if (!S.body.length) { box.append(el('p','tnote','Aún no hay mediciones. Pésate en ayunas una vez por semana y mide siempre en el mismo punto: así los cambios son reales.')); return; }
    const first = S.body[0], last = S.body[S.body.length-1], dif = r1(last.kg - first.kg);
    const k = el('div','kpis4'); k.append(kbox(fmtKg(last.kg)+' kg','Peso actual'), kbox((dif>0?'+':dif<0?'−':'')+fmtKg(Math.abs(dif))+' kg','Desde el inicio ('+first.d+')'));
    const ago = S.body.filter(x => (Date.parse(last.d) - Date.parse(x.d))/86400000 >= 13).pop();
    if (ago) { const days = (Date.parse(last.d) - Date.parse(ago.d))/86400000, rate = (last.kg - ago.kg)/days*7; k.append(kbox((rate>0?'+':rate<0?'−':'')+fmtKg(Math.abs(rate))+' kg','Ritmo por semana ('+Math.round(days)+' días)')); }
    const wc = S.body.filter(x => x.c != null); if (wc.length > 1) { const dc = r1(wc[wc.length-1].c - wc[0].c); k.append(kbox((dc>0?'+':dc<0?'−':'')+fmtKg(Math.abs(dc))+' cm','Cintura desde el inicio')); }
    k.append(kbox(String(S.body.length),'Mediciones')); box.append(k);
    if (ago) { const rate = (last.kg - ago.kg)/((Date.parse(last.d) - Date.parse(ago.d))/86400000)*7, pct = rate/last.kg*100; box.append(el('p','tnote', pct > 0.6 ? 'Subes más de 0,5 % por semana: probablemente parte es grasa. Si buscas masa limpia, quita 150 kcal.' : pct > 0.2 ? 'Ritmo de volumen limpio (0,25–0,5 % por semana). Sigue así.' : pct > -0.2 ? 'Peso estable. Si quieres ganar masa, añade 150 kcal; si quieres definir, quita 200–300.' : pct > -1 ? 'Ritmo de definición sostenible. Vigila que tus cargas no bajen.' : 'Bajas más de 1 % por semana: arriesgas perder músculo. Sube 150–200 kcal.')); }
    if (S.body.length > 1) box.append(bodyChart(S.body));
    const w = el('div','twrap'), tb = el('table','mtbl'), hr = el('tr'); ['Fecha','Peso','Cintura','Pecho','Brazo','Muslo'].forEach(h => hr.append(el('th',null,h))); tb.append(hr);
    S.body.slice(-8).reverse().forEach(x => { const tr = el('tr'); [x.d, x.kg, x.c, x.p, x.b, x.m].forEach(v => tr.append(el('td',null, v == null ? '—' : String(v)))); tb.append(tr); });
    w.append(tb); box.append(w);
    const del = el('button','link','Borrar la última medición'); del.type='button'; del.style.alignSelf='flex-start'; del.addEventListener('click', () => { S.body = S.body.slice(0,-1); persistPlan(); renderTools(); }); box.append(del);
  }
  function toolKcal(box){
    const lastKg = S.body.length ? String(S.body[S.body.length-1].kg).replace('.',',') : '';
    const out = el('div','tout'); out.setAttribute('aria-live','polite');
    tcalc(box, [tselect('Sexo','kx',[['h','Hombre'],['m','Mujer']]), tfield('Edad','ke','28'), tfield('Peso (kg)','kw','78', lastKg), tfield('Estatura (cm)','kh','175'),
      tselect('Actividad','ka',[['1.375','Ligera (1–3 días de pesas)'],['1.55','Moderada (3–5 días)'],['1.725','Alta (6 días o trabajo físico)']], '1.55'),
      tselect('Objetivo','kg',[['masa','Ganar masa (+300 kcal)'],['mant','Mantener'],['bajar','Bajar grasa (−450 kcal)']])], 'Calcular', () => {
      out.replaceChildren();
      const age = nm($('#ke').value), kg = nm($('#kw').value), cm = nm($('#kh').value);
      if (!(age >= 14 && age <= 90 && kg >= 30 && kg <= 300 && cm >= 120 && cm <= 230)) { out.append(el('p','tnote','Revisa los datos: edad 14–90, peso 30–300 kg y estatura 120–230 cm.')); return; }
      const bmr = 10*kg + 6.25*cm - 5*age + ($('#kx').value === 'h' ? 5 : -161), tdee = bmr * parseFloat($('#ka').value), goal = $('#kg').value;
      const kcal = Math.round((tdee + (goal==='masa' ? 300 : goal==='bajar' ? -450 : 0))/10)*10;
      const prot = Math.round(kg*(goal==='bajar' ? 2.2 : 2)), fat = Math.round(kg*0.9), carb = Math.max(0, Math.round((kcal - prot*4 - fat*9)/4));
      const k = el('div','kpis4'); k.append(kbox(fmt(kcal),'Kcal al día'), kbox(prot+' g','Proteína'), kbox(carb+' g','Carbohidratos'), kbox(fat+' g','Grasas')); out.append(k);
      const per = Math.round(prot/4/5)*5, water = r1(kg*0.035 + 0.5).toString().replace('.',','), wkc = goal==='masa' ? '+'+fmtKg(kg*0.0025)+' a +'+fmtKg(kg*0.005)+' kg' : goal==='bajar' ? '−'+fmtKg(kg*0.005)+' a −'+fmtKg(kg*0.0075)+' kg' : 'estable (±0,3 kg)';
      const ul = el('ul','tlist');
      [['Proteína por comida', '4 comidas de unos '+per+' g (por ejemplo 150 g de pollo, 5 claras y 1 huevo, o un batido y un yogur griego)'],
       ['Agua', 'unos '+water+' litros al día, más si sudas mucho'],
       ['Cambio de peso esperado', wkc+' por semana. Pésate en ayunas 3–4 veces y usa la media'],
       ['Mantenimiento estimado', fmt(Math.round(tdee/10)*10)+' kcal: tu referencia si el peso no se mueve como esperas']].forEach(([a, b]) => { const li = el('li'); li.append(el('b',null,a+': '), document.createTextNode(b)); ul.append(li); });
      out.append(ul, el('p','tnote','Estimación con la fórmula Mifflin-St Jeor. Si en 2–3 semanas tu peso no cambia como esperas, ajusta 150 kcal. Esto no sustituye a un nutricionista.'));
    });
    box.append(out);
  }
  // 1RM: media de Epley y Brzycki (más fiable hasta 10–12 reps)
  const rmEst = (w, r) => r === 1 ? w : (w*(1 + r/30) + w*36/(37 - r))/2;
  const roundLoad = x => x >= 40 ? Math.round(x/2.5)*2.5 : Math.round(x/1.25)*1.25;
  function toolRm(box){
    const best = bestSets().filter(b => b.r <= 15);
    const out = el('div','tout'); out.setAttribute('aria-live','polite');
    if (best.length) {
      const l = el('label','tf tf-wide'); l.append(el('span',null,'Rellenar con una serie de tu registro'));
      const s = el('select'); s.id = 'rmPick'; const o0 = el('option',null,'Elige un ejercicio…'); o0.value = ''; s.append(o0);
      best.forEach((b, n) => { const o = el('option',null,b.name+' · '+fmtKg(b.kg)+' kg × '+b.r); o.value = String(n); s.append(o); });
      s.addEventListener('change', () => { const b = best[+s.value]; if (!b) return; $('#rw').value = fmtKg(b.kg); $('#rr').value = b.r; f.dataset.done = '1'; calc(); });
      l.append(s); box.append(l);
    }
    const calc = () => {
      out.replaceChildren();
      const w = nm($('#rw').value), r = Math.round(nm($('#rr').value));
      if (!(w > 0 && w <= 600 && r >= 1 && r <= 15)) { out.append(el('p','tnote','Escribe un peso válido y entre 1 y 15 repeticiones. Con más de 12 la estimación pierde precisión.')); return; }
      const rm = rmEst(w, r), tr = Math.round(nm($('#rt').value)), tir = parseInt($('#rir').value, 10);
      const k = el('div','kpis4'); k.append(kbox(fmtKg(r1(rm))+' kg','1RM estimado'));
      if (tr >= 1 && tr <= 20) { const kg = roundLoad(rm/(1 + (tr + tir)/30)); k.append(kbox(fmtKg(kg)+' kg', 'Para '+tr+' reps a RIR '+tir)); }
      out.append(k);
      if (r > 12) out.append(el('p','tnote','Con más de 12 repeticiones la estimación es orientativa: tómala como referencia, no como máximo real.'));
      const tb = el('table','mtbl'), cap = el('caption',null,'Cargas por porcentaje del 1RM'); tb.append(cap); const hr = el('tr'); ['% del 1RM','Peso','Reps aprox.','Uso típico'].forEach(h => { const th = el('th',null,h); th.scope = 'col'; hr.append(th); }); tb.append(hr);
      [[90,'3–4','Fuerza; no es el foco de la hipertrofia'],[85,'5–6','Compuestos pesados'],[80,'7–8','Compuestos, rango 6–10'],[75,'9–10','Accesorios'],[70,'11–12','Accesorios y máquinas'],[65,'14–15','Aislamiento'],[60,'16–20','Aislamiento y FST-7']].forEach(([p, reps, u]) => { const tr2 = el('tr'); [p+' %', fmtKg(roundLoad(rm*p/100))+' kg', reps, u].forEach((v, n) => tr2.append(el('td', n < 3 ? 'num' : null, String(v)))); tb.append(tr2); });
      const wrap = el('div','twrap'); wrap.append(tb); out.append(wrap);
    };
    const f = tcalc(box, [tfield('Peso levantado (kg)','rw','80'), tfield('Repeticiones hechas','rr','8'), tfield('Reps que quieres hacer','rt','10', '10'), tselect('A RIR','rir',[['0','0 (fallo)'],['1','1'],['2','2'],['3','3']], '2')], 'Calcular', calc);
    box.append(out, el('p','tnote','Para qué sirve: si hoy hiciste 80 kg × 8 y la semana que viene toca 10 reps a RIR 2, el cálculo te dice con qué peso empezar sin adivinar.'));
  }
  const PLATE_CLS = { 25:'p25', 20:'p20', 15:'p15', 10:'p10', 5:'p5', 2.5:'p2', 1.25:'p1' };
  function platesFor(total, bar, avail){
    let side = (total - bar)/2; const used = [];
    avail.forEach(p => { let n = 0; while (side + 1e-9 >= p) { side -= p; n++; } if (n) used.push([p, n]); });
    return { used, rest: side > 0.01 ? side*2 : 0 };
  }
  function plateViz(used){
    const v = el('div','pviz'); v.setAttribute('aria-hidden','true'); v.append(el('i','pv-bar'));
    used.forEach(([p, n]) => { for (let q = 0; q < n; q++) v.append(el('i','pv-pl '+PLATE_CLS[p], q === 0 && p >= 5 ? String(p).replace('.',',') : '')); });
    v.append(el('i','pv-col')); return v;
  }
  function toolDisc(box){
    const AV = { all:[25,20,15,10,5,2.5,1.25], no25:[20,15,10,5,2.5,1.25], basic:[20,10,5,2.5] };
    const out = el('div','tout'); out.setAttribute('aria-live','polite');
    box.append(el('h3',null,'Discos de cada lado'));
    tcalc(box, [tfield('Peso total en la barra (kg)','pt','100'), tselect('Barra','pb',[['20','Olímpica 20 kg'],['15','Corta 15 kg'],['10','Barra Z 10 kg']]), tselect('Discos del gimnasio','pa',[['all','De 25 a 1,25 kg'],['no25','Sin discos de 25 kg'],['basic','Solo 20, 10, 5 y 2,5 kg']])], 'Ver discos', () => {
      out.replaceChildren();
      const total = nm($('#pt').value), bar = parseFloat($('#pb').value);
      if (!(total >= bar && total <= 600)) { out.append(el('p','tnote','El peso total debe ser igual o mayor que el de la barra ('+bar+' kg).')); return; }
      const r = platesFor(total, bar, AV[$('#pa').value] || AV.all);
      out.append(el('p','pres', r.used.length ? 'Por lado: '+r.used.map(([p, n]) => n+' × '+String(p).replace('.',',')+' kg').join(' + ') : 'Solo la barra.'));
      if (r.used.length) out.append(plateViz(r.used));
      if (r.rest) out.append(el('p','tnote','Con esos discos no llegas exacto: faltan '+fmtKg(r.rest)+' kg. Carga '+fmtKg(total - r.rest)+' kg o usa discos fraccionados.'));
    });
    box.append(out);
    box.append(el('h3',null,'Series de aproximación'), el('p','tnote','Antes del primer ejercicio pesado del día. Calientan la articulación y el patrón sin quitar fuerza a tus series efectivas. No las anotes como series.'));
    const out2 = el('div','tout'); out2.setAttribute('aria-live','polite');
    tcalc(box, [tfield('Peso de trabajo (kg)','wt','100'), tselect('Barra','wb',[['20','Olímpica 20 kg'],['15','Corta 15 kg'],['0','Máquina o mancuernas']])], 'Calcular aproximación', () => {
      out2.replaceChildren();
      const work = nm($('#wt').value), bar = parseFloat($('#wb').value);
      if (!(work > Math.max(bar, 5) && work <= 600)) { out2.append(el('p','tnote','Escribe un peso de trabajo mayor que el de la barra.')); return; }
      const steps = [[0, 10, 'Solo la barra, técnica'], [40, 8, 'Rápido y controlado'], [60, 5, 'Mismo tempo que tu serie'], [80, 3, 'Siente el peso, sin cansarte']];
      if (work >= 100) steps.push([90, 1, 'Una repetición de confianza']);
      const rows = [], seen = new Set();
      steps.forEach(([p, reps, cue]) => { if (p === 0 && !bar) return; let kg = p === 0 ? bar : Math.max(bar, roundLoad(work*p/100)); if (kg >= work || seen.has(kg)) return; seen.add(kg); rows.push([p, kg, reps, cue]); });
      const tb = el('table','mtbl'); tb.append(el('caption',null,'Aproximación para '+fmtKg(work)+' kg')); const hr = el('tr'); ['Serie','Peso','Reps', bar ? 'Discos por lado' : 'Nota'].forEach(h => { const th = el('th',null,h); th.scope = 'col'; hr.append(th); }); tb.append(hr);
      rows.forEach(([p, kg, reps, cue], n) => { const tr = el('tr'); const pl = bar ? platesFor(kg, bar, [25,20,15,10,5,2.5,1.25]).used.map(([a, b]) => b+'×'+String(a).replace('.',',')).join(' + ') || 'Barra sola' : cue;
        [String(n+1), fmtKg(kg)+' kg'+(p ? ' ('+p+' %)' : ''), String(reps), pl].forEach((v, q) => tr.append(el('td', q < 3 ? 'num' : null, v))); tb.append(tr); });
      const wrap = el('div','twrap'); wrap.append(tb); out2.append(wrap, el('p','tnote','Descansa 60–90 s entre aproximaciones y 2–3 min antes de tu primera serie efectiva.'));
    });
    box.append(out2);
  }

  // ---------- tips ----------
  const TIPS = [
    ['Técnica','Controla la bajada en 3 segundos: la fase excéntrica es la que más estímulo de crecimiento genera.'],
    ['Progresión','Anota cada serie. Lo que no se mide no progresa: tu objetivo es superar la semana anterior en peso o reps.'],
    ['Técnica','Haz una pausa de 1 segundo con el músculo estirado. Las posiciones de estiramiento son clave para la hipertrofia.'],
    ['Nutrición','Come 2 g de proteína por kilo de peso, repartidos en 4–5 comidas de 35–50 g.'],
    ['Recuperación','Duerme 7–9 horas. Con menos de 6 horas, quita el finisher de ese día.'],
    ['Esfuerzo','La mayoría de las series van a RIR 1–2. Ir al fallo en todo acumula fatiga sin más crecimiento.'],
    ['Calentamiento','Haz series de aproximación (40 %, 60 %, 80 %) antes del primer ejercicio pesado. No cuentan como series efectivas.'],
    ['Nutrición','En volumen, sube 0,25–0,5 % de tu peso por semana. Si no subes en dos semanas, añade 150 kcal.'],
    ['Técnica','En las elevaciones laterales, sube con el codo, no con la mano, y detente a la altura del hombro.'],
    ['Recuperación','Camina 8–10 mil pasos al día: mejora la recuperación sin quitarle energía a tus piernas.'],
    ['Progresión','Si te estancas dos semanas en un ejercicio, cambia el rango de repeticiones o usa la alternativa.'],
    ['Suplementos','La creatina monohidrato (5 g al día) es el suplemento con más evidencia para ganar fuerza y masa.'],
    ['Técnica','En los presses, retrae y deprime las escápulas antes de bajar el peso. Protege el hombro y carga más el pecho.'],
    ['Descarga','La semana de descarga no es perder el tiempo: es cuando se consolida lo que construiste.'],
    ['Esfuerzo','Descansa lo suficiente en los compuestos (2–3 min). Descansar poco te roba repeticiones de calidad.'],
    ['Mentalidad','Las piernas no crecen en la zona cómoda. Profundidad completa en cada repetición.'],
    ['Series','Cuenta solo las series efectivas: las que terminas a RIR 0–3. Las de calentamiento no suman volumen.'],
    ['Series','Si en la primera serie haces muchas más repeticiones de las previstas, el peso es bajo: súbelo ya, no esperes a la semana siguiente.'],
    ['Series','Entre series, no mires el móvil más allá del temporizador. Descansos largos sin control te enfrían.'],
    ['Series','Graba de lado tu serie más pesada una vez por semana para revisar la técnica.'],
    ['Series','Si una repetición sale con trampa, no la cuentes. Anota solo las limpias.'],
    ['Series','Mantén el mismo tempo en todas las series: si aceleras al final, estás quitando estímulo.'],
    ['Series','Las series de aproximación son pocas y cortas (3–5 reps): calientan sin cansar.'],
    ['Técnica','En los remos, piensa en llevar el codo al bolsillo de atrás: así trabaja el dorsal y no el bíceps.'],
    ['Técnica','En la sentadilla búlgara, el pie de atrás solo apoya: el 90 % del peso va en la pierna de delante.'],
    ['Técnica','En el peso muerto rumano, para cuando sientas el femoral estirado, no cuando toques el suelo.'],
    ['Técnica','En las poleas, colócate de forma que la resistencia sea máxima con el músculo estirado.'],
    ['Progresión','Sube primero las repeticiones hasta el tope del rango en todas las series; después sube el peso.'],
    ['Progresión','Cuando subas el peso, es normal bajar al mínimo del rango. Vuelve a construir desde ahí.'],
    ['Progresión','Usa la misma máquina y los mismos ajustes cada semana para que tus marcas sean comparables.'],
    ['Recuperación','Si un músculo sigue con agujetas fuertes el día que toca entrenarlo, quita una serie de ese músculo.'],
    ['Recuperación','Hidrátate: 35 ml de agua por kilo de peso al día, más en días de calor o de sesión larga.'],
    ['Nutrición','Come carbohidratos 1–3 horas antes de entrenar para rendir más en las últimas series.'],
    ['Nutrición','Una comida con 30–50 g de proteína en las 2 horas después de entrenar ayuda a recuperar.'],
    ['Esfuerzo','Si fallas antes del rango mínimo, baja 5–10 % el peso en la siguiente serie en lugar de seguir fallando.'],
    ['Mentalidad','Llega con un objetivo claro para cada ejercicio: el peso y las repeticiones que vas a intentar superar.']
  ];
  let tipIdx = Math.floor(Date.now()/86400000) % TIPS.length;
  function showTip(){ const [c,t] = TIPS[tipIdx]; $('#tipCat').textContent = 'Consejo del día · '+c; $('#tipTxt').textContent = t; }
  $('#tipNext').addEventListener('click', () => { tipIdx = (tipIdx+1) % TIPS.length; showTip(); });
  const tl = $('#tipList'), tipCats = ['Todos', 'Series', ...new Set(TIPS.map(x => x[0]).filter(c => c !== 'Series'))]; let tipCat = 'Series';
  const tf = el('div','tip-filter'); tf.setAttribute('role','group'); tf.setAttribute('aria-label','Filtrar consejos');
  function drawTips(){ tl.replaceChildren(); tf.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === tipCat))); TIPS.filter(([c]) => tipCat === 'Todos' || c === tipCat).forEach(([c,t]) => { const d = el('div','panel tip'); d.append(el('small',null,c), el('p',null,t)); tl.append(d); }); }
  tipCats.forEach(c => { const b = el('button','chip',c + ' ' + (c === 'Todos' ? TIPS.length : TIPS.filter(x => x[0] === c).length)); b.type = 'button'; b.dataset.c = c; b.addEventListener('click', () => { tipCat = c; drawTips(); }); tf.append(b); });
  tl.before(tf); drawTips();
  showTip();

  // initial example routine so the generator shows what it does
  renderRoutine(Object.assign(localRoutine({dias:5,nivel:'intermedio',prio:'hombro',les:'ninguna'}), {nombre:'Ejemplo · 5 días, prioridad hombros', resumen:'Rutina de ejemplo. Cambia las opciones y pulsa "Generar rutina".'}));

  try { if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {})); } catch(e){}
  function rirRange(r){ const n = (String(r).match(/\d+/g) || ['2']).map(Number); return [Math.min(...n), Math.max(...n)]; }
  function rirBadge(r){
    const [lo, hi] = rirRange(r), s = el('span','rirb'); s.dataset.r = Math.min(4, lo); s.title = 'Repeticiones en reserva: ' + r;
    const pips = el('span','pips'); pips.setAttribute('aria-hidden','true');
    for (let k = 0; k <= 4; k++) { const p = el('i'); p.dataset.r = k; if (k >= lo && k <= hi) p.className = 'on'; pips.append(p); }
    s.append(el('span',null,'RIR '+r), pips); return s;
  }
  const CUES = [
    [/biserie: extensión/i, ['Extensión con pausa de 1 s arriba y pasa al femoral sin descansar.','En el curl sentado inclina el torso hacia delante para estirar más el femoral.','Descansa solo al terminar los dos ejercicios.']],
    [/crunch|elevación de (piernas|rodillas)|abdomen/i, ['Enrolla la columna: acerca las costillas a la pelvis.','Exhala fuerte al contraer y baja en 2–3 s.','Sin impulso: si balanceas, el trabajo lo hacen los flexores de cadera.']],
    [/perfecta|péndulo|hack/i, ['Espalda pegada al respaldo durante todo el recorrido.','Baja hasta el fondo dejando que la rodilla pase la punta del pie.','Sube sin bloquear la rodilla para mantener la tensión.']],
    [/curl femoral/i, ['Pega la cadera al banco; si se levanta, el peso es excesivo.','Baja en 3 s hasta estirar del todo la rodilla.','Apunta los pies ligeramente hacia ti para cargar más el femoral.']],
    [/extensión de cuádriceps/i, ['Ajusta el respaldo para que la rodilla quede alineada con el eje de la máquina.','Pausa 1 s arriba apretando el cuádriceps.','Inclina el torso hacia atrás para estirar más el recto femoral.']],
    [/press militar/i, ['Antebrazos verticales vistos de frente.','Baja hasta la altura de las orejas, sin rebotar.','Aprieta glúteos y abdomen para no arquear la zona lumbar.']],
    [/prensa/i, ['Baja hasta que la cadera empiece a despegarse del respaldo, no más.','Rodillas en la línea de los pies durante todo el recorrido.','No bloquees las rodillas arriba: mantén la tensión.']],
    [/sentadilla búlgara/i, ['Torso un poco inclinado para glúteo, recto para cuádriceps.','La rodilla de delante avanza por encima del pie.','Empieza por la pierna más débil y haz las mismas reps con la otra.']],
    [/sentadilla/i, ['Respira y bloquea el abdomen antes de bajar.','Baja hasta romper el paralelo si tu movilidad lo permite.','Empuja el suelo con todo el pie, sin que se levanten los talones.']],
    [/peso muerto rumano/i, ['Cadera atrás como si cerraras una puerta con el glúteo.','La barra baja pegada a las piernas; para cuando la espalda deje de estar neutra.','Rodillas ligeramente flexionadas y fijas todo el recorrido.']],
    [/hip thrust/i, ['Barbilla al pecho y costillas abajo.','Sube hasta que el torso quede paralelo al suelo y aprieta 1 s.','Tibias verticales en la posición de arriba.']],
    [/fondos/i, ['Torso inclinado hacia delante para cargar el pecho.','Baja hasta notar el estiramiento en el pecho, sin dolor de hombro.','Hombros lejos de las orejas en todo momento.']],
    [/press|convergente/i, ['Retrae y deprime las escápulas antes de sacar el peso.','Codos a 45–60° del torso, no abiertos a 90°.','Baja controlado y pausa 1 s con el pecho estirado.']],
    [/elevaci/i, ['Sube con el codo, no con la mano.','Detente a la altura del hombro; más arriba trabaja el trapecio.','Inclínate un poco hacia delante y no balancees el cuerpo.']],
    [/remo/i, ['Lleva el codo hacia la cadera, no hacia arriba.','Pausa 1 s con la escápula atrás.','Deja que la escápula se adelante al bajar para estirar la espalda.']],
    [/jalón|dominada|pullover/i, ['Inicia bajando los hombros antes de tirar con los brazos.','Lleva los codos hacia los bolsillos.','Estira por completo arriba en cada repetición.']],
    [/face pull|pájaros/i, ['Peso ligero y recorrido completo: es un músculo pequeño.','Codos altos y separa las manos al final.','Pausa 1 s atrás apretando la parte posterior del hombro.']],
    [/aperturas|cruces|peck deck/i, ['Codos ligeramente flexionados y fijos.','Busca el estiramiento abajo sin perder la tensión.','Junta las manos como si abrazaras un árbol.']],
    [/francés|extensión .*tríceps|extensión sobre la cabeza|pushdown/i, ['Codos fijos: solo se mueve el antebrazo.','Extiende del todo y aprieta 1 s.','En las extensiones sobre la cabeza baja hasta estirar bien el tríceps.']],
    [/curl/i, ['Codos pegados al costado, sin balanceo.','Baja hasta estirar el brazo por completo.','Gira el meñique hacia arriba al final para apretar el bíceps.']],
    [/pantorrilla/i, ['Pausa 2 s abajo con el talón estirado.','Sube hasta la punta de los dedos y aprieta.','Sin rebotes: el tendón hace el trabajo si rebotas.']]
  ];
  function cuesFor(name){ for (const [re, c] of CUES) if (re.test(name)) return c; return ['Controla la bajada en 2–3 s.','Recorrido completo en cada repetición.','Si la técnica se rompe, termina la serie.']; }
  function setCue(X, j, w, tk){
    const [lo] = rirRange(X.rir), heavy = parseRest(X.rest) >= 120, last = j === X.n - 1;
    if (isDeload(w)) return 'Semana de descarga: para con 3–4 repeticiones en reserva y concéntrate en la técnica.';
    if (j === 0) return heavy ? 'Primera serie: confirma el peso. Si te sobran más de 3 repeticiones del objetivo, sube 2,5–5 kg en la siguiente.' : 'Primera serie: busca sentir el músculo. Si te sobran más de 3 repeticiones, sube un poco el peso.';
    if (last && tk && TECH[tk]) return 'Última serie: llega a RIR ' + lo + ' con la técnica sugerida: ' + TECH[tk][0] + '. ' + TECH[tk][1] + '.';
    if (last) return 'Última serie: apura hasta RIR ' + lo + '. Anota las repeticiones: es la marca que tienes que superar la semana que viene.';
    return 'Mismo peso que la anterior. Es normal perder 1–2 repeticiones; si pierdes más de 3, descansa 30 s más.';
  }
  // cuántas te quedaban (portada) y tema
  const RIRFIX = ['Si era la última serie de un aislamiento, bien. En un compuesto, baja 5 % la carga en la siguiente serie.','Perfecto para la última serie. Si te pasa en la primera, baja 2,5 kg para llegar a todas las series.','Mantén el peso. Si la semana pasada fue igual, intenta una repetición más.','Si tu objetivo es RIR 1–2, sube 2,5–5 kg o haz 2 repeticiones más.','Sube 5–10 % de peso ya, en la siguiente serie. Esta no cuenta como serie efectiva.'];
  const RIRD = [
    { name:'Fallo técnico', feel:'La última repetición sale muy lenta o no sale con buena técnica.', when:'Solo en la última serie de un aislamiento (máquina, polea o mancuerna ligera). Nunca en sentadilla o peso muerto pesados.' },
    { name:'Te quedaba una', feel:'Sabes que salía una más, pero no dos. La velocidad cae mucho al final.', when:'Últimas series de compuestos y series principales de aislamiento.' },
    { name:'Te quedaban dos', feel:'Las dos últimas cuestan, la técnica sigue intacta.', when:'La zona donde haces casi todo el trabajo: primeras series de cada ejercicio.' },
    { name:'Te quedaban tres', feel:'Exigente pero cómodo; podrías seguir sin cambiar la técnica.', when:'Semana de adaptación, series de calentamiento y semana de descarga.' },
    { name:'Cuatro o más', feel:'Podrías hacer muchas más. Se siente como un calentamiento.', when:'No cuenta como serie efectiva. Sube el peso o haz más repeticiones.' }
  ];
  function drawRIR(r){
    const d = RIRD[r], tot = 10, done = tot - Math.min(r, 4);
    document.querySelectorAll('.rirg-sleeve button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.r === r)));
    $('#rgN').textContent = r >= 4 ? 'RIR 4+' : 'RIR ' + r; $('#rgName').textContent = d.name;
    const box = $('#rgReps'); box.replaceChildren(); box.dataset.r = r;
    for (let k = 0; k < tot; k++) box.append(el('i', k < done ? 'on' : 'res'));
    $('#rgCap').textContent = 'Ejemplo con un peso que te deja hacer 10: hiciste ' + done + (r ? ' y te quedaban ' + (r >= 4 ? '4 o más' : r) + '.' : ', no salía ninguna más.');
    $('#rgFeel').textContent = d.feel; $('#rgWhen').textContent = d.when; const fx = $('#rgFix'); if (fx) fx.textContent = RIRFIX[r];
    document.querySelectorAll('.rirg-sleeve button').forEach(x => { x.tabIndex = +x.dataset.r === r ? 0 : -1; });
  }
  document.querySelectorAll('.rirg-sleeve button').forEach(b => {
    b.addEventListener('click', () => drawRIR(+b.dataset.r));
    b.addEventListener('keydown', e => { const d = ['ArrowRight','ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 0; if (!d) return; e.preventDefault(); const n = Math.max(0, Math.min(4, +b.dataset.r + d)); drawRIR(n); const nb = document.querySelector('.rirg-sleeve button[data-r="'+n+'"]'); if (nb) nb.focus(); });
  });
  drawRIR(2);
  function drawTheme(){ const l = document.documentElement.dataset.theme === 'light', b = $('#themeBtn'); if (!b) return; b.textContent = l ? 'Oscuro' : 'Claro'; b.setAttribute('aria-label', l ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = l ? '#ECEDE9' : '#141618'; }
  if (!window.RIR_THEME) $('#themeBtn').addEventListener('click', () => { const n = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = n; try { localStorage.setItem('rir-theme', n); } catch(e){} drawTheme(); });
  drawTheme();
  // menú desplegable en pantallas estrechas (la app PHP lo inicia en layout.php; data-menu evita duplicarlo)
  (function(){ const n = document.querySelector('.nav'), b = n && n.querySelector('.nav-toggle'), m = n && n.querySelector('#navMenu'); if (!b || !m || n.dataset.menu) return; n.dataset.menu = '1';
    const set = o => { b.setAttribute('aria-expanded', String(o)); n.classList.toggle('open', o); };
    b.addEventListener('click', () => set(b.getAttribute('aria-expanded') !== 'true'));
    m.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && n.classList.contains('open')) { set(false); b.focus(); } });
    document.addEventListener('click', e => { if (n.classList.contains('open') && !n.contains(e.target)) set(false); });
  })();
  // copia de tus datos (sirve también para pasar de un teléfono a otro)
  $('#btnExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app:'rir', v:1, fecha:new Date().toISOString(), prog:S.prog, over:S.over, body:S.body, custom:CUSTOM }, null, 1)], {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rir-mis-datos-'+new Date().toISOString().slice(0,10)+'.json'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  if (window.claude) { $('#btnExport').hidden = true; $('#btnImport').hidden = true; }   // en Claude los datos ya se guardan en tu cuenta
  $('#btnImport').addEventListener('click', () => $('#fileImport').click());
  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (!d || d.app !== 'rir' || typeof d.prog !== 'object') throw 0;
      if (!confirm('Esto reemplaza el progreso guardado aquí por el del archivo. ¿Continuar?')) return;
      S.prog = d.prog || {}; S.over = d.over || {}; S.body = Array.isArray(d.body) ? d.body : []; setPlan(d.custom);
      for (let w = 1; w <= 6; w++) S.prog['w'+w] = S.prog['w'+w] || {};
      const sinMedidas = !SALUD && S.body.length; if (!SALUD) S.body = [];
      persistAll(); renderAll();
      $('#importMsg').textContent = sinMedidas ? 'Datos importados, salvo las mediciones: falta tu autorización en Cuenta.' : 'Datos importados.';
    } catch(err) { $('#importMsg').textContent = 'Ese archivo no es una copia de RIR. Elige el .json que descargaste con "Descargar mis datos".'; }
  });
  initStore();
})();
