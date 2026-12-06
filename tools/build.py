#!/usr/bin/env python3
"""Fuente única de la lógica de RIR.

tools/forja.tpl.html  (HTML+CSS+JS, con __PLAN__)  +  tools/plan-data.json
  → tools/dist/forja.html            versión para el artefacto de Claude (usa window.claude)
  → vercel-site/index.html           versión estática con PWA (guarda en localStorage)
  → forja-app/public/assets/app.js   versión PHP (guarda en api/progreso.php)

Uso:  python3 tools/build.py        (edita SIEMPRE la plantilla, nunca los archivos generados)
Nota: el HTML de forja-app/public/app.php y su style.css se mantienen a mano.
"""
import os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
T = os.path.join(ROOT, 'tools')
tpl = open(os.path.join(T, 'forja.tpl.html'), encoding='utf-8').read()
plan = open(os.path.join(T, 'plan-data.json'), encoding='utf-8').read().strip()
full = tpl.replace('__PLAN__', plan)

os.makedirs(os.path.join(T, 'dist'), exist_ok=True)
open(os.path.join(T, 'dist', 'forja.html'), 'w', encoding='utf-8').write(full)

# ---- Vercel: documento completo + metadatos PWA ----
HEAD = ('<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n')
PWA = ('<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0B0B0C">\n'
       '<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
       '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="RIR">\n'
       '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n')
anchor = '<meta name="claude:viewport-fit-sides"'
assert anchor in full, anchor
open(os.path.join(ROOT, 'vercel-site', 'index.html'), 'w', encoding='utf-8').write(HEAD + full.replace(anchor, PWA + anchor, 1))

# ---- PHP: el cuerpo de app.php sale de la misma plantilla ----
m0 = full.index('<main>') + len('<main>'); m1 = full.index('</main>')
rest = full[full.index('<div class="rest" id="restBar"'):]; rest = rest[:rest.index('</div>') + 6]
open(os.path.join(ROOT, 'forja-app', 'src', 'app_body.html'), 'w', encoding='utf-8').write(
    '<!-- Generado por tools/build.py desde tools/forja.tpl.html. No editar a mano. -->\n' + full[m0:m1] + '</main>\n' + rest + '\n')

# ---- PHP: app.js con guardado en el servidor ----
L = tpl.split('\n')
def find(prefix, start=0):
    for i in range(start, len(L)):
        if L[i].lstrip().startswith(prefix): return i
    raise SystemExit('no encontrado: ' + prefix)
js_start = find('(function(){', find('<script>'))
js_end = max(i for i, l in enumerate(L) if l.strip() == '})();')
js = L[js_start:js_end + 1]; base = js_start
def idx(prefix, after=0): return find(prefix, after) - base
NEW = r'''
  // ---------- guardado en el servidor ----------
  let loaded = false; const timers = {}; let planTimer = null;
  function setSave(txt, ok){ const n = $('#saveState'); n.classList.toggle('ok', !!ok); n.querySelector('span').textContent = txt; }
  async function post(body){
    const r = await fetch('api/progreso.php', { method:'POST', headers:{'Content-Type':'application/json','X-CSRF':window.FORJA_CSRF}, body: JSON.stringify(body) });
    if (r.status === 401) { setSave('Tu sesión venció. Vuelve a entrar para guardar.', false); throw new Error('401'); }
    if (!r.ok) throw new Error(r.status);
  }
  function persist(w){
    if (!loaded) return;
    setSave('Guardando…', false); clearTimeout(timers[w]);
    timers[w] = setTimeout(async () => {
      try { await post({ semana: w, sets: wk(w) }); setSave('Guardado en tu cuenta', true); }
      catch(e) { setSave('No se pudo guardar. Revisa tu conexión; se reintentará con tu próximo cambio.', false); }
    }, 600);
  }
  function persistPlan(){
    if (!loaded) return;
    setSave('Guardando…', false); clearTimeout(planTimer);
    planTimer = setTimeout(async () => {
      try { await post({ semana: 0, plan: { custom: CUSTOM, over: S.over, body: S.body } }); setSave('Guardado en tu cuenta', true); }
      catch(e) { setSave('No se pudo guardar tu rutina. Revisa tu conexión.', false); }
    }, 600);
  }
  async function persistAllClear(){
    if (!loaded) return;
    try { for (let w = 1; w <= 6; w++) await post({ semana: w, sets: {} }); await post({ semana: 0, plan: { custom: CUSTOM, over: S.over, body: S.body } }); setSave('Guardado en tu cuenta', true); }
    catch(e) { setSave('No se pudo guardar el cambio de rutina. Revisa tu conexión.', false); }
  }
  function persistState(){ try { localStorage.setItem('forja-pos', JSON.stringify({week:S.week, day:S.day})); } catch(e){} }
  async function initStore(){
    try { const v = JSON.parse(localStorage.getItem('forja-pos') || 'null'); if (v) { S.week = v.week || 1; S.day = v.day || 1; } } catch(e){}
    renderAll();
    try {
      const r = await fetch('api/progreso.php', { headers:{'Accept':'application/json'} });
      if (r.status === 401) { location.href = 'entrar.php'; return; }
      const d = await r.json(); const prog = d.progreso || {};
      const p0 = prog.w0; delete prog.w0;
      S.prog = prog;
      if (p0 && typeof p0 === 'object') { S.over = p0.over || {}; S.body = Array.isArray(p0.body) ? p0.body : []; setPlan(p0.custom); }
      if (S.day > PLAN.length) S.day = 1;
      loaded = true; setSave('Guardado en tu cuenta', true); renderAll();
    } catch(e) { setSave('No se pudo cargar tu progreso. Recarga la página.', false); }
  }
'''.split('\n')
a = idx('let sampleFn'); b = idx('// ---------- cuestionario'); js[a:b] = ['']
a = idx('function persistAllClear'); b = idx('function persistState') + 1; js[a:b] = ['']
a = idx('function loadLocal'); b = idx('// ---------- metrics'); js[a:b] = NEW
a = idx('let store'); js[a:a + 1] = ['']
code = '\n'.join(js).replace("const ICON = 'icons/icon-192.png'", "const ICON = 'assets/icons/icon-192.png'")
for bad in ('claude.', 'saveLocal', 'store.'):
    assert bad not in code, 'quedó código del artefacto en app.js: ' + bad
open(os.path.join(ROOT, 'forja-app', 'public', 'assets', 'app.js'), 'w', encoding='utf-8').write(code + '\n')
print('OK: tools/dist/forja.html, vercel-site/index.html, forja-app/public/assets/app.js')
