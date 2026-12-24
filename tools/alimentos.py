#!/usr/bin/env python3
"""Crea tools/alimentos.json: cada valor sale tal cual de la base del USDA (SR28); aquí solo se elige y se traduce el nombre.

Uso:  python3 -I tools/alimentos.py CARPETA_CON_FOOD_DES_Y_ABBREV
La carpeta no se guarda en el repositorio. Está, por ejemplo, en el paquete de npm fda-nutrient-database@1.0.2 (package/data).
tools/alimentos-lista.txt: número USDA | nombre en español | estado (c crudo, h cocido, l listo o envasado) | m si es habitual en la cocina mexicana
"""
import json, os, re, sys
T = os.path.dirname(os.path.abspath(__file__)); D = sys.argv[1]
def lee(f): return [[c.strip('~') for c in l.rstrip('\r\n').split('^')] for l in open(os.path.join(D, f), encoding='latin-1')]
des = {r[0]: r for r in lee('FOOD_DES.txt')}; ab = {r[0].zfill(5): r for r in lee('ABBREV.txt')}
FUENTE = {'nombre': 'USDA National Nutrient Database for Standard Reference, Release 28',
  'cita': 'US Department of Agriculture, Agricultural Research Service, Nutrient Data Laboratory. USDA National Nutrient Database for Standard Reference, Release 28. Version Current: September 2015.',
  'nota': 'Valores por 100 g de parte comestible. Son promedios de alimentos vendidos en Estados Unidos: una marca o receta mexicana puede ser distinta; si tienes la etiqueta, usa la etiqueta. Los platillos «de restaurante» son promedios de restaurantes mexicanos y latinos de Estados Unidos: la receta y la porción cambian mucho de un lugar a otro.'}
# Solo se traducen medidas caseras inequívocas; lo demás (onzas, kits, «NLEA serving») se omite y queda el registro en gramos
MED = [(r'^cup, sliced|^cup, slices', 'taza en rebanadas'), (r'^cup, (chopped|diced|quartered|cubes|chunks|pieces)|^cup,? +\(?1" pieces|^cup, 1" pieces', 'taza en trozos'), (r'^cup, grated', 'taza rallada'), (r'^cup, shredded', 'taza deshebrada o picada'),
  (r'^cup, crumbled', 'taza desmoronado'), (r'^cup, (mashed|pureed)', 'taza en puré'), (r'^cup, spaghetti', 'taza de espagueti'), (r'^cup, +cherry', None), (r'^cup, sections', 'taza en gajos'), (r'^cup, balls', 'taza en bolitas'),
  (r'^cup, +halves|^cup, halves', 'taza en mitades'), (r'^cup, whole', 'taza'), (r'^cup, +(pulp|drained)', 'taza'), (r'^cup, large curd', 'taza'), (r'^cup, solid', 'taza'), (r'^cup, ground', 'taza molida'), (r'^cup$', 'taza'),
  (r'^(tbsp|tablespoon)$', 'cucharada'), (r'^tsp$', 'cucharadita'), (r'^tortilla', 'tortilla'), (r'^enchilada', 'tortilla para enchilada'), (r'^slice', 'rebanada'), (r'^roll$', 'pieza'), (r'^(piece)$', 'pieza'),
  (r'^ear, small', 'elote chico'), (r'^ear, medium', 'elote mediano'), (r'^ear, +large', 'elote grande'), (r'^pad', 'penca'), (r'^chayote', 'chayote'), (r'^sprig', 'ramita'), (r'^flower', 'flor'), (r'^pepper', 'chile'), (r'^leaf', 'hoja'),
  (r'^cucumber', 'pepino'), (r'^grapes', None), (r'^fruit, without refuse', 'pieza sin cáscara ni hueso'), (r'^fruit, +\(2"', 'pieza'), (r'^fruit, +\(3"', 'pieza'), (r'^medium', 'pieza mediana'), (r'^extra large', 'pieza extragrande'), (r'^large', 'pieza grande'),
  (r'^Potato, large', 'papa grande'), (r'^sweetpotato', 'camote'), (r'^container, +\(6', 'envase de 170 g'), (r'^container, +\(8', 'envase de 227 g'), (r'^container$', 'envase de 170 g'), (r'^fillet', 'filete'), (r'^thigh, without skin', 'muslo sin piel'), (r'^link', 'pieza'), (r'^shell$', 'pieza'), (r'^drumstick', 'pierna'), (r'^serving, packet', 'sobre')]
def medidas(n, r):
    out = []
    for g, d in ((r[-5], r[-4]), (r[-3], r[-2])):
        m = re.match(r'^([\d.]+)\s+(.*)$', d)
        if not g or not m: continue
        for pat, es in MED:
            if re.match(pat, m[2], re.I):
                por = round(float(g) / float(m[1]), 1)
                if es and not any(x[0] == es for x in out): out.append([es, int(por) if por == int(por) else por])
                break
    return out
grupos, ali = [], []
for l in open(os.path.join(T, 'alimentos-lista.txt'), encoding='utf-8'):
    p = l.rstrip('\n').split('|')
    if not p[0]: continue
    if len(p) < 4: grupos.append(p[0]); continue
    n, nombre, estado, mx = p; r = ab[n]; num = lambda x: None if x == '' else float(x)
    # kcal, proteína, carbohidratos, grasa, fibra. Vacío en la base = sin dato (nunca cero)
    v = [num(r[3]), num(r[4]), num(r[7]), num(r[5]), num(r[8])]; v[0] = None if v[0] is None else int(v[0])
    x = {'id': 'u' + n, 'n': nombre, 'e': estado, 'g': len(grupos) - 1, 'v': v, 'u': medidas(n, r), 'd': des[n][2]}
    if n == '36050': x['u'] = [['enchilada', w] for _, w in x['u']]   # la medida es la pieza entera, no la tortilla
    if mx == 'm': x['mx'] = 1
    ali.append(x)
assert len({a['id'] for a in ali}) == len(ali) and len({a['n'] for a in ali}) == len(ali)
with open(os.path.join(T, 'alimentos.json'), 'w', encoding='utf-8') as f:
    f.write('{"fuente":' + json.dumps(FUENTE, ensure_ascii=False) + ',\n"grupos":' + json.dumps(grupos, ensure_ascii=False) + ',\n"alimentos":[\n' + ',\n'.join(json.dumps(a, ensure_ascii=False) for a in ali) + '\n]}\n')
print(len(ali), 'alimentos,', sum(1 for a in ali if a.get('mx')), 'habituales en México;', sum(1 for a in ali if not a['u']), 'solo en gramos')
