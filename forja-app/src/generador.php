<?php
declare(strict_types=1);

// Generador de rutinas por reglas del método de hipertrofia.
require_once __DIR__ . '/texto_seguro.php';
// Cada ejercicio: [nombre, músculo, tipo (c=compuesto, a=accesorio, i=aislamiento), técnica, alternativa]
const POOL = [
    'pecho' => [
        ['Press inclinado con barra a 30°', 'Pecho superior', 'c', 'Escápulas retraídas; baja la barra a la clavícula con los codos a ~60°.', 'Smith inclinado'],
        ['Press plano con mancuernas', 'Pecho medio', 'c', 'Pausa de 1 s abajo con el pecho estirado; no choques las mancuernas arriba.', 'Press plano en máquina'],
        ['Fondos con torso inclinado', 'Pecho inferior', 'a', 'Torso adelante y codos algo abiertos; baja hasta sentir el estiramiento.', 'Press declinado en máquina'],
        ['Cruces en polea de abajo hacia arriba', 'Pecho superior', 'i', 'Poleas bajas, sube hacia el mentón y aprieta 1 s.', 'Aperturas inclinadas con mancuerna'],
        ['Aperturas en peck deck', 'Pecho', 'i', 'Codos ligeramente flexionados; abre hasta estirar y junta sin chocar.', 'Cruces en polea alta'],
        ['Press inclinado con mancuernas a 30°', 'Pecho superior', 'a', 'Baja hasta notar el pecho estirado; codos a 45–60°.', 'Press inclinado en máquina'],
    ],
    'espalda' => [
        ['Dominadas lastradas', 'Dorsal ancho', 'c', 'Baja con los brazos extendidos; lleva el pecho a la barra deprimiendo escápulas.', 'Jalón al pecho pesado'],
        ['Remo con barra', 'Espalda media', 'c', 'Torso a ~45°, espalda neutra; tira al ombligo y aprieta 1 s.', 'Remo en T con apoyo'],
        ['Remo con apoyo en el pecho', 'Dorsal · romboides', 'a', 'Lleva el codo hacia la cadera y deja estirar las escápulas adelante.', 'Remo sentado en polea'],
        ['Jalón al pecho, agarre neutro', 'Dorsal ancho', 'a', 'Inclínate apenas atrás; codos a las costillas, estira completo arriba.', 'Dominadas neutras asistidas'],
        ['Pullover en polea', 'Dorsal (aislado)', 'i', 'Brazos casi rectos, cadera atrás; estira arriba y lleva la cuerda a los muslos.', 'Pullover con mancuerna'],
        ['Remo con mancuerna a una mano', 'Dorsal · espalda baja del dorsal', 'a', 'Deja que el hombro baje para estirar y lleva el codo a la cadera.', 'Remo unilateral en máquina'],
        ['Jalón unilateral en polea', 'Dorsal ancho', 'i', 'Estira completo arriba y tira con el codo hacia el bolsillo.', 'Jalón con agarre neutro'],
    ],
    'hombro' => [
        ['Press militar sentado con mancuernas', 'Deltoides anterior y lateral', 'c', 'Respaldo a 80°, antebrazos verticales; baja a la altura de las orejas.', 'Press de hombro en máquina'],
        ['Elevación lateral en polea a una mano', 'Deltoides lateral', 'i', 'Cable por detrás del cuerpo; sube con el codo hasta la altura del hombro.', 'Laterales con mancuerna'],
        ['Pájaros en máquina', 'Deltoides posterior', 'i', 'Brazos casi rectos; empuja hacia afuera sin juntar escápulas.', 'Pájaros con mancuernas'],
        ['Elevaciones laterales con mancuernas', 'Deltoides lateral', 'i', 'Inclínate un poco adelante y lidera con el codo; rest-pause en la última serie.', 'Laterales en máquina'],
        ['Elevaciones laterales en máquina', 'Deltoides lateral', 'i', 'Hombro pegado al pad; sube con el codo y baja en 3 s.', 'Laterales en polea'],
    ],
    'cuadriceps' => [
        ['Sentadilla libre profunda', 'Cuádriceps · glúteo', 'c', 'Pirámide: sube el peso en cada serie. Por debajo del paralelo, rodillas siguiendo los pies, abdomen firme.', 'Sentadilla hack'],
        ['Prensa de piernas a 45°', 'Cuádriceps', 'c', 'Pies bajos a la anchura de la cadera; baja sin despegar la pelvis y para 1 s abajo.', 'Prensa horizontal'],
        ['Sentadilla hack o péndulo', 'Cuádriceps (vasto lateral)', 'a', 'Pies juntos y bajos para el vasto lateral; espalda pegada al respaldo.', 'Sentadilla perfecta inversa'],
        ['Sentadilla búlgara', 'Cuádriceps · glúteo', 'a', 'Torso erguido, paso corto; baja vertical con la rodilla por delante del pie.', 'Zancadas caminando'],
        ['Extensión de cuádriceps', 'Cuádriceps', 'i', 'Aprieta 1 s arriba y baja en 3 s; sin balancear la cadera.', 'Sissy squat asistida'],
        ['Sentadilla en Smith con talones elevados', 'Cuádriceps (vasto medial)', 'a', 'Talones sobre un disco, torso vertical; baja profundo.', 'Sentadilla perfecta inversa'],
    ],
    'femoral' => [
        ['Peso muerto rumano', 'Femoral · glúteo', 'c', 'Cadera atrás, barra pegada a las piernas, espalda neutra.', 'Rumano con mancuernas'],
        ['Curl femoral acostado', 'Femoral', 'i', 'Cadera pegada al banco; bajada de 3 s y contracción completa.', 'Curl femoral sentado'],
        ['Hip thrust', 'Glúteo mayor', 'a', 'Barbilla al pecho, tibias verticales arriba; pausa de 1 s.', 'Hip thrust en máquina'],
        ['Curl femoral sentado', 'Femoral', 'i', 'Inclínate adelante para estirar más el femoral; controla la subida.', 'Curl femoral acostado'],
    ],
    'biceps' => [
        ['Curl inclinado con mancuernas', 'Bíceps (cabeza larga)', 'i', 'Banco a 45–60°, brazos colgando atrás; sin balanceo.', 'Curl bayesiano en polea'],
        ['Curl con barra Z', 'Bíceps', 'i', 'Codos fijos a los costados; bajada controlada.', 'Curl en máquina predicador'],
        ['Curl martillo', 'Braquial · antebrazo', 'i', 'Agarre neutro, codos pegados.', 'Curl martillo en polea'],
    ],
    'triceps' => [
        ['Press francés con barra Z', 'Tríceps (cabeza larga)', 'i', 'Baja la barra por detrás de la cabeza; codos al techo.', 'Press francés en polea'],
        ['Extensión sobre la cabeza en polea', 'Tríceps (cabeza larga)', 'i', 'Codos junto a las orejas; estiramiento completo atrás.', 'Extensión con mancuerna'],
        ['Pushdown con cuerda', 'Tríceps (cabeza lateral)', 'i', 'Abre la cuerda abajo y bloquea 1 s; codos fijos.', 'Pushdown con barra V'],
    ],
    'pantorrilla' => [
        ['Pantorrilla de pie', 'Gastrocnemio', 'i', 'Pausa de 2 s abajo en estiramiento total; sin rebote.', 'Pantorrilla en prensa'],
        ['Pantorrilla sentado', 'Sóleo', 'i', 'Rodilla a 90°; pausa de 2 s abajo.', 'Pantorrilla en prensa'],
    ],
];

