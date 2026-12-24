<?php
declare(strict_types=1);
// Alertas para quien administra la app (sin datos personales). Se guardan en la base y, si hay `alerta_correo`,
// se avisa por correo como mucho una vez cada 6 horas por alerta. Ver: php bin/alertas.php

const ALERTA_PAUSA = 21600;

function sistema_leer(string $clave): ?array {
    $s = db()->prepare('SELECT valor, actualizado FROM sistema WHERE clave = ?'); $s->execute([$clave]);
    return $s->fetch(PDO::FETCH_ASSOC) ?: null;
}
function sistema_guardar(string $clave, string $valor): void {
    $ahora = date('Y-m-d H:i:s');
    if (!sistema_leer($clave)) {
        try { db()->prepare('INSERT INTO sistema (clave, valor, actualizado) VALUES (?, ?, ?)')->execute([$clave, $valor, $ahora]); return; }
        catch (PDOException $e) { if ($e->getCode() !== '23000') throw $e; }   // otra petición la guardó entre medias: se actualiza
    }
    db()->prepare('UPDATE sistema SET valor = ?, actualizado = ? WHERE clave = ?')->execute([$valor, $ahora, $clave]);
}

/** Registra (o repite) una alerta. Nunca lanza: avisar no puede romper la petición. */
function alerta(string $codigo, string $detalle, string $clave = ''): void {
    $detalle = mb_substr(preg_replace('/[^\s"\'@]+@[^\s"\'@]+\.[a-z]{2,}/i', '[correo]', $detalle), 0, 400);
    log_evento('alerta', ['codigo' => $codigo, 'detalle' => $detalle]);
    try {
        $ahora = date('Y-m-d H:i:s');
        $s = db()->prepare('SELECT id, avisada, resuelta FROM alertas WHERE codigo = ? AND clave = ?'); $s->execute([$codigo, $clave]);
        $a = $s->fetch(PDO::FETCH_ASSOC);
        if ($a) {
            $avisada = $a['resuelta'] ? 0 : (int)$a['avisada'];   // si reaparece tras resolverla, se vuelve a avisar
            db()->prepare('UPDATE alertas SET veces = veces + 1, ultima = ?, detalle = ?, resuelta = NULL, avisada = ? WHERE id = ?')->execute([$ahora, $detalle, $avisada, $a['id']]);
        } else {
            $avisada = 0;
            db()->prepare('INSERT INTO alertas (codigo, clave, detalle, primera, ultima) VALUES (?, ?, ?, ?, ?)')->execute([$codigo, $clave, $detalle, $ahora, $ahora]);
        }
        if ($avisada < time() - ALERTA_PAUSA && alerta_enviar($codigo, $detalle))
            db()->prepare('UPDATE alertas SET avisada = ? WHERE codigo = ? AND clave = ?')->execute([time(), $codigo, $clave]);
    } catch (Throwable $e) {
        // sin base de datos: aviso por correo con freno en disco
        $marca = var_dir('log') . '/aviso-' . preg_replace('/[^a-z_]/', '', $codigo);
        if (!is_file($marca) || filemtime($marca) < time() - ALERTA_PAUSA) { if (alerta_enviar($codigo, $detalle)) @touch($marca); }
    }
}

function alerta_enviar(string $codigo, string $detalle): bool {
    $para = (string)cfg('alerta_correo', '');
    if ($para === '') return false;
    require_once __DIR__ . '/correo.php';
    return enviar_correo($para, 'Alerta de ' . cfg('app_name', 'RIR') . ': ' . $codigo,
        "Alerta: $codigo\n$detalle\nFecha: " . date('d/m/Y H:i') . "\n\nRevisa con: php bin/alertas.php");
}

function alerta_resolver(string $codigo, string $clave = ''): void {
    try { db()->prepare('UPDATE alertas SET resuelta = ? WHERE codigo = ? AND clave = ? AND resuelta IS NULL')->execute([date('Y-m-d H:i:s'), $codigo, $clave]); }
    catch (Throwable $e) { log_evento('error', ['msg' => 'No se pudo resolver la alerta ' . $codigo]); }
}
