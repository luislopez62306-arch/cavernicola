<?php
declare(strict_types=1);
require_once __DIR__ . '/fotos.php';
// Comprobaciones del sistema. "critico" = la app no puede funcionar; el resto son avisos para quien administra.
// Devuelve [nombre => ['ok'=>bool, 'critico'=>bool, 'detalle'=>string, 'alerta'=>código]].

function salud_comprobar(bool $soloCriticas = false): array {
    $r = [];
    $anotar = function (string $n, bool $critico, callable $fn, string $alerta = '') use (&$r, $soloCriticas): void {
        if ($soloCriticas && !$critico) return;
        try { [$ok, $detalle] = $fn(); }
        catch (Throwable $e) { $ok = false; $detalle = 'no se pudo comprobar'; log_evento('error', ['msg' => 'salud ' . $n . ': ' . mb_substr($e->getMessage(), 0, 200)]); }
        $r[$n] = ['ok' => $ok, 'critico' => $critico, 'detalle' => $detalle, 'alerta' => $alerta ?: 'salud_' . $n];
    };
    $horas = function (string $clave): ?float { $f = sistema_leer($clave); return $f ? (time() - strtotime($f['actualizado'])) / 3600 : null; };
    $reciente = function (string $clave) use ($horas): array {
        $h = $horas($clave);
        return $h === null ? [false, 'nunca'] : [$h <= 48, 'hace ' . round($h) . ' h'];
    };

    $anotar('base_de_datos', true, function () { db()->query('SELECT 1'); return [true, 'responde']; });
    $anotar('esquema', true, function () {
        db()->query('SELECT email_estado, pro_bloqueo, stripe_cancela, pago_fallido_ts FROM usuarios LIMIT 1'); db()->query('SELECT 1 FROM alertas LIMIT 1');
        db()->query('SELECT 1 FROM actividad LIMIT 1'); db()->query('SELECT 1 FROM cuotas LIMIT 1');
        db()->query('SELECT 1 FROM registros LIMIT 1'); db()->query('SELECT 1 FROM fotos LIMIT 1');
        return [true, 'al día'];
    });
    $anotar('registro', true, fn() => [is_writable(var_dir('log')), 'carpeta var/log']);

    $anotar('copia', false, fn() => $reciente('ultima_copia'), 'copia_antigua');
    $anotar('clave_copias', false, function () {
        $id = sistema_leer('clave_copias')['valor'] ?? '';
        return [$id === '' || (sistema_leer('clave_confirmada')['valor'] ?? '') === $id, 'clave guardada fuera del servidor'];
    }, 'clave_sin_confirmar');
    if ((string)cfg('stripe_secret', '') !== '') $anotar('reconciliacion', false, fn() => $reciente('ultima_reconciliacion'), 'reconciliacion_atrasada');
    $anotar('duplicadas', false, function () {
        $n = (int)db()->query("SELECT COUNT(*) FROM stripe_duplicadas WHERE estado IN ('pendiente', 'revisar')")->fetchColumn();
        return [$n === 0, $n . ' cobros repetidos por revisar'];
    });
    $anotar('fotografias', false, function () { $p = fotos_problema(); return [$p === '', $p === '' ? 'carpeta privada lista' : $p . ': nadie puede subir fotos']; });
    $anotar('fotos_cifradas', false, function () {
        $e = fotos_estado(db()); $falta = array_sum(array_diff_key($e['claves'], claves_leer(clave_archivo_fotos())));
        return [!$e['sin_cifrar'] && !$falta, $falta ? "$falta sin su clave: no se pueden abrir" : ($e['sin_cifrar'] ? "{$e['sin_cifrar']} sin cifrar: php bin/fotos.php cifrar" : $e['total'] . ' cifradas')];
    }, 'clave_fotos_falta');
    $anotar('direccion', false, fn() => [(bool)preg_match('#^https://|^http://(127\.0\.0\.1|localhost)#', (string)cfg('app_url', '')), 'app_url con https']);
    $anotar('aviso_por_correo', false, fn() => [(string)cfg('alerta_correo', '') !== '', 'alerta_correo en config.php']);
    return $r;
}
