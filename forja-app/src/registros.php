<?php
declare(strict_types=1);
// Registros de los módulos opcionales (alimentación y descanso): una fila por dato, con clave propia.
//   · Cada módulo tiene su autorización. Sin ella no se leen ni se guardan; lo ya guardado se conserva hasta que la persona lo borre.
//   · El servidor valida y reconstruye cada registro: solo entran los campos conocidos.
//   · Dos dispositivos: se combinan por campo a partir del valor del que partió cada cambio (si coinciden en el mismo campo, vale el último).
//   · Al llegar al tope se avisa y no se borra nada.

const MODULOS = [
    'nutri' => ['tipo' => 'nutricion', 'max' => 'nutricion_max', 'defecto' => 60000],
    'desc'  => ['tipo' => 'descanso',  'max' => 'descanso_max',  'defecto' => 3660],
];
const REG_PAGINA = 500;
const REG_CAMBIOS = 200;

function modulo_permitido(int $uid, string $m): bool { $t = MODULOS[$m]['tipo']; return consentimiento($uid, $t, CONSENTIMIENTOS[$t][0]); }
function modulo_max(string $m): int { return max(1, (int)cfg(MODULOS[$m]['max'], MODULOS[$m]['defecto'])); }
function registros_total(PDO $pdo, int $uid, string $m): int { $s = $pdo->prepare('SELECT COUNT(*) FROM registros WHERE usuario_id = ? AND modulo = ?'); $s->execute([$uid, $m]); return (int)$s->fetchColumn(); }

