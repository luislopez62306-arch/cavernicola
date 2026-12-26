<?php
declare(strict_types=1);
// Autorización explícita y revocable para datos de salud (medidas corporales y molestias/lesiones).
// Sin ella: lo ya guardado se conserva pero no se muestra ni se usa, y no se guarda nada nuevo.
// Cambiar SALUD_VERSION (porque cambia el texto o el uso) vuelve a pedir la autorización.

const SALUD_VERSION = '1';
const SALUD_TEXTO = 'Autorizo que se guarden y usen mis medidas corporales (peso y contornos) y la molestia o lesión que indique, solo para mostrar mi progreso y adaptar mis rutinas. Si pido una rutina al coach IA, la molestia se envía a Anthropic, su proveedor. Puedo retirar esta autorización y borrar estos datos cuando quiera.';

// Autorización aparte para sueño, agujetas, cansancio y molestias marcadas en un ejercicio (fase 2A)
const RECUP_VERSION = '1';
const RECUP_TEXTO = 'Autorizo que se guarden y usen mis respuestas sobre sueño, agujetas y cansancio, y las molestias que marque en un ejercicio, solo para mostrarme avisos y sugerencias de entrenamiento. No es un diagnóstico médico. Puedo retirar esta autorización y borrar estos datos cuando quiera.';

// El coach IA: enviar mensajes y registro al proveedor es una decisión aparte
const COACH_VERSION = '1';
const COACH_TEXTO = 'Autorizo que mis mensajes al coach, las notas que guarde en su memoria, mi rutina y mi registro de entrenamiento se envíen a Anthropic, su proveedor de IA, para responderme. Si además autoricé los datos de salud o de recuperación, también las molestias y el cansancio que mencione o marque. No se envían mi nombre, mi correo ni mis medidas corporales. Puedo retirar esta autorización y borrar la conversación cuando quiera.';

// Módulos opcionales (fase 7). Cada uno se autoriza por separado, y compartirlo con el proveedor de IA es otra decisión distinta.
const NUTRI_TEXTO = 'Autorizo que se guarden y usen los alimentos, el agua y los objetivos que anote, solo para mostrarme mi diario y sus resúmenes. No es una dieta ni un consejo médico. No se envían a ningún proveedor de IA salvo que lo autorice aparte. Puedo retirar esta autorización y borrar estos datos cuando quiera.';
const DESCANSO_TEXTO = 'Autorizo que se guarden y usen las horas de sueño y mis respuestas sobre descanso, fatiga, estrés y músculos cargados, solo para mostrarme tendencias y proponerme sesiones más ligeras. Son impresiones mías, no mediciones ni un diagnóstico. No se envían a ningún proveedor de IA salvo que lo autorice aparte. Puedo retirar esta autorización y borrar estos datos cuando quiera.';
const FOTOS_TEXTO = 'Autorizo que se guarden mis fotografías de progreso en el servidor de esta app, de forma privada, solo para que yo las vea y las compare. Nadie las analiza de forma automática y no se envían a ningún proveedor de IA. Puedo retirar esta autorización y borrarlas cuando quiera.';
const COACH_NUTRI_TEXTO = 'Autorizo además que un resumen de mi alimentación (promedios de los últimos 7 y 28 días y mis objetivos, sin la lista de alimentos) se envíe a Anthropic, el proveedor del coach IA, para que me lo explique. Puedo retirarlo cuando quiera.';
const COACH_DESCANSO_TEXTO = 'Autorizo además que un resumen de mi descanso (promedios semanales de sueño, fatiga, estrés y músculos cargados), y lo que le escriba al coach sobre él, se envíe a Anthropic, el proveedor del coach IA, para que me lo explique. Puedo retirarlo cuando quiera.';
/** tipo => [versión, texto]. Subir la versión vuelve a pedir la autorización. */
const CONSENTIMIENTOS = [
    'salud' => [SALUD_VERSION, SALUD_TEXTO], 'recuperacion' => [RECUP_VERSION, RECUP_TEXTO], 'coach' => [COACH_VERSION, COACH_TEXTO],
    'nutricion' => ['1', NUTRI_TEXTO], 'descanso' => ['1', DESCANSO_TEXTO], 'fotos' => ['1', FOTOS_TEXTO],
    'coach_nutri' => ['1', COACH_NUTRI_TEXTO], 'coach_descanso' => ['1', COACH_DESCANSO_TEXTO],
];

