"""Bloques: mesociclos que rotan (base, tensión, metabólico), cargas iniciales desde el bloque anterior y chequeo diario."""
import os
P = os.path.join(os.path.dirname(__file__), '..', 'forja.tpl.html')
t = open(P, encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, 'falta: ' + a[:80]; t = t.replace(a, b, 1)

rep("  const shiftReps = (r, off) =>", """  const BLOQUES = [
    { name:'Hipertrofia base', off:0, swap:false, txt:'Rangos de repeticiones base con los ejercicios principales.' },
    { name:'Tensión', off:-2, swap:true, txt:'Dos repeticiones menos y más carga. Los accesorios cambian por su alternativa durante todo el bloque.' },
    { name:'Metabólico', off:3, swap:false, txt:'Tres repeticiones más con descansos controlados: más estrés metabólico y bombeo.' }
  ];
  const blockNum = () => Math.max(1, parseInt(S.over['bloque'], 10) || 1);
  const blockDef = () => BLOQUES[(blockNum() - 1) % BLOQUES.length];
  const readyOf = (w, dn) => S.over['ready|'+w+'|'+dn] || '';
  const shiftReps = (r, off) =>""")
rep("    const off = REPS_OFF[w-1] || 0, deload = isDeload(w), out = [], seenG = {};",
    "    const B = blockDef(), off = (REPS_OFF[w-1] || 0) + B.off, deload = isDeload(w), out = [], seenG = {}, tired = readyOf(w, d.n) === 'mal' && !deload;")
rep("      const variant = w === 4 && i >= 2 && alt && alt !== '—';",
    "      if (B.swap && i >= 2 && alt && alt !== '—') { [name, alt] = [alt, name]; tag = tag || 'Bloque '+blockNum(); }\n      const variant = w === 4 && i >= 2 && alt && alt !== '—';")
rep("      rir = rirFor(w, rir, parseRest(rest) >= 120);",
    "      rir = rirFor(w, rir, parseRest(rest) >= 120);\n      if (tired) { n = Math.max(2, n - 1); const [a1, b1] = rirRange(rir); rir = (a1+1) === (b1+1) ? String(a1+1) : (a1+1)+'–'+(b1+1); note = 'Hoy llegas cansado: una serie menos y una repetición más en reserva.'; }")
rep("out.push({ i, name, mus, n, reps: deload || (ov && ov.reps) ? reps : shiftReps(reps, off),",
    "out.push({ i, name, mus, n, reps: (ov && ov.reps) ? reps : shiftReps(reps, deload ? B.off : off),")
rep("reps: shiftReps(src[3], REPS_OFF[w-1]),", "reps: shiftReps(src[3], REPS_OFF[w-1] + B.off),")
# Carga inicial desde el bloque anterior
rep("const sg = suggestLoad(prev, reps);",
    "const sg = prev ? suggestLoad(prev, reps) : (w === 1 ? startLoad(S.over['hist|'+d.n+'|'+i], reps, rir) : null);")
rep("  function suggestLoad(prev, reps){", """  function startLoad(h, reps, rir){
    if (!h || !(h.kg > 0) || !(h.r > 0)) return null;
    const nums = String(reps).match(/\\d+/g); if (!nums) return null;
    const top = parseInt(nums[nums.length-1], 10), rr = rirRange(rir)[0], e1 = h.kg * (1 + h.r/30);
    const kg = Math.round(e1 / (1 + (top + rr)/30) / 2.5) * 2.5;
    if (!(kg > 0)) return null;
    return { kg: String(kg).replace('.',','), why: 'Tu mejor serie del bloque anterior: '+String(h.kg).replace('.',',')+' kg × '+h.r+'. Para '+top+' reps a RIR '+rr+' empieza con unos '+String(kg).replace('.',',')+' kg.' };
  }
  function startBlock(){
    const hist = {};
    for (let w = 2; w <= 5; w++) { const o = S.prog['w'+w] || {}; for (const k in o) { const m = k.match(/^(\\d+)\\|(\\d+)\\|\\d+$/), v = o[k]; if (!m || !v || !v.ok || +m[2] >= 90) continue; const kg = parseFloat(String(v.kg).replace(',','.')), r = parseInt(v.r, 10); if (!(kg > 0) || !(r > 0)) continue; const id = m[1]+'|'+m[2], e = kg*(1+r/30); if (!hist[id] || e > hist[id].e) hist[id] = { kg, r, e }; } }
    const nb = blockNum() + 1, keep = {};
    for (const k in S.over) if (!/^(hist|ready|nota)\\|/.test(k)) keep[k] = S.over[k];
    for (const id in hist) keep['hist|'+id] = { kg: hist[id].kg, r: hist[id].r };
    keep['bloque'] = nb; S.over = keep; S.prog = {}; S.week = 1; S.day = 1;
    persistAllClear(); persistState(); renderAll();
    $('#plan').scrollIntoView({behavior:'smooth', block:'start'});
  }
  function suggestLoad(prev, reps){""")
# Panel de semana: etiqueta de bloque y botón de nuevo bloque
rep("    const t = el('span','tag','Semana '+n+': '+fase); const p = el('p',null,det); p.style.fontSize='14px';\n    ph.append(t, p);\n    { // cifras",
"""    const t = el('span','tag','Semana '+n+': '+fase); const p = el('p',null,det); p.style.fontSize='14px';
    const bk = el('div','blk-line'); bk.append(el('b',null,'Bloque '+blockNum()+' · '+blockDef().name), el('span',null,blockDef().txt));
    ph.append(bk, t, p);
    { // cifras""")
rep("      ph.append(facts, curve, g);\n    }",
"""      ph.append(facts, curve, g);
      if (isDeload(n) && !CUSTOM || isDeload(n)) {
        const nb = BLOQUES[blockNum() % BLOQUES.length], box = el('div','blk-next');
        box.append(el('b',null,'Siguiente: bloque '+(blockNum()+1)+' · '+nb.name), el('p',null,nb.txt+' Guardamos tu mejor serie de cada ejercicio para proponerte el peso de la semana 1; el registro de este bloque se vacía.'));
        const go = el('button','btn gold','Empezar el bloque '+(blockNum()+1)); go.type = 'button';
        go.addEventListener('click', () => { if (go.dataset.sure !== '1') { go.dataset.sure = '1'; go.textContent = 'Pulsa otra vez para confirmar'; return; } startBlock(); });
        box.append(go); ph.append(box);
      }
    }""")
# Chequeo diario en la cabecera de la sesión
rep("    main.append(ey,h,sub,chips,obj,stats,bar);",
"""    const rd = el('div','ready'); rd.setAttribute('role','group'); rd.setAttribute('aria-label','¿Cómo llegas hoy?');
    rd.append(el('span',null,'¿Cómo llegas hoy?'));
    [['bien','Con energía'],['normal','Normal'],['mal','Cansado o con agujetas']].forEach(([v, l]) => { const b = el('button','chip',l); b.type = 'button'; b.setAttribute('aria-pressed', String(readyOf(w, d.n) === v));
      b.addEventListener('click', () => { const k = 'ready|'+w+'|'+d.n; if (S.over[k] === v) delete S.over[k]; else S.over[k] = v; persistPlan(); renderAll(); }); rd.append(b); });
    const rv = readyOf(w, d.n), rt = { bien:'Buen día para superar tus marcas: intenta una repetición más en la primera serie de cada ejercicio.', normal:'Sigue el plan tal cual.', mal:'Hoy quitamos una serie a cada ejercicio y dejamos una repetición más en reserva. Mejor una sesión corta y limpia que forzar.' }[rv];
    if (rt && !isDeload(w)) rd.append(el('p','ready-msg',rt));
    main.append(ey,h,sub,chips,obj,rd,stats,bar);""")
open(P, 'w', encoding='utf-8').write(t)
print('ok')
