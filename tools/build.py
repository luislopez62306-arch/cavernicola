#!/usr/bin/env python3
"""Fuente única de la lógica de RIR.

tools/forja.tpl.html  (HTML+CSS+JS, con __PLAN__)  +  tools/plan-data.json
  → tools/dist/forja.html            versión para el artefacto de Claude (usa window.claude)
  → vercel-site/index.html           versión estática con PWA (guarda en localStorage)
  → forja-app/public/assets/app.js   versión PHP (guarda en api/progreso.php)

Uso:  python3 tools/build.py        (edita SIEMPRE la plantilla, nunca los archivos generados)
Nota: el HTML de forja-app/public/app.php y su style.css se mantienen a mano.
"""
import base64, json, shutil
import os
import re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
T = os.path.join(ROOT, 'tools')
tpl = open(os.path.join(T, 'forja.tpl.html'), encoding='utf-8').read()
# Sistema de diseño (tools/diseno.css) y tipografía propia: una sola fuente para las tres versiones
diseno = open(os.path.join(T, 'diseno.css'), encoding='utf-8').read().rstrip('\n')
FUENTES = ('archivo-latin.woff2', 'archivo-latin-ext.woff2')
assert tpl.count('/*__DISENO__*/') == 1 and '</' not in diseno
tpl = tpl.replace('/*__DISENO__*/', diseno)
for destino in (('forja-app', 'public', 'assets', 'fonts'), ('vercel-site', 'fonts')):
    os.makedirs(os.path.join(ROOT, *destino), exist_ok=True)
    for f in FUENTES + ('OFL.txt',): shutil.copy(os.path.join(T, 'fuentes', f), os.path.join(ROOT, *destino, f))
open(os.path.join(ROOT, 'forja-app', 'public', 'assets', 'diseno.css'), 'w', encoding='utf-8').write(diseno.replace('__FUENTES__', 'fonts/') + '\n')
plan = open(os.path.join(T, 'plan-data.json'), encoding='utf-8').read().strip()
# El motor de entrenamiento (tools/motor.js + catálogo) se inserta en la plantilla
motor = open(os.path.join(T, 'motor.js'), encoding='utf-8').read().rstrip('\n')
catalogo = json.dumps(json.load(open(os.path.join(T, 'ejercicios.json'), encoding='utf-8')), ensure_ascii=False, separators=(',', ':'))
# Regla de seguridad sobre dolor: una sola fuente para el navegador y para PHP
seg = json.load(open(os.path.join(T, 'seguridad.json'), encoding='utf-8'))
segjs = open(os.path.join(T, 'seguridad.js'), encoding='utf-8').read().rstrip('\n')
assert tpl.count('/*__SEGURIDAD__*/') == 1 and '</' not in segjs + json.dumps(seg)
tpl = tpl.replace('/*__SEGURIDAD__*/', segjs + '\n  const SEGURIDAD = crearSeguridad(' + json.dumps(seg, ensure_ascii=False, separators=(',', ':')) + ');')
open(os.path.join(ROOT, 'forja-app', 'data', 'seguridad.json'), 'w', encoding='utf-8').write(json.dumps(seg, ensure_ascii=False, indent=1) + '\n')
# el coach del servidor valida ejercicios con el mismo catálogo que el motor
shutil.copy(os.path.join(T, 'ejercicios.json'), os.path.join(ROOT, 'forja-app', 'data', 'ejercicios.json'))
# Generador, reglas y programas: PHP lee las mismas reglas (forja-app/src/motor_rutinas.php)
compacto = lambda f: json.dumps(json.load(open(os.path.join(T, f), encoding='utf-8')), ensure_ascii=False, separators=(',', ':'))
gen = open(os.path.join(T, 'generador.js'), encoding='utf-8').read().rstrip('\n'); gen = gen[:gen.index("if (typeof module !== 'undefined'")].rstrip('\n')
reglas, programas = compacto('reglas.json'), compacto('programas.json')
shutil.copy(os.path.join(T, 'reglas.json'), os.path.join(ROOT, 'forja-app', 'data', 'reglas.json'))
assert tpl.count('/*__MOTOR__*/') == 1 and '</' not in motor + catalogo + gen + reglas + programas
prog_ui = open(os.path.join(T, 'programas-ui.js'), encoding='utf-8').read().rstrip('\n')
assert tpl.count('  /*__PROGRAMAS_UI__*/') == 1 and '</script' not in prog_ui
tpl = tpl.replace('  /*__PROGRAMAS_UI__*/', prog_ui)
ui = open(os.path.join(T, 'motor-ui.js'), encoding='utf-8').read().rstrip('\n')
assert tpl.count('/*__MOTOR_UI__*/') == 1
tpl = tpl.replace('  /*__MOTOR_UI__*/', ui)
app = '\n'.join(open(os.path.join(T, f), encoding='utf-8').read().rstrip('\n') for f in ('modulos.js', 'app-ui.js', 'retencion-ui.js', 'editor-ui.js', 'nutricion-ui.js', 'descanso-ui.js', 'evolucion-ui.js', 'inicio-ui.js'))
assert tpl.count('  /*__APP_UI__*/') == 1 and '</script' not in app
tpl = tpl.replace('  /*__APP_UI__*/', app)
leer = lambda f: open(os.path.join(T, f), encoding='utf-8').read().rstrip('\n')
assert tpl.count('  /*__MODULOS_LOCAL__*/') == 1
tpl = tpl.replace('  /*__MODULOS_LOCAL__*/', leer('modulos-local.js'))
# Nutrición: cálculos + biblioteca de alimentos (tools/alimentos.py la crea a partir de la base del USDA)
nut = leer('nutricion.js'); nut = nut[:nut.index("if (typeof module !== 'undefined'")].rstrip('\n'); alimentos = compacto('alimentos.json')
assert '</' not in nut + alimentos
nut += '\n  const NUT = crearNutricion(' + alimentos + ');'
tpl = tpl.replace('/*__MOTOR__*/', nut + '\n' + motor + '\n  const MOTOR = crearMotor(' + catalogo + ');\n' + gen + '\n  const GEN = crearGenerador(MOTOR.CATALOGO, ' + reglas + ', ' + programas + ');')
full = tpl.replace('__PLAN__', plan)

