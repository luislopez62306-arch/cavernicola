"""RIR 3: medidor RIR nuevo (banda propia), insignia RIR con puntos, coach por serie, claves de ejecución por ejercicio, más consejos."""
import os, re
P = os.path.join(os.path.dirname(__file__), '..', 'forja.tpl.html')
t = open(P, encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, 'falta: ' + a[:90]; t = t.replace(a, b, 1)

# 1) sacar el widget viejo de la portada y poner una banda propia
a = t.index('    <div class="reserve" role="group"'); b = t.index('    </div>\n', t.index('<p class="res-out"', a)) + len('    </div>\n')
t = t[:a] + t[b:]
BAND = '''<div class="wrap rirg" role="group" aria-labelledby="rgQ">
  <div class="rirg-intro">
    <h2 id="rgQ">¿Cuántas te quedaban?</h2>
    <p>RIR son las repeticiones que te quedaban en reserva al terminar la serie. Es la forma de medir el esfuerzo de cada serie sin llegar siempre al fallo. Toca un disco.</p>
  </div>
  <div class="rirg-bar">
    <div class="rirg-sleeve">
      <i class="collar" aria-hidden="true"></i>
      <button type="button" data-r="0" aria-pressed="false" aria-label="RIR 0, fallo"><b>0</b></button>
      <button type="button" data-r="1" aria-pressed="false" aria-label="RIR 1"><b>1</b></button>
      <button type="button" data-r="2" aria-pressed="true" aria-label="RIR 2"><b>2</b></button>
      <button type="button" data-r="3" aria-pressed="false" aria-label="RIR 3"><b>3</b></button>
      <button type="button" data-r="4" aria-pressed="false" aria-label="RIR 4 o más"><b>4+</b></button>
    </div>
  </div>
  <div class="rirg-out" aria-live="polite">
    <div class="rirg-title"><b id="rgN">RIR 2</b><span id="rgName"></span></div>
    <div class="rirg-reps" id="rgReps" aria-hidden="true"></div>
    <p class="rirg-cap" id="rgCap"></p>
    <dl class="rirg-meta">
      <div><dt>Cómo se siente</dt><dd id="rgFeel"></dd></div>
      <div><dt>Cuándo usarlo</dt><dd id="rgWhen"></dd></div>
    </dl>
  </div>
</div>
'''
rep('<div class="wrap strip" aria-label="El plan en cifras">', BAND + '<div class="wrap strip" aria-label="El plan en cifras">')

# 2) JS: datos del medidor, insignia con puntos, coach por serie, claves por ejercicio
old_res = t[t.index("  const RES = ["):t.index("  $('#resOut').textContent = RES[2];\n") + len("  $('#resOut').textContent = RES[2];\n")]
NEWJS = r'''  const RIRD = [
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
    $('#rgFeel').textContent = d.feel; $('#rgWhen').textContent = d.when;
  }
  document.querySelectorAll('.rirg-sleeve button').forEach(b => b.addEventListener('click', () => drawRIR(+b.dataset.r)));
  drawRIR(2);
'''
t = t.replace(old_res, NEWJS, 1)
rep("  function rirBadge(r){ const m = String(r).match(/\\d/), s = el('span','rirb','RIR '+r); s.dataset.r = m ? Math.min(4, +m[0]) : 2; return s; }",
r'''  function rirRange(r){ const n = (String(r).match(/\d+/g) || ['2']).map(Number); return [Math.min(...n), Math.max(...n)]; }
  function rirBadge(r){
    const [lo, hi] = rirRange(r), s = el('span','rirb'); s.dataset.r = Math.min(4, lo); s.title = 'Repeticiones en reserva: ' + r;
    const pips = el('span','pips'); pips.setAttribute('aria-hidden','true');
    for (let k = 0; k <= 4; k++) { const p = el('i'); p.dataset.r = k; if (k >= lo && k <= hi) p.className = 'on'; pips.append(p); }
    s.append(el('span',null,'RIR '+r), pips); return s;
  }
  const CUES = [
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
    if (last && tk && TECH[tk]) return 'Última serie: llega a RIR ' + lo + ' y aplica ' + TECH[tk][0] + ' justo después.';
    if (last) return 'Última serie: apura hasta RIR ' + lo + '. Anota las repeticiones: es la marca que tienes que superar la semana que viene.';
    return 'Mismo peso que la anterior. Es normal perder 1–2 repeticiones; si pierdes más de 3, descansa 30 s más.';
  }
'''.rstrip('\n'))
# coach por serie dentro de la tarjeta
rep("      const sets = el('div','sets'); let allOk = true;",
    "      const sets = el('div','sets'); let allOk = true; const coach = el('div','set-coach'); coach.setAttribute('aria-live','polite');\n"
    "      const drawCoach = () => { let p = -1; for (let q = 0; q < n; q++) if (!(wk(w)[key(d.n,i,q)]||{}).ok) { p = q; break; } coach.replaceChildren(); if (p < 0) { coach.classList.add('done'); coach.append(el('b',null,'Ejercicio terminado'), el('span',null,'Buen trabajo. Pasa al siguiente con el descanso indicado.')); return; } coach.classList.remove('done'); coach.append(el('b',null,'Serie '+(p+1)+' de '+n), el('span',null,setCue(X, p, w, tkey))); };")
rep("refreshCounts(); if (ok) startRest(parseRest(rest), name, j+1, n); });",
    "refreshCounts(); drawCoach(); if (ok) startRest(parseRest(rest), name, j+1, n); });")
rep("      card.append(tcx); if (X.note) card.append(el('p','ex-note',X.note)); card.append(al, sets);",
    "      drawCoach(); const cz = el('details','cues'); cz.append(el('summary',null,'Claves de ejecución')); const cl = el('ul'); cuesFor(name).forEach(c => cl.append(el('li',null,c))); cz.append(cl);\n"
    "      card.append(tcx, cz); if (X.note) card.append(el('p','ex-note',X.note)); card.append(al, coach, sets);")

# 3) más consejos y lista ampliable
rep("    ['Mentalidad','Las piernas no crecen en la zona cómoda. Profundidad completa en cada repetición.']\n  ];",
"""    ['Mentalidad','Las piernas no crecen en la zona cómoda. Profundidad completa en cada repetición.'],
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
  ];""")
rep("const tl = $('#tipList'); TIPS.slice(0,8).forEach(([c,t]) => { const d = el('div','panel tip'); d.append(el('small',null,c), el('p',null,t)); tl.append(d); });",
"""const tl = $('#tipList'), tipCats = ['Todos', ...new Set(TIPS.map(x => x[0]))]; let tipCat = 'Series';
  const tf = el('div','tip-filter'); tf.setAttribute('role','group'); tf.setAttribute('aria-label','Filtrar consejos');
  function drawTips(){ tl.replaceChildren(); tf.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === tipCat))); TIPS.filter(([c]) => tipCat === 'Todos' || c === tipCat).forEach(([c,t]) => { const d = el('div','panel tip'); d.append(el('small',null,c), el('p',null,t)); tl.append(d); }); }
  tipCats.forEach(c => { const b = el('button','chip',c); b.type = 'button'; b.dataset.c = c; b.addEventListener('click', () => { tipCat = c; drawTips(); }); tf.append(b); });
  tl.before(tf); drawTips();""")
rep('<div class="tip-list" id="tipList"></div>', '<div class="tip-col"><div class="tip-list" id="tipList"></div></div>')

# 4) método: escala RIR con 4+
rep('<div><b data-r="3">3</b>Calentamiento y descarga.</div>', '<div><b data-r="3">3</b>Calentamiento y descarga.</div>\n          <div><b data-r="4">4+</b>No cuenta como serie efectiva.</div>')
rep("(ovr.tech ? '' : ' (SUGERIDA)')", "(ovr.tech ? '' : ' (sugerida)')")
rep("el('b',null,'FINISHER FST-7')", "el('b',null,'Finisher FST-7')")
open(P, 'w', encoding='utf-8').write(t)
print('ok')
