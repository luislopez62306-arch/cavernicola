<?php
declare(strict_types=1);
// Dinero de la IA. Las tarifas las pone quien administra en config.php; la app no trae precios.
// Unidad interna: millonésimas de la moneda (entero). Precio por millón de tokens × tokens = millonésimas.

/** ['entrada' => precio, 'salida' => precio] por millón de tokens, o null si no está configurada. */
function ia_tarifa(string $modelo): ?array {
    $t = ((array)cfg('ia_tarifas', []))[$modelo] ?? null;
    foreach (['entrada', 'salida'] as $k) if (!is_array($t) || !isset($t[$k]) || !is_numeric($t[$k]) || $t[$k] < 0) return null;
    return ['entrada' => (float)$t['entrada'], 'salida' => (float)$t['salida']];
}
function ia_coste(?array $tarifa, int $entrada, int $salida): ?int {
    return $tarifa === null ? null : (int)ceil($entrada * $tarifa['entrada'] + $salida * $tarifa['salida']);
}
/** Tope mensual en millonésimas, o null si no hay. Un 0 configurado bloquea todo el gasto. */
function ia_presupuesto(string $nombre): ?int {
    $v = cfg($nombre);
    return is_numeric($v) && $v >= 0 ? (int)round($v * 1000000) : null;
}
function ia_dinero($micro): string {
    return $micro === null ? 'sin tarifa' : number_format((int)$micro / 1000000, 4, ',', '.') . ' ' . cfg('ia_moneda', 'USD');
}

/** Consultas de las que no se sabe cuánto costaron. */
function ia_desconocidos(int $limite = 200): array {
    $s = db()->prepare("SELECT id, usuario_id, tipo, modelo, coste, creado FROM ia_consumo WHERE certeza = 'desconocido' ORDER BY id DESC LIMIT " . max(1, $limite));
    $s->execute(); return $s->fetchAll(PDO::FETCH_ASSOC);
}
/** Anota el consumo real visto en la consola del proveedor. Solo sobre una consulta 'desconocido'. */
function ia_conciliar(int $id, int $entrada, int $salida): bool {
    return db_tx(function (PDO $pdo) use ($id, $entrada, $salida): bool {
        $s = $pdo->prepare("SELECT modelo FROM ia_consumo WHERE id = ? AND certeza = 'desconocido'" . for_update()); $s->execute([$id]);
        $modelo = $s->fetchColumn(); if ($modelo === false) return false;
        $pdo->prepare("UPDATE ia_consumo SET certeza = 'confirmado', tokens_entrada = ?, tokens_salida = ?, coste = ? WHERE id = ?")
            ->execute([$entrada, $salida, ia_coste(ia_tarifa((string)$modelo), $entrada, $salida), $id]);
        log_evento('ia_conciliada', ['id' => $id]);
        return true;
    });
}
