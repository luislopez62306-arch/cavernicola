"""Lleva el rediseño RIR al style.css de la app PHP: colores fijos → tokens, sin mayúsculas, y añade la capa RIR."""
import re, os
H = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(H, '..', '..', 'forja-app', 'public', 'assets', 'style.css')
COLORED = {'#FF7A5C':'var(--p0)', '#7FB6FF':'var(--p1)', '#F0BB3F':'var(--p2)', '#D49A18':'var(--p2)', '#E3AE2B':'var(--gold)', '#FFD36B':'var(--gold)'}
def lum(h):
    h = h.lstrip('#'); h = ''.join(c*2 for c in h) if len(h) == 3 else h
    r, g, b = (int(h[i:i+2], 16)/255 for i in (0, 2, 4)); return 0.2126*r + 0.7152*g + 0.0722*b
def tok(h, prop):
    if h.upper() in COLORED: return COLORED[h.upper()]
    if h.lower() in ('#fff', '#ffffff', '#000', '#000000'): return h
    L = lum(h)
    if L > .55: return 'var(--fg2)'
    if L > .35: return 'var(--mut)'
    if L > .14: return 'var(--line-2)'
    if prop.startswith('border') or prop in ('stroke', 'outline'): return 'var(--line)'
    return 'var(--surface-2)' if L > .09 else 'var(--surface)'
def fixcss(c):
    out = []
    for d in re.split(r'(;|\{|\})', c):
        m = re.match(r'\s*([a-z-]+)\s*:', d); prop = m.group(1) if m else ''
        d = re.sub(r'#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b', lambda x: tok(x.group(0), prop), d)
        out.append(d)
    c = ''.join(out)
    c = re.sub(r'rgba\(227,\s*174,\s*43,\s*(\.?\d+)\)', lambda m: 'color-mix(in srgb,var(--gold) %d%%,transparent)' % round(float(m.group(1))*100), c)
    c = re.sub(r'rgba\(255,\s*255,\s*255,\s*(\.?\d+)\)', lambda m: 'color-mix(in srgb,var(--fg) %s%%,transparent)' % (round(float(m.group(1))*1000)/10), c)
    c = re.sub(r'text-transform:\s*uppercase;?', '', c)
    return re.sub(r'letter-spacing:\s*\.\d+em;?', '', c)
c = open(P, encoding='utf-8').read()
c = re.sub(r':root\{[^}]*\}', '', c, count=1)
if '@media print' in c:
    a = c.index('@media print'); b = c.index('\n}', a) + 2
    c = fixcss(c[:a]) + c[a:b] + fixcss(c[b:])
else:
    c = fixcss(c)
c = c.rstrip() + '\n\n' + open(os.path.join(H, 'rir-layer.css'), encoding='utf-8').read() + '\n' + open(os.path.join(H, 'premium-layer.css'), encoding='utf-8').read() + '\n' + open(os.path.join(H, 'rir-layer-php.css'), encoding='utf-8').read()
open(P, 'w', encoding='utf-8').write(c)
print('ok')
