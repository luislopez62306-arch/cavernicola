<?php
declare(strict_types=1);
// Marca de "dispositivo conocido": quien ya entró desde aquí tiene su propio cupo de intentos, así nadie
// puede dejarle fuera fallando su contraseña desde otro sitio. No inicia sesión ni sustituye a la contraseña.
// La firma incluye la contraseña actual: al cambiarla, las marcas anteriores dejan de valer.

const DISP_COOKIE = 'rir_disp';
const DISP_DIAS = 180;

/** Secreto del servidor: app_secret de config.php o, si no hay, uno generado en var/ (sin acceso web). */
function app_secreto(): string {
    $s = (string)cfg('app_secret', '');
    if (strlen($s) >= 32) return $s;
    $f = var_dir('claves') . '/app_secret';
    if (!is_file($f)) { $h = @fopen($f, 'x'); if ($h) { fwrite($h, bin2hex(random_bytes(32))); fclose($h); @chmod($f, 0600); } }
    $s = trim((string)@file_get_contents($f));
    if (strlen($s) < 32) throw new RuntimeException('Sin secreto de aplicación: pon app_secret en config.php');
    return $s;
}
function dispositivo_firma(string $id, string $email, string $hash): string {
    return hash_hmac('sha256', $id . '|' . strtolower($email) . '|' . marca_password($hash), app_secreto());
}
/** Id del dispositivo si la marca es auténtica para esa cuenta; null si no. */
function dispositivo_conocido(string $email, string $hash): ?string {
    $v = $_COOKIE[DISP_COOKIE] ?? '';
    if (!is_string($v) || !preg_match('/^([a-f0-9]{32})\.([a-f0-9]{64})$/', $v, $m)) return null;
    return hash_equals(dispositivo_firma($m[1], $email, $hash), $m[2]) ? $m[1] : null;
}
function dispositivo_marcar(int $uid): void {
    if (headers_sent()) return;
    $s = db()->prepare('SELECT email, password_hash FROM usuarios WHERE id = ?'); $s->execute([$uid]);
    if (!($u = $s->fetch())) return;
    $v = $_COOKIE[DISP_COOKIE] ?? '';
    $id = is_string($v) && preg_match('/^[a-f0-9]{32}\./', $v) ? substr($v, 0, 32) : bin2hex(random_bytes(16));
    setcookie(DISP_COOKIE, $id . '.' . dispositivo_firma($id, $u['email'], $u['password_hash']),
        ['expires' => time() + DISP_DIAS * 86400, 'path' => '/', 'secure' => es_https(), 'httponly' => true, 'samesite' => 'Lax']);
}