// Texto libre que habla de salud o de recuperación (coach y sus notas)
const PATRON_SALUD = '/(duele|duelen|dolor|dolió|lesi[oó]n|molesti|molesta|pinchazo|hormigueo|hernia|tendin|rotura|esguince|operaci|operad|embaraz|hipertensi|presi[oó]n alta|diabet|card[ií]ac|medicamento|medicaci)/iu';
const PATRON_RECUP = '/(cansad|cansancio|agujeta|fatig|agotad|dormid|dorm[ií]|sue[ñn]o|estr[eé]s)/iu';
const PATRON_NUTRI = '/(calor[ií]a|kcal|prote[ií]na|carbohidrato|grasa|fibra|dieta|aliment|comida|comer|com[ií]|desayun|cen[ao]|hidrat|agua)/iu';

function consentimiento(int $uid, string $tipo, string $version): bool {
    $s = db()->prepare('SELECT otorgado, version FROM consentimientos WHERE usuario_id = ? AND tipo = ? ORDER BY id DESC LIMIT 1');
    $s->execute([$uid, $tipo]);
    $f = $s->fetch();
    return $f && (int)$f['otorgado'] === 1 && $f['version'] === $version;
}
function consentimiento_salud(int $uid): bool { return consentimiento($uid, 'salud', SALUD_VERSION); }
function consentimiento_recup(int $uid): bool { return consentimiento($uid, 'recuperacion', RECUP_VERSION); }
function consentimiento_registrar(int $uid, bool $otorgado, string $tipo = 'salud'): void {
    db()->prepare('INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, ?, ?, ?, ?)')
        ->execute([$uid, $tipo, CONSENTIMIENTOS[$tipo][0], $otorgado ? 1 : 0, now()]);
    log_evento('consentimiento_' . $tipo, ['usuario' => $uid, 'otorgado' => $otorgado]);
}

/** Claves del plan que guardan respuestas de recuperación o molestias (ready| = «¿Cómo llegas hoy?»). */
function es_recuperacion($k): bool { return is_string($k) && preg_match('/^(rec|dolor|ready)\|/', $k) === 1; }
function sin_recuperacion(array $over): array { return array_filter($over, fn($k) => !es_recuperacion($k), ARRAY_FILTER_USE_KEY); }