const SPLITS = [
    3 => [['Full body A', ['cuadriceps', 'pecho', 'espalda', 'hombro', 'femoral', 'biceps', 'triceps']], ['Full body B', ['femoral', 'espalda', 'pecho', 'cuadriceps', 'hombro', 'triceps', 'pantorrilla']], ['Full body C', ['cuadriceps', 'pecho', 'espalda', 'hombro', 'femoral', 'biceps', 'pantorrilla']]],
    4 => [['Torso A', ['pecho', 'espalda', 'hombro', 'biceps', 'triceps']], ['Pierna A', ['cuadriceps', 'femoral', 'pantorrilla']], ['Torso B', ['espalda', 'pecho', 'hombro', 'triceps', 'biceps']], ['Pierna B', ['femoral', 'cuadriceps', 'pantorrilla']]],
    5 => [['Empuje', ['pecho', 'hombro', 'triceps']], ['Tirón', ['espalda', 'biceps', 'hombro']], ['Pierna', ['cuadriceps', 'femoral', 'pantorrilla']], ['Torso', ['pecho', 'espalda', 'hombro', 'biceps', 'triceps']], ['Pierna y brazos', ['femoral', 'cuadriceps', 'biceps', 'triceps']]],
    6 => [['Empuje A', ['pecho', 'hombro', 'triceps']], ['Tirón A', ['espalda', 'biceps', 'hombro']], ['Pierna A', ['cuadriceps', 'femoral', 'pantorrilla']], ['Empuje B', ['pecho', 'hombro', 'triceps']], ['Tirón B', ['espalda', 'biceps', 'hombro']], ['Pierna B', ['femoral', 'cuadriceps', 'pantorrilla']]],
];