os.makedirs(os.path.join(T, 'dist'), exist_ok=True)
artefacto = full
for f in FUENTES:   # el artefacto es un solo archivo: la tipografía va dentro
    with open(os.path.join(T, 'fuentes', f), 'rb') as fh: artefacto = artefacto.replace('__FUENTES__' + f, 'data:font/woff2;base64,' + base64.b64encode(fh.read()).decode())
open(os.path.join(T, 'dist', 'forja.html'), 'w', encoding='utf-8').write(artefacto)

# ---- Vercel: documento completo + metadatos PWA ----
HEAD = ('<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n')
PWA = ('<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0E1110">\n'
       '<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
       '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="RIR">\n'
       '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n')
anchor = '<meta name="claude:viewport-fit-sides"'
assert anchor in full, anchor
open(os.path.join(ROOT, 'vercel-site', 'index.html'), 'w', encoding='utf-8').write(HEAD + full.replace(anchor, PWA + anchor, 1).replace('__FUENTES__', 'fonts/'))

# ---- PHP: el cuerpo de app.php sale de la misma plantilla ----
m0 = full.index('<main>') + len('<main>'); m1 = full.index('</main>')
rest = full[full.index('<div class="rest" id="restBar"'):]; rest = rest[:rest.index('</div>') + 6]
open(os.path.join(ROOT, 'forja-app', 'src', 'app_body.html'), 'w', encoding='utf-8').write(
    '<!-- Generado por tools/build.py desde tools/forja.tpl.html. No editar a mano. -->\n' + full[m0:m1] + '</main>\n' + rest + '\n')

# ---- PHP: indicaciones que versiones anteriores escribían al adaptar por una molestia (para poder borrarlas) ----
shutil.copy(os.path.join(T, 'indicaciones-molestia.json'), os.path.join(ROOT, 'forja-app', 'data', 'indicaciones-molestia.json'))

# ---- PHP: el plan de la página pública toma los textos de tools/plan-data.json (una sola fuente) ----
rp = os.path.join(ROOT, 'forja-app', 'data', 'plan.json'); pub = json.load(open(rp, encoding='utf-8')); src = json.loads(plan)
for a, b_ in zip(pub['dias'], src['dias']):
    a.update(titulo=b_['t'], subtitulo=b_['s'], objetivo=b_['obj'], calentamiento=b_['wu'], claves=b_['k'], finisher=b_['fin'], frase=b_['fr'])
    assert len(a['ejercicios']) == len(b_['ex'])
    for x, y in zip(a['ejercicios'], b_['ex']): x['tecnica'] = y[7]
open(rp, 'w', encoding='utf-8').write(json.dumps(pub, ensure_ascii=False, indent=1) + '\n')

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
NEW = (leer('php-sync.js') + '\n' + leer('modulos-servidor.js')).split('\n')
a = idx('let sampleFn'); b = idx('// ---------- cuestionario'); js[a:b] = ['']
a = idx('function persistAllClear'); b = idx('function persistState') + 1; js[a:b] = ['']
a = idx('function loadLocal'); b = idx('// ---------- metrics'); js[a:b] = NEW
a = idx('let store'); js[a:a + 1] = ['']
code = '\n'.join(js).replace("const ICON = 'icons/icon-192.png'", "const ICON = 'assets/icons/icon-192.png'")
for bad in ('claude.', 'saveLocal', 'store.'):
    assert bad not in code, 'quedó código del artefacto en app.js: ' + bad
open(os.path.join(ROOT, 'forja-app', 'public', 'assets', 'app.js'), 'w', encoding='utf-8').write(code + '\n')
print('OK: tools/dist/forja.html, vercel-site/index.html, forja-app/public/assets/app.js')
