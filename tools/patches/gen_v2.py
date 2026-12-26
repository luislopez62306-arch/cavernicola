"""Generador v2: presupuesto de series por músculo, tope por sesión, RIR por tipo y pierna estilo Charro."""
import os
P = os.path.join(os.path.dirname(__file__), '..', 'forja.tpl.html')
t = open(P, encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, 'falta: ' + a[:80]; t = t.replace(a, b, 1)

# 1) pool ampliado (variantes en posición de estiramiento y de la pierna del Charro)
rep("""           ['Aperturas en peck deck','Pecho','i','Codos ligeramente flexionados; abre hasta estirar y junta sin chocar.','Cruces en polea alta']],""",
"""           ['Aperturas en peck deck','Pecho','i','Codos ligeramente flexionados; abre hasta estirar y junta sin chocar.','Cruces en polea alta'],
           ['Press inclinado con mancuernas a 30°','Pecho superior','a','Baja hasta notar el pecho estirado; codos a 45–60°.','Press inclinado en máquina']],""")
rep("""           ['Pullover en polea','Dorsal (aislado)','i','Brazos casi rectos, cadera atrás; estira arriba y lleva la cuerda a los muslos.','Pullover con mancuerna']],""",
"""           ['Pullover en polea','Dorsal (aislado)','i','Brazos casi rectos, cadera atrás; estira arriba y lleva la cuerda a los muslos.','Pullover con mancuerna'],
           ['Remo con mancuerna a una mano','Dorsal · espalda baja del dorsal','a','Deja que el hombro baje para estirar y lleva el codo a la cadera.','Remo unilateral en máquina'],
           ['Jalón unilateral en polea','Dorsal ancho','i','Estira completo arriba y tira con el codo hacia el bolsillo.','Jalón con agarre neutro']],""")
rep("""           ['Elevaciones laterales con mancuernas','Deltoides lateral','i','Inclínate un poco adelante y lidera con el codo; rest-pause en la última serie.','Laterales en máquina']],""",
"""           ['Elevaciones laterales con mancuernas','Deltoides lateral','i','Inclínate un poco adelante y lidera con el codo; rest-pause en la última serie.','Laterales en máquina'],
           ['Elevaciones laterales en máquina','Deltoides lateral','i','Hombro pegado al pad; sube con el codo y baja en 3 s.','Laterales en polea']],""")
rep("""    cuadriceps:[['Sentadilla libre o hack','Cuádriceps · glúteo','c','Por debajo del paralelo, rodillas siguiendo los pies, abdomen firme.','Péndulo o Smith'],
           ['Prensa de piernas, pies bajos','Cuádriceps','c','Pies bajos a la anchura de la cadera; baja sin despegar la pelvis.','Hack en máquina'],""",
"""    cuadriceps:[['Sentadilla libre profunda','Cuádriceps · glúteo','c','Pirámide: sube el peso en cada serie. Por debajo del paralelo, rodillas siguiendo los pies, abdomen firme.','Sentadilla hack'],
           ['Prensa de piernas a 45°','Cuádriceps','c','Pies bajos a la anchura de la cadera; baja sin despegar la pelvis y para 1 s abajo.','Prensa horizontal'],
           ['Sentadilla hack o péndulo','Cuádriceps (vasto lateral)','a','Pies juntos y bajos para el vasto lateral; espalda pegada al respaldo.','Sentadilla perfecta inversa'],""")
rep("""           ['Extensión de cuádriceps','Cuádriceps','i','Aprieta 1 s arriba y baja en 3 s; sin balancear la cadera.','Sissy squat asistida']],""",
"""           ['Extensión de cuádriceps','Cuádriceps','i','Aprieta 1 s arriba y baja en 3 s; sin balancear la cadera.','Sissy squat asistida'],
           ['Sentadilla en Smith con talones elevados','Cuádriceps (vasto medial)','a','Talones sobre un disco, torso vertical; baja profundo.','Sentadilla perfecta inversa']],""")
rep("""    femoral:[['Peso muerto rumano','Femoral · glúteo','c','Cadera atrás, barra pegada a las piernas, espalda neutra.','Rumano con mancuernas'],""",
"""    femoral:[['Peso muerto rumano','Femoral · glúteo','c','Cadera atrás, barra pegada a las piernas, espalda neutra.','Rumano con mancuernas'],
           ['Curl femoral sentado','Femoral','i','Inclínate adelante para estirar más el femoral; baja en 3 s.','Curl femoral acostado'],""")
rep("""           ['Curl femoral sentado','Femoral','i','Inclínate adelante para estirar más el femoral; controla la subida.','Curl femoral acostado']],""",
"""           ['Sentadilla búlgara con torso inclinado','Glúteo · femoral','a','Inclina el torso 30° y baja hasta estirar el glúteo.','Zancada atrás en Smith']],""")
rep("""    biceps:[['Curl inclinado con mancuernas','Bíceps (cabeza larga)','i','Banco a 45–60°, brazos colgando atrás; sin balanceo.','Curl bayesiano en polea'],""",
"""    biceps:[['Curl inclinado con mancuernas','Bíceps (cabeza larga)','i','Banco a 45–60°, brazos colgando atrás; sin balanceo.','Curl bayesiano en polea'],
           ['Curl bayesiano en polea','Bíceps (cabeza larga)','i','Polea detrás del cuerpo; el brazo empieza estirado atrás.','Curl inclinado con mancuernas'],""")
rep("""           ['Pushdown con cuerda','Tríceps (cabeza lateral)','i','Abre la cuerda abajo y bloquea 1 s; codos fijos.','Pushdown con barra V']],""",
"""           ['Pushdown con cuerda','Tríceps (cabeza lateral)','i','Abre la cuerda abajo y bloquea 1 s; codos fijos.','Pushdown con barra V'],
           ['Fondos en máquina','Tríceps','a','Torso vertical para cargar el tríceps; bloquea arriba.','Press cerrado en Smith']],""")

# 2) nueva función localRoutine
a = t.index('  function localRoutine(opts){'); b = t.index('  function fixLesNote(')
NEW = r'''  // Generador v2: cada músculo recibe un presupuesto semanal de series según nivel, prioridad y puntos débiles.
  // El presupuesto se reparte entre los días que lo entrenan con un tope por sesión (rendimiento decreciente a partir de ~10–12 series).
  const GEN_BASE = { principiante:10, intermedio:14, avanzado:18 }, GEN_CAP = { principiante:8, intermedio:11, avanzado:12 }, GEN_MAXS = { principiante:3, intermedio:4, avanzado:4 };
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
      const ex = [];
      order.forEach(m => {
        if (!POOL[m]) return;
        const k = occ[m] = (occ[m] === undefined ? 0 : occ[m] + 1);
        const f = m === 'abs' ? absDays.length : (freq[m] || 1);
        let budget = Math.min(GEN_CAP[opts.nivel] || 11, Math.round(weeklyTarget(m, opts, prios, weakM, meta) / f));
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
          ex.push(mk(x, r, { m, tp:x[2], mejora: weakM.includes(m) && !prios.includes(m) && x[2] !== 'c' }));
        }
        if (charro) { const e = ex.find(y => y.nombre === 'Sentadilla libre profunda'); if (e) e.tecnica = 'Estilo Charro Lomelí: pirámide subiendo el peso en cada serie (12-10-10-8), por debajo del paralelo. Después prensa, hack y extensiones.'; }
      });
      const main = ex.slice(0, lim + (absDays.includes(di) ? 1 : 0));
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
    return { nombre: 'Plan '+opts.dias+' días · '+META[meta].label+' · prioridad '+label, nivel: opts.nivel, resumen: 'Objetivo: '+META[meta].label.toLowerCase()+'. Nivel '+opts.nivel+'. '+META[meta].t+' El músculo prioritario abre sus sesiones'+(meta!=='bajar'&&opts.nivel!=='principiante'?' y recibe un finisher FST-7':'')+'.', dias: days, notas };
  }
'''
t = t[:a] + NEW + t[b:]
rep("dur:'≈ '+(15 + Math.round(ex.reduce((a,x) => a + x[2], 0)*3.2))+' min', p:i===0,",
    "dur:'≈ '+(15 + Math.round(ex.reduce((a,x) => a + x[2], 0)*3.2))+' min', p: d.prioridad === undefined ? i===0 : !!d.prioridad,")
open(P, 'w', encoding='utf-8').write(t)
print('ok')