/** Aplica $cambio a cada plan guardado (el actual y los de las copias anteriores). Dentro de una transacción. */
function cambiar_planes(PDO $pdo, int $uid, callable $cambio): void {
    $limpiar = function (string $json) use ($cambio): string {
        $d = json_decode($json);
        foreach ([$d, $d->w0 ?? null] as $plan) if (is_object($plan)) $cambio($plan);
        return json_encode($d, JSON_UNESCAPED_UNICODE);
    };
    $s = $pdo->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0'); $s->execute([$uid]);
    if (($j = $s->fetchColumn()) !== false) $pdo->prepare('UPDATE progreso SET datos = ? WHERE usuario_id = ? AND semana = 0')->execute([$limpiar($j), $uid]);
    $s = $pdo->prepare('SELECT id, datos FROM progreso_historial WHERE usuario_id = ?'); $s->execute([$uid]);
    foreach ($s->fetchAll() as $f) $pdo->prepare('UPDATE progreso_historial SET datos = ? WHERE id = ?')->execute([$limpiar($f['datos']), $f['id']]);
}
function quitar_recuperacion(object $plan): void {
    if (isset($plan->over) && is_object($plan->over)) foreach (array_keys(get_object_vars($plan->over)) as $k) if (es_recuperacion($k)) unset($plan->over->$k);
}
/** Quita la marca de cansancio de las sesiones guardadas; la sesión de entrenamiento se conserva. */
function quitar_marcas_cansancio(PDO $pdo, int $uid): void {
    $s = $pdo->prepare('SELECT clave, datos FROM entrenos WHERE usuario_id = ? AND datos LIKE ?'); $s->execute([$uid, '%"c":1%']);
    foreach ($s->fetchAll() as $f) {
        $d = json_decode($f['datos']);
        if (!is_object($d)) continue;
        $d->c = 0;
        $pdo->prepare('UPDATE entrenos SET datos = ? WHERE usuario_id = ? AND clave = ?')->execute([json_encode($d, JSON_UNESCAPED_UNICODE), $uid, $f['clave']]);
    }
}
/** Marca para que los demás dispositivos borren lo pendiente, y obliga a recargar antes de volver a escribir. */
function marcar_borrado(PDO $pdo, int $uid, array $marcas): void {
    foreach ($marcas as $tipo) $pdo->prepare('INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, ?, ?, 0, ?)')->execute([$uid, $tipo, '1', now()]);
    $pdo->prepare('UPDATE usuarios SET gen = gen + 1 WHERE id = ?')->execute([$uid]);
}
function marca_de(int $uid, string $tipo): int {
    $s = db()->prepare('SELECT MAX(id) FROM consentimientos WHERE usuario_id = ? AND tipo = ?'); $s->execute([$uid, $tipo]);
    return (int)$s->fetchColumn();
}
/** Rutinas generadas contando cómo se recuperaba: se borra la respuesta y los textos que la mencionan. Las series no cambian. */
function rutina_sin_recup(array $d): array {
    unset($d['recup']);
    foreach (['notas', 'motivo', 'avisos'] as $c) if (isset($d[$c])) $d[$c] = array_values(array_filter((array)$d[$c], fn($t) => !preg_match('/recuperart|recuperas|recuperaci[oó]n/iu', (string)$t)));
    return $d;
}
function limpiar_rutinas_recup(PDO $pdo, int $uid): void {
    $s = $pdo->prepare('SELECT id, parametros, datos FROM rutinas WHERE usuario_id = ?'); $s->execute([$uid]);
    foreach ($s->fetchAll() as $f) {
        $p = json_decode($f['parametros'], true);
        if (!is_array($p) || ($p['recup'] ?? 'sin') === 'sin') continue;
        unset($p['recup']);
        $pdo->prepare('UPDATE rutinas SET parametros = ?, datos = ? WHERE id = ?')->execute([json_encode($p), json_encode(rutina_sin_recup(json_decode($f['datos'], true) ?: []), JSON_UNESCAPED_UNICODE), $f['id']]);
    }
}
function borrar_datos_recup(int $uid): void {
    db_tx(function (PDO $pdo) use ($uid): void {
        $s = $pdo->prepare('SELECT gen FROM usuarios WHERE id = ?' . for_update()); $s->execute([$uid]);
        cambiar_planes($pdo, $uid, 'quitar_recuperacion');
        quitar_marcas_cansancio($pdo, $uid);
        limpiar_rutinas_recup($pdo, $uid);
        olvidar_respuestas_ia($pdo, $uid);
        olvidar_conversacion($pdo, $uid, [PATRON_RECUP, PATRON_SALUD]);
        marcar_borrado($pdo, $uid, ['recup_borrado']);
    });
    log_evento('datos_recuperacion_borrados', ['usuario' => $uid]);
}

/** Cuántas mediciones hay guardadas (se muestre o no). */
function mediciones_guardadas(int $uid): int {
    require_once __DIR__ . '/mediciones.php';
    mediciones_al_dia($uid);
    return mediciones_total(db(), $uid);
}

// ---------- textos derivados de una molestia ----------
/** Indicaciones que los generadores (servidor y app) escribían solo al adaptar por una molestia. */
function indicaciones_molestia(): array {
    static $todas = null;
    if ($todas !== null) return $todas;
    // Las escribían los generadores anteriores a la fase 6B; el actual no cambia el texto de un ejercicio por una molestia
    return $todas = (array)json_decode((string)file_get_contents(__DIR__ . '/../data/indicaciones-molestia.json'), true, 8, JSON_THROW_ON_ERROR);
}

