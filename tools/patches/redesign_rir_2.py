"""Segunda pasada del rediseño RIR: colores fijos restantes (CSS, gráficas JS) → tokens."""
import re, os
P = os.path.join(os.path.dirname(__file__), '..', 'forja.tpl.html')
t = open(P, encoding='utf-8').read()
a = t.index('<style>'); b = t.index('/* ===== RIR · capa de diseño')
css = t[a:b]
css = re.sub(r':root\{\n  --bg:#0B0B0C.*?\n\}\n', '', css, count=1, flags=re.S)       # tokens viejos
pr = css.index('@media print'); pe = css.index('\n}', pr) + 2
COLORED = {'#FF7A5C':'var(--p0)', '#7FB6FF':'var(--p1)', '#F0BB3F':'var(--p2)', '#D49A18':'var(--p2)', '#E9E6DD':'var(--fg)', '#F4F1EA':'var(--fg)'}
def lum(h):
    h = h.lstrip('#'); h = ''.join(c*2 for c in h) if len(h) == 3 else h
    r, g, b_ = (int(h[i:i+2], 16)/255 for i in (0, 2, 4)); return 0.2126*r + 0.7152*g + 0.0722*b_
def tok(m, prop):
    h = m.group(0)
    if h.upper() in COLORED: return COLORED[h.upper()]
    if h.lower() in ('#fff', '#ffffff', '#000', '#000000'): return h
    L = lum(h)
    if L > .55: return 'var(--fg2)'
    if L > .35: return 'var(--mut)'
    if L > .14: return 'var(--line-2)'
    if prop in ('border', 'border-color', 'stroke', 'outline') or prop.startswith('border'): return 'var(--line)'
    if L > .09: return 'var(--surface-2)'
    return 'var(--surface)'
def fixcss(c):
    out = []
    for decl in re.split(r'(;|\{|\})', c):
        m = re.match(r'\s*([a-z-]+)\s*:', decl)
        prop = m.group(1) if m else ''
        out.append(re.sub(r'#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b', lambda x: tok(x, prop), decl))
    return ''.join(out)
css = fixcss(css[:pr]) + css[pr:pe] + fixcss(css[pe:])
t = t[:a] + css + t[b:]
for x, y in [("'#2C2C31'","'var(--line)'"),("'#2B2B2F'","'var(--line)'"),("'#7FB6FF'","'var(--p1)'"),("'#D9A21B'","'var(--fg)'"),("'#8A6A16'","'var(--line-2)'"),
             ("'#F4F4F5'","'var(--fg)'"),("'#F4F1EA'","'var(--fg)'"),("'#E3AE2B'","'var(--done)'"),("'#6B5413'","'var(--line-2)'"),
             ("'Big Shoulders Display, sans-serif'","'Archivo, sans-serif'"),("'IBM Plex Mono, monospace'","'Archivo, sans-serif'"),
             ("c.style.background = full ? 'var(--gold)'","c.style.background = full ? 'var(--done)'"),
             ('<i style="background:var(--gold)"></i>Completo','<i style="background:var(--done)"></i>Completo'),('<i style="background:#6B5413"></i>','<i style="background:var(--line-2)"></i>')]:
    t = t.replace(x, y)
t = t.replace('.lead{font-size:18px;line-height:1.55;color:var(--fg2);max-width:34em}', '.hero p.lead,.lead{font-size:18px;line-height:1.55;color:var(--fg2);max-width:34em}')
t = t.replace('h1{font-size:clamp(40px,6.2vw,74px);', 'h1{font-size:clamp(40px,5.2vw,64px);')
t = t.replace('.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg)}', '.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);box-shadow:none}')
open(P, 'w', encoding='utf-8').write(t)
print('ok')
