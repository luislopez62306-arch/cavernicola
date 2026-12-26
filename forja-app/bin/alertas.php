<?php
// Alertas abiertas:  php bin/alertas.php [todas | resolver <número>]
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';

if (($argv[1] ?? '') === 'resolver') {
    $s = db()->prepare('UPDATE alertas SET resuelta = ? WHERE id = ? AND resuelta IS NULL'); $s->execute([now(), (int)($argv[2] ?? 0)]);
    echo $s->rowCount() ? "Alerta cerrada.\n" : "No hay una alerta abierta con ese número.\n"; exit($s->rowCount() ? 0 : 1);
}
$donde = ($argv[1] ?? '') === 'todas' ? '' : 'WHERE resuelta IS NULL';
$f = db()->query("SELECT id, codigo, veces, ultima, detalle, resuelta FROM alertas $donde ORDER BY ultima DESC LIMIT 100")->fetchAll();
if (!$f) { echo "No hay alertas abiertas.\n"; exit; }
foreach ($f as $a) echo "#{$a['id']}  {$a['codigo']}  ×{$a['veces']}  {$a['ultima']}" . ($a['resuelta'] ? '  (cerrada)' : '') . "\n     {$a['detalle']}\n";