// ---------- validación ----------
function reg_texto($t, int $max): string { return is_string($t) ? trim(mb_substr((string)preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $t), 0, $max)) : ''; }
function reg_num($n, float $min, float $max, int $dec = 2): int|float|null {
    if (!is_int($n) && !is_float($n)) return null;
    $n = (float)$n;
    if (!is_finite($n) || $n < $min || $n > $max) return null;
    $n = round($n, $dec);
    return $n == (int)$n ? (int)$n : $n;   // siempre la misma forma, para poder comparar registros
}
function reg_fecha(string $f): bool { return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $f, $m) === 1 && checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && $m[1] >= '2015' && $f <= date('Y-m-d', time() + 2 * 86400); }
/** [kcal, proteína, carbohidratos, grasa, fibra] por 100 g; null = sin dato. Las mismas reglas que `vector` de tools/nutricion.js. */
function reg_vector($v): ?array {
    if (!is_array($v) || !array_is_list($v) || count($v) !== 5) return null;
    $o = [];
    foreach ($v as $i => $x) { if ($x === null) { $o[] = null; continue; } $n = reg_num($x, 0, $i ? 100 : 950); if ($n === null) return null; $o[] = $n; }
    if ($o[0] === null && $o[1] === null && $o[2] === null && $o[3] === null) return null;
    return ($o[1] ?? 0) + ($o[2] ?? 0) + ($o[3] ?? 0) > 105 ? null : $o;
}
/** Una porción: de un diario, una receta o una comida frecuente. */
function reg_porcion($x): ?array {
    if (!is_array($x)) return null;
    $n = reg_texto($x['n'] ?? null, 120); $g = reg_num($x['g'] ?? null, 0.1, 5000, 1); $v = reg_vector($x['v'] ?? null);
    if ($n === '' || $g === null || $v === null) return null;
    $o = ['n' => $n, 'g' => $g, 'v' => $v];
    if (is_string($x['a'] ?? null) && preg_match('/^[a-z0-9]{1,20}$/', $x['a'])) $o['a'] = $x['a'];
    if (in_array($x['e'] ?? null, ['c', 'h', 'l'], true)) $o['e'] = $x['e'];
    if (($u = reg_texto($x['u'] ?? null, 40)) !== '' && ($q = reg_num($x['q'] ?? null, 0.01, 5000)) !== null) { $o['u'] = $u; $o['q'] = $q; }
    return $o;
}
function reg_porciones($l, int $max): ?array {
    if (!is_array($l) || !array_is_list($l) || !$l || count($l) > $max) return null;
    $o = array_map('reg_porcion', $l);
    return in_array(null, $o, true) ? null : $o;
}
/** Devuelve el registro limpio, o null si la clave o los datos no valen. */
function registro_limpio(string $m, string $clave, $d): ?array {
    if (!is_array($d) || strlen($clave) > 60) return null;
    $p = explode('|', $clave); $id = fn($s) => is_string($s) && preg_match('/^[a-z0-9]{4,20}$/', $s) === 1;
    if ($m === 'desc') return count($p) === 1 && reg_fecha($clave) ? registro_descanso($d) : null;
    switch ($p[0]) {
        case 'd':
            if (count($p) !== 3 || !reg_fecha($p[1]) || !$id($p[2]) || !in_array($d['c'] ?? null, ['des', 'com', 'cen', 'col'], true)) return null;
            $o = reg_porcion($d); return $o ? ['c' => $d['c']] + $o : null;
        case 'a':
            $n = reg_texto($d['n'] ?? null, 120); $v = reg_vector($d['v'] ?? null);
            if (count($p) !== 2 || !$id($p[1]) || $n === '' || $v === null) return null;
            $u = [];
            foreach (is_array($d['u'] ?? null) ? array_slice($d['u'], 0, 4) : [] as $x) if (is_array($x) && ($t = reg_texto($x[0] ?? null, 40)) !== '' && ($g = reg_num($x[1] ?? null, 0.1, 5000, 1)) !== null) $u[] = [$t, $g];
            return ['n' => $n, 'v' => $v, 'e' => in_array($d['e'] ?? null, ['c', 'h', 'l'], true) ? $d['e'] : '', 'u' => $u];
        case 'r':
            $n = reg_texto($d['n'] ?? null, 120); $i = reg_porciones($d['i'] ?? null, 40);
            if (count($p) !== 2 || !$id($p[1]) || $n === '' || $i === null) return null;
            $o = ['n' => $n, 'i' => $i, 'rac' => reg_num($d['rac'] ?? null, 1, 50, 1) ?? 1];
            if (($t = reg_num($d['tot'] ?? null, 1, 50000, 1)) !== null) $o['tot'] = $t;
            return $o;
        case 'c':
            $n = reg_texto($d['n'] ?? null, 120); $i = reg_porciones($d['i'] ?? null, 30);
            return count($p) === 2 && $id($p[1]) && $n !== '' && $i !== null ? ['n' => $n, 'i' => $i] : null;
        case 'f': return count($p) === 2 && preg_match('/^[a-z0-9]{1,20}$/', $p[1]) ? ['t' => 1] : null;
        case 'h': $ml = reg_num($d['ml'] ?? null, 1, 10000, 0); return count($p) === 2 && reg_fecha($p[1]) && $ml !== null ? ['ml' => $ml] : null;
        case 'o':
            if (count($p) !== 1) return null;
            $o = ['cal' => empty($d['cal']) ? 0 : 1, 'agua' => empty($d['agua']) ? 0 : 1];   // cal = ver calorías, agua = llevar hidratación
            foreach (['k' => [1200, 7000], 'p' => [20, 400], 'h' => [20, 1000], 'g' => [15, 300], 'a' => [250, 6000], 'm' => [800, 7000]] as $c => [$a, $b]) if (isset($d[$c])) { $n = reg_num($d[$c], $a, $b, 0); if ($n === null) return null; $o[$c] = $n; }
            return $o;
    }
    return null;
}
/** Todo opcional: horas de sueño y escalas de 1 a 5 que pone la persona. */
function registro_descanso(array $d): ?array {
    $o = [];
    if (($h = reg_num($d['h'] ?? null, 0, 16, 1)) !== null) $o['h'] = $h;
    foreach (['cal', 'fat', 'est', 'mus'] as $c) if (is_int($d[$c] ?? null) && $d[$c] >= 1 && $d[$c] <= 5) $o[$c] = $d[$c];
    return $o ?: null;
}

// ---------- lectura ----------
/** Página de registros con clave en ($desde, $hasta). Devuelve [clave => datos] y el cursor de la siguiente. */
function registros_pagina(int $uid, string $m, string $desde = '', string $hasta = ''): array {
    $s = db()->prepare('SELECT clave, datos FROM registros WHERE usuario_id = ? AND modulo = ? AND clave > ?' . ($hasta !== '' ? ' AND clave < ?' : '') . ' ORDER BY clave LIMIT ' . (REG_PAGINA + 1));
    $s->execute(array_merge([$uid, $m, $desde], $hasta !== '' ? [$hasta] : []));
    $filas = $s->fetchAll(); $mas = count($filas) > REG_PAGINA;
    if ($mas) array_pop($filas);
    $o = [];
    foreach ($filas as $f) $o[$f['clave']] = json_decode($f['datos'], true);
    return [$o, $mas ? array_key_last($o) : null];
}

