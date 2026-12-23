<?php
// Recupera un registro anterior de un usuario (tras un reinicio por error).
//   php bin/recuperar.php correo@ejemplo.com           → lista las copias
//   php bin/recuperar.php correo@ejemplo.com ID        → restaura esa copia (la actual también se guarda antes)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/progreso.php';
$email = strtolower(trim($argv[1] ?? ''));
$s = db()->prepare('SELECT id, gen FROM usuarios WHERE email = ?'); $s->execute([$email]);
$u = $s->fetch();
if (!$u) { fwrite(STDERR, "No existe ese usuario. Uso: php bin/recuperar.php correo [id]\n"); exit(1); }
$uid = (int)$u['id'];
if (!isset($argv[2])) {
    $h = db()->prepare('SELECT id, motivo, creado, datos FROM progreso_historial WHERE usuario_id = ? ORDER BY id DESC'); $h->execute([$uid]);
    foreach ($h as $f) {
        $d = json_decode($f['datos'], true) ?: [];
        $series = array_sum(array_map(fn($k) => $k === 'w0' ? 0 : count((array)$d[$k]), array_keys($d)));
        echo "{$f['id']}\t{$f['creado']}\t{$f['motivo']}\t$series series\n";
    }
    exit;
}
$ok = db_tx(function (PDO $pdo) use ($uid, $argv): bool {
    $s = $pdo->prepare('SELECT datos FROM progreso_historial WHERE id = ? AND usuario_id = ?'); $s->execute([(int)$argv[2], $uid]);
    $d = json_decode((string)$s->fetchColumn(), true);
    if (!is_array($d)) return false;
    $g = $pdo->prepare('SELECT gen FROM usuarios WHERE id = ?' . for_update()); $g->execute([$uid]);
    $semanas = [];
    for ($w = 1; $w <= 12; $w++) if (!empty($d["w$w"])) $semanas[$w] = $d["w$w"];
    $plan = $d['w0'] ?? ['custom' => null, 'over' => [], 'body' => []];
    $plan['over'] = (object)($plan['over'] ?? []);
    $medidas = !empty($plan['body']) ? array_values((array)$plan['body']) : null;   // una copia sin medidas no borra las actuales
    reemplazar_registro($pdo, $uid, (int)$g->fetchColumn(), $semanas, $plan, 'antes_de_recuperar', $medidas);
    return true;
});
echo $ok ? "Registro restaurado. El usuario lo verá al recargar la app.\n" : "No existe esa copia para este usuario.\n";
exit($ok ? 0 : 1);