const SWAP = [
    'rodilla' => [
        'Sentadilla libre profunda' => ['Prensa 45° con rango limitado (hasta 90°)', 'Cuádriceps', 'c', 'Para a 90° de flexión, sin rebote; empuja con todo el pie.', 'Prensa horizontal'],
        'Sentadilla búlgara' => ['Puente de glúteo a una pierna', 'Glúteo', 'a', 'Tibia vertical arriba y pelvis nivelada; pausa de 1 s.', 'Hip thrust ligero'],
        'Extensión de cuádriceps' => ['Extensión de cuádriceps en rango corto', 'Cuádriceps', 'i', 'Solo en el tramo sin dolor (90°→45°), carga ligera, sin bloqueo.', 'Isométrico en prensa 3×30 s'],
    ],
    'hombro' => [
        'Press militar sentado con mancuernas' => ['Press en máquina con agarre neutro', 'Deltoides anterior', 'c', 'Recorrido hasta la barbilla; sin dolor en la parte de adelante del hombro.', 'Elevación frontal con disco ligera'],
        'Fondos con torso inclinado' => ['Press declinado en máquina', 'Pecho inferior', 'a', 'Recorrido controlado, escápulas atrás.', 'Cruces en polea alta'],
        'Press inclinado con barra a 30°' => ['Press inclinado con mancuernas, agarre neutro', 'Pecho superior', 'c', 'Codos a 45°, baja solo hasta donde no moleste.', 'Press inclinado en máquina'],
    ],
    'lumbar' => [
        'Remo con barra' => ['Remo con apoyo en el pecho', 'Espalda media', 'c', 'Pecho apoyado; tira al abdomen sin cargar la zona lumbar.', 'Remo sentado en polea'],
        'Peso muerto rumano' => ['Curl femoral nórdico asistido', 'Femoral', 'c', 'Cadera extendida, baja lento con ayuda de una banda.', 'Curl femoral acostado'],
        'Sentadilla libre profunda' => ['Prensa de piernas a 45°', 'Cuádriceps', 'c', 'Pelvis pegada al respaldo; no redondees abajo.', 'Hack en máquina'],
    ],
];

const PRIO_LABEL = ['pecho' => 'pecho', 'espalda' => 'espalda', 'hombro' => 'hombros', 'cuadriceps' => 'cuádriceps', 'femoral' => 'femoral y glúteo', 'brazos' => 'brazos'];
const LES_LABEL = ['rodilla' => 'la rodilla', 'hombro' => 'el hombro', 'lumbar' => 'la zona lumbar'];

/** Valida y normaliza los parámetros del formulario. */
function gen_params(array $in): array {
    $dias = (int)($in['dias'] ?? 5);
    $nivel = (string)($in['nivel'] ?? 'intermedio');
    $prio = (string)($in['prio'] ?? 'pecho');
    $les = (string)($in['les'] ?? 'ninguna');
    return [
        'dias' => in_array($dias, [3, 4, 5, 6], true) ? $dias : 5,
        'nivel' => in_array($nivel, ['principiante', 'intermedio', 'avanzado'], true) ? $nivel : 'intermedio',
        'prio' => array_key_exists($prio, PRIO_LABEL) ? $prio : 'pecho',
        'les' => in_array($les, ['ninguna', 'rodilla', 'hombro', 'lumbar'], true) ? $les : 'ninguna',
    ];
}

