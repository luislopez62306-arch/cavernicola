"""Rediseño RIR: tokens nuevos (discos olímpicos como escala de esfuerzo), Archivo como única familia,
sin mayúsculas de plantilla ni acento dorado. Se aplica una vez sobre tools/forja.tpl.html."""
import re, json, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
P = os.path.join(ROOT, 'tools', 'forja.tpl.html')
t = open(P, encoding='utf-8').read()
def rep(a, b, n=1):
    global t
    assert a in t, 'falta: ' + a[:80]
    t = t.replace(a, b, n)

# ---------- 1. colores fijos del CSS → tokens ----------
css_a = t.index('<style>'); css_b = t.index('</style>')
css = t[css_a:css_b]
pr = css.index('@media print'); pr_end = css.index('\n}', pr) + 2
head, printblk, tail = css[:pr], css[pr:pr_end], css[pr_end:]
MAP = {
 '#0B0B0C':'var(--bg)', '#121214':'var(--surface)', '#131315':'var(--surface)', '#171719':'var(--surface)', '#18181b':'var(--line)',
 '#19191c':'var(--surface)', '#26262a':'var(--line)', '#2a2a2f':'var(--line)', '#3A3A40':'var(--line-2)', '#6E6E76':'var(--dim)',
 '#1b1608':'var(--surface-2)', '#17130a':'var(--surface-2)', '#241c0a':'var(--surface-2)', '#3a3012':'var(--line)', '#3a3320':'var(--line)',
 '#4a3c14':'var(--line-2)', '#5a4513':'var(--line)', '#5A4A1E':'var(--line)', '#8D6D1B':'var(--gold)', '#E3AE2B':'var(--gold)',
 '#F3E3B5':'var(--fg2)', '#FFD9D0':'var(--fg)', '#D4D4D8':'var(--fg2)', '#C9C9CF':'var(--fg2)', '#FFD36B':'var(--gold)', '#4E241E':'var(--line)',
}
def fix(c):
    for k, v in MAP.items(): c = re.sub(re.escape(k) + r'\b', v, c, flags=re.I)
    c = re.sub(r'rgba\(227,174,43,\.?(\d+)\)', lambda m: 'color-mix(in srgb,var(--gold) %d%%,transparent)' % round(float('.' + m.group(1)) * 100), c)
    c = re.sub(r'rgba\(255,255,255,(\.?\d+)\)', lambda m: 'color-mix(in srgb,var(--fg) %s%%,transparent)' % (round(float(m.group(1)) * 1000) / 10), c)
    c = c.replace('color:#fff;font-weight:700', 'color:var(--fg);font-weight:700')
    c = re.sub(r'text-transform:uppercase;?', '', c)
    c = re.sub(r'letter-spacing:\.\d+em;?', '', c)
    return c
t = t[:css_a] + fix(head) + printblk + fix(tail) + t[css_b:]

# ---------- 2. capa de diseño RIR ----------
LAYER = open(os.path.join(os.path.dirname(__file__), 'rir-layer.css'), encoding='utf-8').read()
rep('</style>', LAYER + '\n</style>')

# ---------- 3. HTML ----------
t = re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/css2\?[^"]*">',
           '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&display=swap">', t, count=1)
rep('<style>', '<script>try{var th=localStorage.getItem("rir-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=th}catch(e){}</script>\n<style>')
BRAND = ('<a class="brand" href="#inicio" aria-label="RIR, inicio"><svg class="plates" width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">'
         '<rect x="0" y="0" width="6" height="22" rx="1.5" fill="var(--p0)"/><rect x="8" y="2" width="6" height="18" rx="1.5" fill="var(--p1)"/>'
         '<rect x="16" y="4" width="6" height="14" rx="1.5" fill="var(--p2)"/><rect x="24" y="6" width="6" height="10" rx="1.5" fill="var(--p3)"/></svg>RIR</a>')
t = re.sub(r'<a class="brand" href="#inicio">.*?</a>', BRAND, t, count=1, flags=re.S)
rep('      <li><a href="#tips">Tips</a></li>\n    </ul>',
    '      <li><a href="#tips">Tips</a></li>\n    </ul>\n    <button type="button" class="theme-btn" id="themeBtn" aria-label="Cambiar a tema claro">Claro</button>')
