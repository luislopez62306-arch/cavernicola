<?php
declare(strict_types=1);
// Autorización explícita y revocable para datos de salud (medidas corporales y molestias/lesiones).
// Sin ella: lo ya guardado se conserva pero no se muestra ni se usa, y no se guarda nada nuevo.
// Cambiar SALUD_VERSION (porque cambia el texto o el uso) vuelve a pedir la autorización.

const SALUD_VERSION = '1';
const SALUD_TEXTO = 'Autorizo que se guarden y usen mis medidas corporales (peso y contornos) y la molestia o lesión que indique, solo para mostrar mi progreso y adaptar mis rutinas. Si pido una rutina al coach IA, la molestia se envía a Anthropic, su proveedor. Puedo retirar esta autorización y borrar estos datos cuando quiera.';

function consentimiento_salud(int $uid): bool {
    $s = db()->prepare("SELECT otorgado, version FROM consentimientos WHERE usuario_id = ? AND tipo = 'salud' ORDER BY id DESC LIMIT 1");
    $s->execute([$uid]);
    $f = $s->fetch();
    return $f && (int)$f['otorgado'] === 1 && $f['version'] === SALUD_VERSION;
}
function consentimiento_registrar(int $uid, bool $otorgado): void {
    db()->prepare("INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, 'salud', ?, ?, ?)")
        ->execute([$uid, SALUD_VERSION, $otorgado ? 1 : 0, now()]);
    log_evento('consentimiento_salud', ['usuario' => $uid, 'otorgado' => $otorgado]);
}

/** Cuántas mediciones hay guardadas (se muestre o no). */
function mediciones_guardadas(int $uid): int {
    $s = db()->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0'); $s->execute([$uid]);
    return count((array)(json_decode((string)$s->fetchColumn(), true)['body'] ?? []));
}

/** La rutina sin los textos que explican la molestia (los ejercicios ya cambiados se conservan). */
function rutina_sin_salud(array $d, string $origen): array {
    unset($d['notas']); $d['resumen'] = '';
    if ($origen === 'ia') foreach (($d['dias'] ?? []) as &$dia) foreach (($dia['ejercicios'] ?? []) as &$x) $x['tecnica'] = '';
    unset($dia, $x);
    return $d;
}

/** Borra medidas y molestias (registro actual, copias anteriores y rutinas). No toca el entrenamiento. */
function borrar_datos_salud(int $uid): void {
    db_tx(function (PDO $pdo) use ($uid): void {
        $s = $pdo->prepare('SELECT gen FROM usuarios WHERE id = ?' . for_update()); $s->execute([$uid]);
        $sinCuerpo = function (string $json): string {
            $d = json_decode($json);
            if (isset($d->body)) $d->body = [];
            if (isset($d->w0->body)) $d->w0->body = [];
            return json_encode($d, JSON_UNESCAPED_UNICODE);
        };
        $s = $pdo->prepare('SELECT datos FROM progreso WHERE usuario_id = ? AND semana = 0'); $s->execute([$uid]);
        if (($j = $s->fetchColumn()) !== false) $pdo->prepare('UPDATE progreso SET datos = ? WHERE usuario_id = ? AND semana = 0')->execute([$sinCuerpo($j), $uid]);
        $s = $pdo->prepare('SELECT id, datos FROM progreso_historial WHERE usuario_id = ?'); $s->execute([$uid]);
        foreach ($s->fetchAll() as $f) $pdo->prepare('UPDATE progreso_historial SET datos = ? WHERE id = ?')->execute([$sinCuerpo($f['datos']), $f['id']]);
        $s = $pdo->prepare('SELECT id, origen, parametros, datos FROM rutinas WHERE usuario_id = ?'); $s->execute([$uid]);
        foreach ($s->fetchAll() as $f) {
            $p = json_decode($f['parametros'], true);
            if (!is_array($p) || ($p['les'] ?? 'ninguna') === 'ninguna') continue;
            unset($p['les']);
            $d = rutina_sin_salud(json_decode($f['datos'], true) ?: [], $f['origen']);
            $pdo->prepare('UPDATE rutinas SET parametros = ?, datos = ? WHERE id = ?')->execute([json_encode($p), json_encode($d, JSON_UNESCAPED_UNICODE), $f['id']]);
        }
        // Los dispositivos con la versión anterior deben recargar antes de volver a escribir
        $pdo->prepare('UPDATE usuarios SET gen = gen + 1 WHERE id = ?')->execute([$uid]);
    });
    log_evento('datos_salud_borrados', ['usuario' => $uid]);
}