const GEN_BASE = ['principiante' => 10, 'intermedio' => 14, 'avanzado' => 18];
const GEN_CAP = ['principiante' => 8, 'intermedio' => 11, 'avanzado' => 12];
const GEN_SESS = ['principiante' => 18, 'intermedio' => 26, 'avanzado' => 30];
const GEN_ORDER = ['pecho' => ['c', 'a', 'i', 'c', 'i'], 'espalda' => ['c', 'a', 'i', 'c', 'a', 'i'], 'hombro' => ['i', 'c', 'i', 'i'], 'cuadriceps' => ['c', 'c', 'a', 'i', 'a'], 'femoral' => ['c', 'i', 'a', 'i'], 'biceps' => ['i', 'i', 'i'], 'triceps' => ['i', 'i', 'a'], 'pantorrilla' => ['i', 'i']];
const CHARRO = ['Sentadilla libre profunda', 'Prensa de piernas a 45°', 'Sentadilla hack o péndulo', 'Extensión de cuádriceps'];

/** Prescripción por tipo: compuestos nunca al fallo, aislamientos cerca. */
function gen_rx(string $tipo, string $nivel): array {
    $b = ['c' => [4, '6–10', '1–2', '3-1-1', '3 min'], 'a' => [3, '8–12', '1', '3-1-1', '2 min'], 'i' => [3, '10–15', '0–1', '2-1-2', '75 s']][$tipo];
    if ($nivel === 'principiante') { $b[2] = $tipo === 'i' ? '1–2' : '2–3'; $b[4] = $tipo === 'c' ? '2,5 min' : ($tipo === 'a' ? '2 min' : '60 s'); }
    return $b;
}

/** Series semanales objetivo por músculo. */
function gen_objetivo(string $m, array $p, array $prios): int {
    $v = GEN_BASE[$p['nivel']];
    if ($m === 'biceps' || $m === 'triceps') $v -= 4;
    if ($m === 'pantorrilla') $v = 8;
    if (in_array($m, $prios, true)) $v += 4;
    return $v;
}

