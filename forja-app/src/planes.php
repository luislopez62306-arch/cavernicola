<?php
declare(strict_types=1);
// Planes y precios. Todo sale de config.php; mientras no se fije un precio, se dice que está por confirmar.

function moneda(): string {
    $m = strtoupper((string)cfg('moneda', 'USD'));
    return preg_match('/^[A-Z]{3}$/', $m) ? $m : 'USD';
}
function precio_pro_texto(): string {
    $p = cfg('plan_pro_precio');
    if (is_numeric($p) && $p > 0) return number_format((float)$p, 2, ',', '.') . ' ' . moneda() . (cfg('plan_pro_periodo', 'mes') === 'año' ? ' al año' : ' al mes');
    $t = trim((string)cfg('pro_precio', ''));
    return $t !== '' ? $t : 'Precio por confirmar';
}
/** Filas de la comparación: [ventaja, en el plan gratis, en el plan Pro]. */
function planes_comparacion(): array {
    $lim = (int)cfg('free_monthly_routines', 3);
    $coach = cfg('anthropic_api_key') ? 'Sí, con límites de uso' : 'No disponible por ahora';
    return [
        ['Programas de 4 a 12 semanas con registro de cada serie', 'Sí', 'Sí'],
        ['Historial, récords y progresión de cargas', 'Sí', 'Sí'],
        ['Metas, rachas y calendario', 'Sí', 'Sí'],
        ['Rutinas generadas', $lim ? "$lim rutinas al mes" : 'Sin límite', 'Sin límite'],
        ['Coach por reglas (sin IA)', 'Sí', 'Sí'],
        ['Coach con IA', cfg('ia_solo_pro', true) ? 'No' : $coach, $coach],
    ];
}
