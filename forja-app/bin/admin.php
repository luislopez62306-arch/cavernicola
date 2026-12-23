<?php
// Permisos de administración:  php bin/admin.php conceder|revocar correo@dominio   |   php bin/admin.php listar
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('SIN_SESION', true);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/admin.php';

$orden = $argv[1] ?? ''; $correo = strtolower(trim($argv[2] ?? ''));
if ($orden === 'listar') {
    $f = admin_todo('SELECT u.id, u.email, a.creado FROM admins a JOIN usuarios u ON u.id = a.usuario_id ORDER BY u.id');
    echo $f ? implode('', array_map(fn($x) => "{$x['id']}  {$x['email']}  desde {$x['creado']}\n", $f)) : "No hay administradores.\n";
    exit;
}
if (!in_array($orden, ['conceder', 'revocar'], true) || $correo === '') { fwrite(STDERR, "Uso: php bin/admin.php conceder|revocar correo  ·  php bin/admin.php listar\n"); exit(2); }
$id = admin_uno('SELECT COALESCE(MAX(id), 0) FROM usuarios WHERE LOWER(email) = ?', [$correo]);
if (!$id) { fwrite(STDERR, "No existe ninguna cuenta con ese correo. Primero hay que registrarla.\n"); exit(1); }
db()->prepare('DELETE FROM admins WHERE usuario_id = ?')->execute([$id]);
if ($orden === 'conceder') db()->prepare('INSERT INTO admins (usuario_id, creado) VALUES (?, ?)')->execute([$id, now()]);
auditar(null, 'admin_' . $orden, 'cuenta ' . $id);
echo $orden === 'conceder' ? "Permiso concedido a la cuenta $id.\n" : "Permiso retirado a la cuenta $id.\n";