rep('    <div class="eyebrow">Plan de 6 semanas · piernas y pecho</div>\n    <h1>Seis semanas.<span>Cada serie cuenta.</span></h1>',
    '    <h1>Entrena cerca del fallo.<span>Anota cada serie.</span></h1>')
rep('genera nuevas rutinas con técnica y método de hipertrofia.</p>',
    'genera nuevas rutinas con técnica y método de hipertrofia. Seis semanas, con prioridad en piernas y pecho.</p>')
RESERVE = '''    <div class="reserve" role="group" aria-labelledby="resQ">
      <p id="resQ">¿Cuántas repeticiones te quedaban al terminar la serie?</p>
      <div class="sleeve">
        <button type="button" data-r="0" aria-pressed="false"><b>0</b></button>
        <button type="button" data-r="1" aria-pressed="false"><b>1</b></button>
        <button type="button" data-r="2" aria-pressed="true"><b>2</b></button>
        <button type="button" data-r="3" aria-pressed="false"><b>3</b></button>
        <button type="button" data-r="4" aria-pressed="false"><b>4+</b></button>
      </div>
      <p class="res-out" id="resOut" aria-live="polite"></p>
    </div>
'''
rep('''      <a class="btn" href="#perfil">Hacer el cuestionario</a>
    </div>
''', '''      <a class="btn" href="#perfil">Hacer el cuestionario</a>
    </div>
''' + RESERVE)
rep('<small id="ringWk">SEMANA 1</small>', '<small id="ringWk">Semana 1</small>')
rep('stroke="var(--gold)" stroke-width="10" stroke-linecap="round"', 'stroke="var(--p3)" stroke-width="10" stroke-linecap="round"')
t = t.replace('color:#D4D4D8', 'color:var(--fg2)')
for a, b in [('SERIES HECHAS','Series hechas'),('KG MOVIDOS</span></div>\n','Kilos movidos</span></div>\n'),('DÍAS LISTOS','Días listos'),
             ('<th>NIVEL</th><th>SERIES</th>','<th>Nivel</th><th>Series</th>'),('<span>DESCANSO</span>','<span>Descanso</span>'),('3 s BAJANDO','3 s bajando')]:
    rep(a, b)
t = re.sub(r'<div class="eyebrow">0\d · [^<]*</div>', '', t)        # numeración de secciones: no es una secuencia
t = re.sub(r'<div><div class="eyebrow">(Herramientas|Técnicas de intensidad)</div>', '<div>', t)
for a, b in [('<b style="background:#E5484D">0</b>','<b data-r="0">0</b>'),('<b style="background:#F07A3A">1</b>','<b data-r="1">1</b>'),
             ('<b style="background:var(--gold)">2</b>','<b data-r="2">2</b>'),('<b style="background:#6E6E76">3</b>','<b data-r="3">3</b>'),
             ('<div style="background:#5A4A1E">1 s</div><div style="background:#3A3A40">1 s</div>','<div style="background:var(--surface-2)">1 s</div><div style="background:var(--line)">1 s</div>')]:
    rep(a, b)

# ---------- 4. JS: textos en mayúsculas → frase normal ----------
SPECIAL = {'KG MOVIDOS':'Kilos movidos','KCAL AL DÍA':'Kcal al día','REPS APROX.':'Reps aprox.','DROP SET':'Drop set','RIR ':'RIR '}
def sent(m):
    s = m.group(1)
    if s in ('RIFF','WAVE','RIR ','RIR'): return m.group(0)
    return "'" + SPECIAL.get(s, s[0] + s[1:].lower()) + "'"