function es_texto_salud($t, array $propias = []): bool {
    if (!is_string($t) || $t === '') return false;
    return in_array($t, $propias, true) || in_array($t, indicaciones_molestia(), true) || preg_match('/molesti|dolor|lesi[oó]n|lesionad/iu', $t) === 1;
}

/** La rutina sin los textos que explican la molestia (los ejercicios ya cambiados se conservan). */
function rutina_sin_salud(array $d, string $origen): array {
    // Se escribe siempre por índice sobre $d: un foreach por referencia sobre "$d['dias'] ?? []" trabaja en una copia.
    $ia = $origen === 'ia';
    unset($d['notas'], $d['salud']); $d['resumen'] = '';
    foreach (['motivo', 'avisos'] as $c) if (isset($d[$c])) $d[$c] = array_values(array_filter((array)$d[$c], fn($t) => !es_texto_salud($t)));
    if (es_texto_salud($d['nombre'] ?? '')) $d['nombre'] = 'Rutina';
    foreach (array_keys((array)($d['dias'] ?? [])) as $i) {
        if ($ia || es_texto_salud($d['dias'][$i]['finisher'] ?? '')) $d['dias'][$i]['finisher'] = '';
        if (es_texto_salud($d['dias'][$i]['nombre'] ?? '')) $d['dias'][$i]['nombre'] = 'Día ' . ($i + 1);
        foreach (array_keys((array)($d['dias'][$i]['ejercicios'] ?? [])) as $j) {
            foreach (['tecnica', 'alternativa'] as $campo) {
                if (($ia && $campo === 'tecnica') || es_texto_salud($d['dias'][$i]['ejercicios'][$j][$campo] ?? '')) $d['dias'][$i]['ejercicios'][$j][$campo] = '';
            }
        }
    }
    return $d;
}

/** ¿El plan adoptado salió de una rutina adaptada por una molestia? (marca "salud" o alguna indicación propia de esas) */
function plan_derivado_de_salud($c, array $propias = []): bool {
    if (!is_array($c)) return false;
    if (!empty($c['salud'])) return true;
    $conocidas = array_merge(indicaciones_molestia(), $propias);
    foreach ((array)($c['dias'] ?? []) as $d) foreach ((array)($d['ex'] ?? []) as $x) if (is_string($x[7] ?? null) && $x[7] !== '' && in_array($x[7], $conocidas, true)) return true;
    return false;
}

/** El plan adoptado sin las indicaciones de la molestia. Un plan que no viene de una molestia no se toca. */
function plan_sin_salud($c, array $propias = []) {
    if (!plan_derivado_de_salud($c, $propias)) return $c;
    $ia = ($c['salud'] ?? null) === 'ia';
    unset($c['salud']);
    if (es_texto_salud($c['nombre'] ?? '', $propias)) $c['nombre'] = 'Rutina';
    foreach (array_keys((array)($c['dias'] ?? [])) as $i) {
        foreach (['t', 'fin', 'obj', 'fr'] as $campo) if (es_texto_salud($c['dias'][$i][$campo] ?? '', $propias) || ($ia && $campo === 'fin')) $c['dias'][$i][$campo] = $campo === 't' ? 'Día ' . ($i + 1) : '';
        foreach (array_keys((array)($c['dias'][$i]['ex'] ?? [])) as $j) {
            foreach ([7, 8] as $n) if (($ia && $n === 7) || es_texto_salud($c['dias'][$i]['ex'][$j][$n] ?? '', $propias)) $c['dias'][$i]['ex'][$j][$n] = '';
        }
        foreach (array_keys((array)($c['dias'][$i]['k'] ?? [])) as $j) if (($ia && $j === 0) || es_texto_salud($c['dias'][$i]['k'][$j], $propias)) $c['dias'][$i]['k'][$j] = 'Controla la bajada y anota cada serie.';
    }
    return $c;
}

