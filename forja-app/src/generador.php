<?php
declare(strict_types=1);

// Generador de rutinas por reglas del método de hipertrofia.
// Cada ejercicio: [nombre, músculo, tipo (c=compuesto, a=accesorio, i=aislamiento), técnica, alternativa]
const POOL = [
    'pecho' => [
        ['Press inclinado con barra a 30°', 'Pecho superior', 'c', 'Escápulas retraídas; baja la barra a la clavícula con los codos a ~60°.', 'Smith inclinado'],
        ['Press plano con mancuernas', 'Pecho medio', 'c', 'Pausa de 1 s abajo con el pecho estirado; no choques las mancuernas arriba.', 'Press plano en máquina'],
        ['Fondos con torso inclinado', 'Pecho inferior', 'a', 'Torso adelante y codos algo abiertos; baja hasta sentir el estiramiento.', 'Press declinado en máquina'],
        ['Cruces en polea de abajo hacia arriba', 'Pecho superior', 'i', 'Poleas bajas, sube hacia el mentón y aprieta 1 s.', 'Aperturas inclinadas con mancuerna'],
        ['Aperturas en peck deck', 'Pecho', 'i', 'Codos ligeramente flexionados; abre hasta estirar y junta sin chocar.', 'Cruces en polea alta'],
    ],
    'espalda' => [
        ['Dominadas lastradas', 'Dorsal ancho', 'c', 'Baja con los brazos extendidos; lleva el pecho a la barra deprimiendo escápulas.', 'Jalón al pecho pesado'],
        ['Remo con barra', 'Espalda media', 'c', 'Torso a ~45°, espalda neutra; tira al ombligo y aprieta 1 s.', 'Remo en T con apoyo'],
        ['Remo con apoyo en el pecho', 'Dorsal · romboides', 'a', 'Lleva el codo hacia la cadera y deja estirar las escápulas adelante.', 'Remo sentado en polea'],
        ['Jalón al pecho, agarre neutro', 'Dorsal ancho', 'a', 'Inclínate apenas atrás; codos a las costillas, estira completo arriba.', 'Dominadas neutras asistidas'],
        ['Pullover en polea', 'Dorsal (aislado)', 'i', 'Brazos casi rectos, cadera atrás; estira arriba y lleva la cuerda a los muslos.', 'Pullover con mancuerna'],
    ],
    'hombro' => [
        ['Press militar sentado con mancuernas', 'Deltoides anterior y lateral', 'c', 'Respaldo a 80°, antebrazos verticales; baja a la altura de las orejas.', 'Press de hombro en máquina'],
        ['Elevación lateral en polea a una mano', 'Deltoides lateral', 'i', 'Cable por detrás del cuerpo; sube con el codo hasta la altura del hombro.', 'Laterales con mancuerna'],
        ['Pájaros en máquina', 'Deltoides posterior', 'i', 'Brazos casi rectos; empuja hacia afuera sin juntar escápulas.', 'Pájaros con mancuernas'],
        ['Elevaciones laterales con mancuernas', 'Deltoides lateral', 'i', 'Inclínate un poco adelante y lidera con el codo; rest-pause en la última serie.', 'Laterales en máquina'],
    ],
    'cuadriceps' => [
        ['Sentadilla libre o hack', 'Cuádriceps · glúteo', 'c', 'Por debajo del paralelo, rodillas siguiendo los pies, abdomen firme.', 'Péndulo o Smith'],
        ['Prensa de piernas, pies bajos', 'Cuádriceps', 'c', 'Pies bajos a la anchura de la cadera; baja sin despegar la pelvis.', 'Hack en máquina'],
        ['Sentadilla búlgara', 'Cuádriceps · glúteo', 'a', 'Torso erguido, paso corto; baja vertical con la rodilla por delante del pie.', 'Zancadas caminando'],
        ['Extensión de cuádriceps', 'Cuádriceps', 'i', 'Aprieta 1 s arriba y baja en 3 s; sin balancear la cadera.', 'Sissy squat asistida'],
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
        'Sentadilla libre o hack' => ['Prensa 45° con rango limitado (hasta 90°)', 'Cuádriceps', 'c', 'Para a 90° de flexión, sin rebote; empuja con todo el pie.', 'Prensa horizontal'],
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
        'Sentadilla libre o hack' => ['Prensa de piernas, pies bajos', 'Cuádriceps', 'c', 'Pelvis pegada al respaldo; no redondees abajo.', 'Hack en máquina'],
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

function gen_rx(string $tipo, string $nivel): array {
    $b = ['c' => [4, '6–10', '0–1', '3-1-1', '3 min'], 'a' => [4, '8–12', '0–1', '3-1-1', '2 min'], 'i' => [4, '12–15', '0', '2-1-1', '60–90 s']][$tipo];
    if ($nivel === 'principiante') { $b[0] = 3; $b[2] = $tipo === 'i' ? '1–2' : '2–3'; }
    if ($nivel === 'avanzado' && $tipo !== 'i') $b[0] = 5;
    if ($nivel === 'intermedio' && $tipo === 'a') $b[0] = 3;
    return $b;
}

function generar_rutina_reglas(array $p): array {
    $prios = $p['prio'] === 'brazos' ? ['biceps', 'triceps'] : [$p['prio']];
    $used = [];
    $pick = function (string $m, string $tipo) use (&$used): array {
        $list = array_values(array_filter(POOL[$m], fn($x) => $x[2] === $tipo)) ?: POOL[$m];
        $i = $used[$m . $tipo] = ($used[$m . $tipo] ?? -1) + 1;
        return $list[$i % count($list)];
    };
    $dias = [];
    foreach (SPLITS[$p['dias']] as [$nombre, $musculos]) {
        usort($musculos, fn($a, $b) => (int)in_array($b, $prios, true) <=> (int)in_array($a, $prios, true));
        $ej = [];
        foreach ($musculos as $m) {
            $isP = in_array($m, $prios, true);
            $big = in_array($m, ['pecho', 'espalda', 'cuadriceps', 'femoral'], true);
            $slots = $big ? ($isP ? ['c', 'c', 'a', 'i'] : ['c', 'a']) : ($isP ? ['c', 'a', 'i', 'i'] : ($m === 'hombro' ? ['i', 'i'] : ['i']));
            if ($p['nivel'] === 'principiante') $slots = $big ? ($isP ? ['c', 'a', 'i'] : ['c', 'a']) : ($isP ? ['c', 'i', 'i'] : ['i']);
            if ($m === 'pantorrilla') $slots = ['i', 'i'];
            foreach ($slots as $t) {
                $x = $pick($m, $t);
                if (isset(SWAP[$p['les']][$x[0]])) $x = SWAP[$p['les']][$x[0]];
                [$s, $r, $rir, $tempo, $desc] = gen_rx($x[2], $p['nivel']);
                foreach ($ej as $prev) if ($prev['nombre'] === $x[0]) continue 2;
                $ej[] = ['nombre' => $x[0], 'musculo' => $x[1], 'series' => $s, 'reps' => $r, 'rir' => $rir, 'tempo' => $tempo, 'descanso' => $desc, 'tecnica' => $x[3], 'alternativa' => $x[4]];
            }
        }
        $finisher = '';
        $pm = null;
        foreach ($musculos as $m) if (in_array($m, $prios, true)) { $pm = $m; break; }
        if ($pm && $p['nivel'] !== 'principiante') {
            $iso = array_values(array_filter(POOL[$pm], fn($x) => $x[2] === 'i'));
            $f = $iso ? end($iso) : POOL[$pm][0];
            $finisher = $f[0] . ' · FST-7: 7×10–15 con 30–45 s de descanso. Desde la semana 2.';
        }
        $dias[] = ['nombre' => $nombre, 'ejercicios' => array_slice($ej, 0, $p['nivel'] === 'principiante' ? ($p['dias'] <= 3 ? 8 : 7) : ($p['nivel'] === 'avanzado' ? ($p['dias'] <= 3 ? 10 : 9) : ($p['dias'] <= 3 ? 9 : 8))), 'finisher' => $finisher];
    }
    $notas = [
        $p['nivel'] === 'principiante' ? 'Rutina de inicio: 3 series por ejercicio, a 2–3 repeticiones del fallo.' : 'Rutina exigente de máxima hipertrofia: 4–5 series por ejercicio y cerca del fallo (RIR 0–1). Usa drop set, rest-pause o parciales en el último ejercicio de cada músculo desde la semana 2.',
        'Doble progresión: al llegar al tope del rango en todas las series, sube 2,5–5 %.',
        'Semana 1 con RIR 2–3; descarga cada 5–6 semanas con la mitad de las series.',
    ];
    if ($p['les'] !== 'ninguna') {
        $notas[] = 'Por tu molestia en ' . LES_LABEL[$p['les']] . ' cambié los ejercicios que la cargan. Si el dolor pasa de 3/10, usa la alternativa; si es agudo o persistente, consulta a un profesional de la salud.';
    }
    return [
        'nombre' => 'Plan ' . $p['dias'] . ' días · prioridad ' . PRIO_LABEL[$p['prio']],
        'resumen' => 'Nivel ' . $p['nivel'] . '. El músculo prioritario abre sus sesiones y recibe más series' . ($p['nivel'] !== 'principiante' ? ' y un finisher FST-7' : '') . '.',
        'dias' => $dias,
        'notas' => $notas,
    ];
}