js_a = t.index('<script>', css_b)
t = t[:js_a] + re.sub(r"'([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ .]{3,})'", sent, t[js_a:])
rep("'S'+n+' · '+fase.toUpperCase()", "'Semana '+n+': '+fase")
rep("el('span','mtag',mus.toUpperCase())", "el('span','mtag',mus)")
rep("'TÉCNICA · '+TECH[tkey][0].toUpperCase()", "'Técnica: '+TECH[tkey][0]")
rep("t:String(d.nombre||'Día '+(i+1)).toUpperCase()", "t:String(d.nombre||'Día '+(i+1))")
rep("el('small',null,c.toUpperCase()", "el('small',null,c")
rep("stroke:'#E3AE2B'", "stroke:'var(--fg)'"); rep("fill:'#E3AE2B'", "fill:'var(--fg)'")
# insignia RIR coloreada por disco en cada ejercicio
rep("el('span',null,'RIR '+rir)", "rirBadge(rir)")
HELP = r'''  function rirBadge(r){ const m = String(r).match(/\d/), s = el('span','rirb','RIR '+r); s.dataset.r = m ? Math.min(4, +m[0]) : 2; return s; }
  // cuántas te quedaban (portada) y tema
  const RES = ['Fallo técnico: no salía otra con buena técnica. Úsalo solo en la última serie de un aislamiento.','Te quedaba una. Máximo esfuerzo útil para series pesadas.','Te quedaban dos. Es la zona donde haces casi todo el trabajo.','Te quedaban tres. Sirve para calentar y para la semana de descarga.','Cuatro o más: demasiado lejos del fallo para que cuente como serie efectiva.'];
  document.querySelectorAll('.sleeve button').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.sleeve button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); $('#resOut').textContent = RES[+b.dataset.r]; }));
  $('#resOut').textContent = RES[2];
  function drawTheme(){ const l = document.documentElement.dataset.theme === 'light', b = $('#themeBtn'); if (!b) return; b.textContent = l ? 'Oscuro' : 'Claro'; b.setAttribute('aria-label', l ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = l ? '#E3E6E4' : '#191C1F'; }
  if (!window.RIR_THEME) $('#themeBtn').addEventListener('click', () => { const n = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = n; try { localStorage.setItem('rir-theme', n); } catch(e){} drawTheme(); });
  drawTheme();
  // copia de tus datos (sirve también para pasar de un teléfono a otro)
  $('#btnExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app:'rir', v:1, fecha:new Date().toISOString(), prog:S.prog, over:S.over, body:S.body, custom:CUSTOM }, null, 1)], {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rir-mis-datos-'+new Date().toISOString().slice(0,10)+'.json'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  $('#btnImport').addEventListener('click', () => $('#fileImport').click());
  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (!d || d.app !== 'rir' || typeof d.prog !== 'object') throw 0;
      if (!confirm('Esto reemplaza el progreso guardado aquí por el del archivo. ¿Continuar?')) return;
      S.prog = d.prog || {}; S.over = d.over || {}; S.body = Array.isArray(d.body) ? d.body : []; setPlan(d.custom);
      for (let w = 1; w <= 6; w++) { S.prog['w'+w] = S.prog['w'+w] || {}; persist(w); } persistPlan(); renderAll();
      $('#importMsg').textContent = 'Datos importados.';
    } catch(err) { $('#importMsg').textContent = 'Ese archivo no es una copia de RIR. Elige el .json que descargaste con "Descargar mis datos".'; }
  });
'''
rep("  initStore();\n})();", HELP + "  initStore();\n})();")
rep('<button type="button" class="btn" id="btnPrint">Exportar o imprimir PDF</button>',
    '<button type="button" class="btn" id="btnPrint">Imprimir o guardar PDF</button><button type="button" class="btn" id="btnExport">Descargar mis datos</button><button type="button" class="btn" id="btnImport">Importar datos</button><input type="file" id="fileImport" accept="application/json,.json" hidden><span class="mut small" id="importMsg" aria-live="polite"></span>')
open(P, 'w', encoding='utf-8').write(t)

# ---------- 5. títulos de días en frase normal ----------
PD = os.path.join(ROOT, 'tools', 'plan-data.json')
plan = json.load(open(PD, encoding='utf-8'))
def sc(s):
    out = []
    for i, w in enumerate(s.split(' ')):
        out.append(w if (any(ch.isdigit() for ch in w) or w in ('RIR', 'FST-7', '·')) else (w.capitalize() if i == 0 else w.lower()))
    return ' '.join(out)
for d in plan['dias']: d['t'] = sc(d['t'])
open(PD, 'w', encoding='utf-8').write(json.dumps(plan, ensure_ascii=False, separators=(',', ':')))
print('ok')