/** Todas las indicaciones de las rutinas que esta persona generó con una molestia (también las borradas a medias). */
function indicaciones_propias(PDO $pdo, int $uid): array {
    $s = $pdo->prepare('SELECT origen, parametros, datos FROM rutinas WHERE usuario_id = ?'); $s->execute([$uid]);
    $out = [];
    foreach ($s->fetchAll() as $f) {
        if (!rutina_tiene_molestia(json_decode($f['parametros'], true))) continue;
        foreach ((array)(json_decode($f['datos'], true)['dias'] ?? []) as $d) foreach ((array)($d['ejercicios'] ?? []) as $x) {
            $t = (string)($x['tecnica'] ?? '');
            if ($t !== '' && ($f['origen'] === 'ia' || es_texto_salud($t))) $out[] = $t;
        }
    }
    return $out;
}

/** Con molestia, o sin la clave "les": eso último es lo que dejó el borrado incompleto de la versión 1B. */
function rutina_tiene_molestia($p): bool { return is_array($p) && ($p['les'] ?? 'borrada') !== 'ninguna'; }

/** Limpia las rutinas guardadas de una persona. */
function limpiar_rutinas(PDO $pdo, int $uid): void {
    $s = $pdo->prepare('SELECT id, origen, parametros, datos FROM rutinas WHERE usuario_id = ?'); $s->execute([$uid]);
    foreach ($s->fetchAll() as $f) {
        $p = json_decode($f['parametros'], true);
        if (!rutina_tiene_molestia($p)) continue;
        unset($p['les']);
        $d = rutina_sin_salud(json_decode($f['datos'], true) ?: [], $f['origen']);
        $pdo->prepare('UPDATE rutinas SET parametros = ?, datos = ? WHERE id = ?')->execute([json_encode($p), json_encode($d, JSON_UNESCAPED_UNICODE), $f['id']]);
    }
}

/** Las respuestas guardadas de la IA pueden repetir lo que se le contó: se borran (el recuento de consumo se queda). */
function olvidar_respuestas_ia(PDO $pdo, int $uid): void {
    $pdo->prepare('UPDATE ia_consumo SET respuesta = NULL WHERE usuario_id = ?')->execute([$uid]);
}

/** La conversación puede contar molestias o cansancio en cualquier frase: se borra entera, y las notas que lo mencionen. */
function olvidar_conversacion(PDO $pdo, int $uid, array $patrones): void {
    $pdo->prepare('DELETE FROM coach_propuestas WHERE usuario_id = ?')->execute([$uid]);
    $pdo->prepare('DELETE FROM coach_mensajes WHERE usuario_id = ?')->execute([$uid]);
    $s = $pdo->prepare('SELECT id, texto FROM coach_memoria WHERE usuario_id = ?'); $s->execute([$uid]);
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $f)
        foreach ($patrones as $p) if (preg_match($p, $f['texto'])) { $pdo->prepare('DELETE FROM coach_memoria WHERE id = ?')->execute([$f['id']]); break; }
}

/** Borra medidas y molestias (registro actual, copias anteriores y rutinas). No toca el entrenamiento. */
function borrar_datos_salud(int $uid): void {
    db_tx(function (PDO $pdo) use ($uid): void {
        $s = $pdo->prepare('SELECT gen FROM usuarios WHERE id = ?' . for_update()); $s->execute([$uid]);
        $propias = indicaciones_propias($pdo, $uid);   // antes de limpiar las rutinas
        // Quita medidas, respuestas de recuperación y las indicaciones de la molestia
        cambiar_planes($pdo, $uid, function (object $plan) use ($propias): void {
            if (isset($plan->body)) $plan->body = [];
            quitar_recuperacion($plan);
            if (isset($plan->custom)) {
                $c = json_decode((string)json_encode($plan->custom), true);
                if (plan_derivado_de_salud($c, $propias)) $plan->custom = plan_sin_salud($c, $propias);
            }
        });
        $pdo->prepare('DELETE FROM mediciones WHERE usuario_id = ?')->execute([$uid]);
        quitar_marcas_cansancio($pdo, $uid);
        limpiar_rutinas_recup($pdo, $uid);
        limpiar_rutinas($pdo, $uid);
        olvidar_respuestas_ia($pdo, $uid);
        olvidar_conversacion($pdo, $uid, [PATRON_SALUD, PATRON_RECUP]);
        marcar_borrado($pdo, $uid, ['salud_borrado', 'recup_borrado']);
    });
    log_evento('datos_salud_borrados', ['usuario' => $uid]);
}
