"""Rutina v2: plan del grupo B (evidencia) + día 2 estilo Charro Lomelí + técnicas sugeridas.
Actualiza tools/plan-data.json y forja-app/data/plan.json."""
import json, os, re, copy
R = os.path.join(os.path.dirname(__file__), '..', '..')
SP = '/tmp/claude-0/-home-user-cavernicola/f3b85a7e-2284-5607-b8ca-ddad7b17b76d/scratchpad/'
B = json.load(open(SP + 'plan-propuesto.json', encoding='utf-8'))
txt = open(SP + 'charro-lomeli.md', encoding='utf-8').read()
blocks = re.findall(r'```json\n(.*?)```', txt, re.S)
D2 = json.loads(blocks[0])
inv = json.loads(blocks[1])

plan = copy.deepcopy(B)
for d in plan['dias']:
    for e in d['ex']:
        while len(e) < 11: e.append(False if len(e) == 9 else '')
        if e[10] == 'comp': e[10] = ''          # compuestos: sin técnica sugerida
        e[9] = bool(e[9])
    if d['n'] == 1: d['fin'] = ''
D2['n'] = 2; D2['t'] = 'Pierna · cuádriceps'
D2['s'] = '+ Femoral + Pantorrilla · estilo Charro Lomelí'
plan['dias'][1] = D2
# día 5: alternativa de la Smith = sentadilla perfecta inversa del Charro
for e in plan['dias'][4]['ex']:
    if e[0].startswith('Sentadilla en Smith'): e[8] = inv[0]
plan['sem'] = [
    [1, 'Adaptación', 'RIR +2 sobre el objetivo · sin finishers. Encuentra tus pesos de trabajo.', 45],
    [2, 'Acumulación', 'RIR +1 sobre el objetivo · entran los finishers, sin llegar al fallo.', 58],
    [3, 'Progresión', 'RIR objetivo · doble progresión: +reps y luego +2,5–5 % de carga.', 70],
    [4, 'Sobrecarga', '+1 serie en el primer ejercicio de cada día · variantes en los accesorios.', 84],
    [5, 'Pico', 'Compuestos a RIR 1–2, aislamientos a RIR 0 · ejercicio extra en los días prioritarios.', 100],
    [6, 'Descarga', '50 % de las series · RIR 3–4 · misma carga o 10 % menos · sin técnicas.', 32],
]
json.dump(plan, open(os.path.join(R, 'tools/plan-data.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# PHP: formato largo
P = os.path.join(R, 'forja-app/data/plan.json'); php = json.load(open(P, encoding='utf-8'))
old = {d['n']: d for d in php['dias']}
nd = []
for d in plan['dias']:
    o = old.get(d['n'], {})
    nd.append({**o, 'n': d['n'], 'titulo': d['t'], 'subtitulo': d['s'], 'duracion': d['dur'], 'prioridad': d['p'],
               'objetivo': d['obj'], 'calentamiento': d['wu'], 'claves': d['k'], 'finisher': d['fin'], 'frase': d['fr'],
               'ejercicios': [{'nombre': e[0], 'musculo': e[1], 'series': e[2], 'reps': e[3], 'rir': e[4], 'tempo': e[5],
                               'descanso': e[6], 'tecnica': e[7], 'alternativa': e[8], 'mejora': e[9], 'tech': e[10]} for e in d['ex']]})
php['dias'] = nd
for w, s in zip(php['progresion'], plan['sem']): w['fase'] = s[1]; w['detalle'] = s[2]
json.dump(php, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', sum(len(d['ex']) for d in plan['dias']), 'ejercicios')