// ---------- escritura ----------
/** Combina por campo. $base = lo que la persona tenía delante al cambiar. Los tres vienen ya de registro_limpio. */
function registro_combinar(?array $ahora, array $nuevo, ?array $base): array {
    if ($ahora === null || $base === null || $ahora === $base) return $nuevo;
    $o = $ahora;
    foreach (array_unique(array_merge(array_keys($nuevo), array_keys($base))) as $k) {
        if (($base[$k] ?? null) === ($nuevo[$k] ?? null)) continue;   // no lo tocó
        if (array_key_exists($k, $nuevo)) $o[$k] = $nuevo[$k]; else unset($o[$k]);
    }
    return $o;
}
/** Guarda una tanda de cambios. Devuelve [código, respuesta]. */
function registros_guardar(int $uid, string $m, array $cambios, int $marca): array {
    if (count($cambios) > REG_CAMBIOS) return [413, ['error' => 'Demasiados cambios en un solo envío.']];
    return db_tx(function (PDO $pdo) use ($uid, $m, $cambios, $marca): array {
        $pdo->prepare('SELECT id FROM usuarios WHERE id = ?' . for_update())->execute([$uid]);   // de uno en uno por cuenta; la autorización se mira dentro
        if (!modulo_permitido($uid, $m)) return [403, ['error' => 'Falta tu autorización para guardar estos datos.', 'sin_permiso' => true]];
        $borrado = marca_de($uid, MODULOS[$m]['tipo'] . '_borrado');
        if ($borrado !== $marca) return [409, ['error' => 'Estos datos se borraron desde otro dispositivo.', 'borrado' => $borrado]];
        $total = registros_total($pdo, $uid, $m); $max = modulo_max($m);
        $actuales = []; $invalidas = []; $sinSitio = [];
        $lee = $pdo->prepare('SELECT datos FROM registros WHERE usuario_id = ? AND modulo = ? AND clave = ?');
        foreach ($cambios as $clave => $c) {
            $clave = (string)$clave;
            if (!is_array($c) || !array_key_exists('v', $c)) { $invalidas[] = $clave; continue; }
            $lee->execute([$uid, $m, $clave]); $j = $lee->fetchColumn(); $lee->closeCursor();
            $ahora = $j === false ? null : (json_decode((string)$j, true) ?: []); $base = registro_limpio($m, $clave, $c['b'] ?? null);
            if ($c['v'] === null) {
                if ($ahora === null) continue;
                if ($base !== null && $ahora !== $base) { $actuales[$clave] = $ahora; continue; }   // otro dispositivo lo cambió después: no se pierde
                $pdo->prepare('DELETE FROM registros WHERE usuario_id = ? AND modulo = ? AND clave = ?')->execute([$uid, $m, $clave]); $total--;
                continue;
            }
            $nuevo = registro_limpio($m, $clave, $c['v']);
            if ($nuevo === null) { $invalidas[] = $clave; if ($ahora !== null) $actuales[$clave] = $ahora; continue; }
            $fin = registro_limpio($m, $clave, registro_combinar($ahora, $nuevo, $base)) ?? $nuevo;
            $txt = json_encode($fin, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            if ($ahora !== null) $pdo->prepare('UPDATE registros SET datos = ?, actualizado = ? WHERE usuario_id = ? AND modulo = ? AND clave = ?')->execute([$txt, now(), $uid, $m, $clave]);
            elseif ($total >= $max) { $sinSitio[] = $clave; continue; }
            else { $pdo->prepare('INSERT INTO registros (usuario_id, modulo, clave, datos, actualizado) VALUES (?, ?, ?, ?, ?)')->execute([$uid, $m, $clave, $txt, now()]); $total++; }
            if ($fin !== $nuevo) $actuales[$clave] = $fin;
        }
        return [200, ['ok' => true, 'total' => $total, 'max' => $max, 'actuales' => (object)$actuales, 'invalidas' => $invalidas, 'sin_sitio' => $sinSitio]];
    });
}

/** Borra los datos de un módulo y lo que el coach guardó a partir de ellos. No cambia el entrenamiento. */
function borrar_modulo(int $uid, string $tipo): void {
    $m = array_search($tipo, array_combine(array_keys(MODULOS), array_column(MODULOS, 'tipo')), true);
    if ($m === false) throw new InvalidArgumentException('módulo desconocido');
    db_tx(function (PDO $pdo) use ($uid, $m, $tipo): void {
        $pdo->prepare('SELECT id FROM usuarios WHERE id = ?' . for_update())->execute([$uid]);
        $pdo->prepare('DELETE FROM registros WHERE usuario_id = ? AND modulo = ?')->execute([$uid, $m]);
        olvidar_respuestas_ia($pdo, $uid);
        olvidar_conversacion($pdo, $uid, [$m === 'nutri' ? PATRON_NUTRI : PATRON_RECUP]);
        $pdo->prepare('INSERT INTO consentimientos (usuario_id, tipo, version, otorgado, creado) VALUES (?, ?, ?, 0, ?)')->execute([$uid, $tipo . '_borrado', '1', now()]);
    });
    log_evento('datos_' . $tipo . '_borrados', ['usuario' => $uid]);
}
