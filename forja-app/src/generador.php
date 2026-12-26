<?php
declare(strict_types=1);

// Generador de rutinas del servidor: formulario → perfil → MotorRutinas (mismas reglas y resultados que la app).
require_once __DIR__ . '/texto_seguro.php';
require_once __DIR__ . '/motor_rutinas.php';

const LES_LABEL = ['rodilla' => 'la rodilla', 'hombro' => 'el hombro', 'lumbar' => 'la zona lumbar'];
const EQUIPO_TXT = ['barra' => 'Barra', 'mancuernas' => 'Mancuernas', 'maquina' => 'Máquinas', 'polea' => 'Poleas', 'smith' => 'Multipower (Smith)', 'banda' => 'Bandas elásticas', 'banco' => 'Banco', 'dominadas' => 'Barra de dominadas', 'paralelas' => 'Paralelas'];
/** Prioridades de versiones anteriores que agrupaban varios músculos. */
const PRIO_ANTERIOR = ['espalda' => ['dorsal'], 'femoral' => ['femoral', 'gluteo'], 'brazos' => ['biceps', 'triceps']];

/** Valida y normaliza los parámetros. Acepta también los del formulario anterior (prio). */
function gen_params(array $in): array {
    $prios = $in['prioridades'] ?? null;
    if (!is_array($prios)) { $a = is_string($in['prio'] ?? null) ? $in['prio'] : ''; $prios = PRIO_ANTERIOR[$a] ?? ($a !== '' ? [$a] : []); }
    $equipo = is_array($in['equipo'] ?? null) ? array_values(array_filter($in['equipo'], 'is_string')) : null;
    if ($equipo !== null) $equipo = count(array_intersect(MotorRutinas::EQUIPO, $equipo)) === count(MotorRutinas::EQUIPO) ? null : array_values(array_unique(array_merge(['detalle'], $equipo)));
    $p = MotorRutinas::deArchivos()->perfil(array_merge($in, ['prioridades' => $prios, 'equipo' => $equipo, 'nivel' => $in['nivel'] ?? 'intermedio', 'dias' => $in['dias'] ?? 4, 'pausa' => !empty($in['pausa'])]));
    return $p;
}

function generar_rutina_reglas(array $p): array {
    $r = MotorRutinas::deArchivos()->generar(gen_params($p));
    if (($p['les'] ?? 'ninguna') !== 'ninguna' && !in_array(REGLA_DOLOR, $r['notas'], true) && !str_contains(implode(' ', $r['notas']), REGLA_DOLOR)) $r['notas'][] = REGLA_DOLOR;
    return $r;
}

/** Lo que la persona ya contestó en la app (sin datos de salud: esos nunca se guardan en el perfil). */
function perfil_guardado(int $uid): array {
    $s = db()->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0'); $s->execute([$uid]);
    $over = json_decode((string)$s->fetchColumn(), true)['over'] ?? [];
    $p = is_array($over['perfil'] ?? null) ? $over['perfil'] : []; $m = is_array($over['motor'] ?? null) ? $over['motor'] : [];
    unset($p['les'], $p['recup']);
    if (!$m) return $p;
    $eq = is_array($m['equipo'] ?? null) ? $m['equipo'] : null;
    if ($eq && !in_array('detalle', $eq, true)) $eq = array_merge($eq, ['banco', 'dominadas', 'paralelas']);   // listas anteriores: se daban por hechos
    return array_merge($p, array_intersect_key($m, ['nivel' => 1, 'dias' => 1]), ['equipo' => $eq]);
}