function generar_rutina_reglas(array $p): array {
    $prios = $p['prio'] === 'brazos' ? ['biceps', 'triceps'] : [$p['prio']];
    $split = SPLITS[$p['dias']];
    $freq = [];
    foreach ($split as [, $ms]) foreach ($ms as $m) $freq[$m] = ($freq[$m] ?? 0) + 1;
    $occ = [];
    $lim = $p['nivel'] === 'principiante' ? ($p['dias'] <= 3 ? 8 : 7) : ($p['nivel'] === 'avanzado' ? ($p['dias'] <= 3 ? 10 : 9) : ($p['dias'] <= 3 ? 9 : 8));
    $find = function (string $nombre): ?array { foreach (POOL as $list) foreach ($list as $x) if ($x[0] === $nombre) return $x; return null; };
    $dias = [];
    foreach ($split as $di => [$nombre, $musculos]) {
        usort($musculos, fn($a, $b) => (int)in_array($b, $prios, true) <=> (int)in_array($a, $prios, true));
        $bud = [];
        foreach ($musculos as $m) $bud[$m] = min(GEN_CAP[$p['nivel']], (int)round(gen_objetivo($m, $p, $prios) / ($freq[$m] ?? 1)));
        $tot = array_sum($bud); $cap = GEN_SESS[$p['nivel']];
        if ($tot > $cap) {
            $fixed = 0; foreach ($bud as $m => $v) if (in_array($m, $prios, true)) $fixed += $v;
            $sc = max(0.3, ($cap - $fixed) / max(1, $tot - $fixed));
            foreach ($bud as $m => $v) if (!in_array($m, $prios, true)) $bud[$m] = max($v > 0 ? 3 : 0, (int)round($v * $sc));
        }
        $ej = [];
        foreach ($musculos as $m) {
            $k = $occ[$m] = isset($occ[$m]) ? $occ[$m] + 1 : 0;
            $budget = $bud[$m];
            $charro = $m === 'cuadriceps' && $k % 2 === 0 && $musculos[0] === 'cuadriceps' && !in_array($p['les'], ['rodilla', 'lumbar'], true);
            $seq = $charro ? array_map($find, CHARRO) : null;
            $types = GEN_ORDER[$m] ?? ['i'];
            $cnt = ['c' => 0, 'a' => 0, 'i' => 0];
            $n = $seq ? count($seq) : count($types);
            for ($s = 0; $budget > 0 && $s < $n; $s++) {
                if ($seq) $x = $seq[$s];
                else { $tp = $types[$s]; $list = array_values(array_filter(POOL[$m], fn($y) => $y[2] === $tp)) ?: POOL[$m]; $x = $list[($k + $cnt[$tp]++) % count($list)]; }
                if (isset(SWAP[$p['les']][$x[0]])) $x = SWAP[$p['les']][$x[0]];
                foreach ($ej as $prev) if ($prev['nombre'] === $x[0]) continue 2;
                [, $r, $rir, $tempo, $desc] = gen_rx($x[2], $p['nivel']);
                $sets = min($p['nivel'] === 'principiante' ? 3 : 4, $x[2] === 'c' ? 4 : 3, $budget);
                if ($budget - $sets === 1) $sets++;
                if ($sets < 2) break;
                $budget -= $sets;
                $tec = $x[3];
                if ($charro && $x[0] === 'Sentadilla libre profunda') $tec = 'Estilo Charro Lomelí: pirámide subiendo el peso en cada serie (12-10-10-8), por debajo del paralelo. Después prensa, hack y extensiones.';
                $ej[] = ['nombre' => $x[0], 'musculo' => $x[1], 'series' => $sets, 'reps' => $r, 'rir' => $rir, 'tempo' => $tempo, 'descanso' => $desc, 'tecnica' => $tec, 'alternativa' => $x[4]];
            }
        }
        $finisher = '';
        $pm = null;
        foreach ($musculos as $m) if (in_array($m, $prios, true)) { $pm = $m; break; }
        if ($pm && $p['nivel'] !== 'principiante' && !in_array($pm, seguridad()['zonas_sin_finisher'][$p['les']] ?? [], true)) {
            $iso = array_values(array_filter(POOL[$pm], fn($x) => $x[2] === 'i'));
            $f = $iso ? end($iso) : POOL[$pm][0];
            $finisher = $f[0] . ' · FST-7: 7×10–15 con 30–45 s de descanso, sin llegar al fallo. Desde la semana 2.';
        }
        $dias[] = ['nombre' => $nombre, 'ejercicios' => array_slice($ej, 0, $lim + 1), 'finisher' => $finisher];
    }
    $notas = [
        'Series repartidas por músculo: ' . GEN_BASE[$p['nivel']] . ' series semanales de base y +4 para tu prioridad, con un máximo de ' . GEN_CAP[$p['nivel']] . ' por músculo y sesión.',
        $p['nivel'] === 'principiante' ? 'Compuestos a 2–3 repeticiones del fallo y aislamientos a 1–2.' : 'Compuestos a RIR 1–2 (nunca al fallo) y aislamientos a RIR 0–1. La semana 1 deja 2 repeticiones más y la semana 2, una más.',
        'Doble progresión: al llegar al tope del rango en todas las series, sube 2,5–5 % de carga.',
    ];
    foreach ($dias as $d) foreach ($d['ejercicios'] as $e) if (str_starts_with($e['tecnica'], 'Estilo Charro')) { $notas[] = 'Los días de cuádriceps siguen el orden del Charro Lomelí: sentadilla profunda en pirámide, prensa, hack y extensiones.'; break 2; }
    if ($p['les'] !== 'ninguna') {
        $notas[] = 'Por tu molestia en ' . LES_LABEL[$p['les']] . ' cambié los ejercicios que la cargan. ' . REGLA_DOLOR;
    }
    return [
        'nombre' => 'Plan ' . $p['dias'] . ' días · prioridad ' . PRIO_LABEL[$p['prio']],
        'resumen' => 'Nivel ' . $p['nivel'] . '. El músculo prioritario abre sus sesiones y recibe más series' . ($p['nivel'] !== 'principiante' ? ' y un finisher FST-7' : '') . '.',
        'dias' => $dias,
        'notas' => $notas,
    ];
}
