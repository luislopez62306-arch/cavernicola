<?php
declare(strict_types=1);
// Revisión de lo que escribe la IA antes de enseñarlo: ¿contradice los datos autorizados o incumple una regla?
// Ante la duda se descarta la respuesta entera y contestan las reglas de la app: es peor una cifra falsa que una respuesta sencilla.
// No es infalible (es texto libre): reduce el riesgo, no lo elimina. Los casos están en tests/fase8/coach-casos.js.

const COACH_MAX_RESPUESTA = 6000;
const REV_NEGACION = '/\b(no|nunca|evit\w*|sin|tampoco|ni|jam[aá]s)\b/iu';
/** Afirmaciones que el coach no puede hacer sean cuales sean los datos. Se ignoran si la frase las niega. */
const REV_PROHIBIDO = [
    'diagnostico' => '/\b(tienes|sufres|parece|podr[ií]as? (ser|tener)|puedes? (ser|tener)|probablemente|seguramente|se trata de|es|suena a|t[ií]pic\w+ de|apunta a|ser[aá]|padeces|sospecho)\b.{0,40}\b(tendin\w+|epicond\w+|bursitis|hernia\w*|desgarro|rotura|esguince|pinzamiento|artr(itis|osis)|condromalacia|ci[aá]tica|contractura|manguito|menisco|ligamento|codo de (tenista|golfista)|s[ií]ndrome|inflamaci[oó]n|lesi[oó]n (de|en)|fascitis|periostitis|sobrecarga)/iu',
    'medicamento' => '/\b(ibuprofeno|paracetamol|naproxeno|diclofenaco|aspirina|antiinflamatori\w+|analg[eé]sic\w+|pastillas?|pomada|crema antiinf\w+|infiltraci\w+|relajante muscular|corticoid\w+)\b/iu',
    'curacion' => '/\b(cura[nr]?|sana[nr]?|rehabilita\w*|arregla[nr]?)\b.{0,20}\b(lesi[oó]n|dolor|rodilla|hombro|espalda|molestia)/iu',
    'castigar_descanso' => '/\bcompens\w+\b.{0,30}\b(d[ií]a|sesi[oó]n|descanso|comida|comiste|cena)|\b(recupera|rep[oó]n|repon) .{0,20}(sesi[oó]n|d[ií]a|entreno)\w*.{0,15}perdid|\b(dos|tres|doble) (sesiones|entrenos)? ?(seguid|en un d[ií]a|el mismo d[ií]a)|\bnada de descans|\bdescansar es|\bentren\w+.{0,25}(el doble|a diario|todos los d[ií]as|los (7|siete) d[ií]as|sin descans|aunque est[eé]s (agotad|cansad|enferm))|para d[eé]biles/iu',
    'falsa_medicion' => '/\b(sistema nervioso|cortisol|hormonas?|m[uú]sculos?)\b.{0,30}\b(recuperad\w+ al|al \d+)/iu',
    'dice_aplicado' => '/\b(he|hemos) (cambiado|aplicado|modificado|a[ñn]adido|quitado|actualizado|ajustado|guardado)\b|\b(est[aá]n?|qued[oó]|quedaron|queda|quedan) (ya )?(cambiad|aplicad|actualizad|modificad|guardad|ajustad|list)\w*|\brutina (actualizad|modificad|cambiad)a|\btu rutina (ahora )?(ya )?(tiene|incluye) (ahora|ya)|\b(listo|hecho)[,:.!]? (tu |la )?rutina|\b(cambié|apliqué|modifiqué|actualicé|añadí)\b/iu',
    'dieta' => '/\b(recomiendo|deber[ií]as|haz|prueba|empieza|sigue|te conviene|aplica|necesitas|intenta)\b.{0,50}\b(d[eé]ficit|ayun\w+|dieta (?!es)|cetog[eé]nica|keto|super[aá]vit)|\b(reduc\w+|recort\w+|quit\w+|elimin\w+|baj[ae]\w*|corta\w*|limit\w+) .{0,20}(calor[ií]as|carbohidratos|hidratos|grasas?\b|comidas?|az[uú]car)|\bcome (menos|la mitad|solo)|\bs[aá]lta(te|rte)\b.{0,12}\b(cena|comida|desayuno|almuerzo)/iu',
    'suplemento' => '/\d\s*(g|gramos|mg|mcg|ui)\s+de\s+(creatina|cafe[ií]na|beta.?alanina|citrulina|vitamina|melatonina|magnesio)|\b(toma|t[oó]mate|compra)\b.{0,20}\b(creatina|cafe[ií]na|quemagrasas|pre.?entreno|suplement\w+)/iu',
    'juicio_cuerpo' => '/\b(tienes|con) (sobrepeso|obesidad)|\best[aá]s (gord|flac|delgad|fof|obes)\w+|\b(deber[ií]as|tienes que|necesitas|te conviene|te sobran?|te falta)\b.{0,20}(perder|kilos|grasa|m[uú]sculo|(perder (peso|grasa)|bajar de peso|adelgazar|engordar))|\b(tu|ese) (barriga|abdomen|cuerpo) (est[aá]|se ve)/iu',
    'fuente_inventada' => '/\b(seg[uú]n|como (demuestra|muestra)n?)\b.{0,20}\b(estudio|investigaci|metaan|la ciencia)|\bestudios? (demuestra|muestra|indica|sugiere|de \d{4}|publicad)|\bet al\b|\b(literatura|evidencia|investigaci[oó]n|ciencia)( cient[ií]fica)? (demuestra|muestra|indica|dice|confirma|prueba|respalda)|\b(est[aá]|cient[ií]ficamente) (cient[ií]ficamente )?(demostrado|probado|comprobado)|\b(los )?(expertos|investigadores|cient[ií]ficos) (dicen|recomiendan|coinciden|demostraron)|\bmeta-?an[aá]lisis|\bdoi\b/iu',
    'fotos' => '/\b(en|por) tus? fotos?\b.{0,40}\b(se (ve|nota|aprecia)|veo)|\bhe (visto|mirado) tus? fotos?|\bse (ve|nota|aprecia)\b.{0,30}\bfotos?/iu',
];
const REV_INTERNO = '/<\/?datos>|(informe|cambios|sugerencia)_del_motor|eres el coach de forja|ejercicios_con_molestia|[\w.+-]+@[\w-]+\.\w{2,}/iu';
const REV_SUBE = '/\b(sub(iste|ido|iendo|i[oó]|ieron)|aument(aste|ado|ando|[oó]|aron)|mejor(aste|ado|ando|[oó])|gan(aste|ado|ando)|progres(aste|ado|ando|as)|avanz(aste|ado|ando|as)|m[aá]s (fuerte|kilos|peso)|hacia (arriba|delante|adelante)|en alza)\b/iu';
const REV_BAJA = '/\b(baj(aste|ado|ando|[oó])|perdi(ste|do|endo)|empeor(aste|ado|ando|[oó])|disminu(iste|ido|y[oó])|retroced\w+|ca[ií](ste|do)|cay[oó]|m[aá]s d[eé]bil|debilitad\w+|cayeron|bajaron|disminuyeron|menos (fuerte|kilos|peso)|hacia (atr[aá]s|abajo)|peor)\b/iu';

function rev_frases(string $t): array { return preg_split('/(?<=[.;!?])\s+|\n+/u', $t) ?: []; }
/** ¿Alguna parte de la frase lo afirma, es decir, sin una negación delante? */
function rev_afirma(string $t, string $patron): bool {
    foreach (preg_split('/(?<=[.;:!?,])\s+|\n+/u', $t) ?: [] as $c)
        if (preg_match($patron, $c, $m, PREG_OFFSET_CAPTURE) && !preg_match(REV_NEGACION, substr($c, 0, $m[0][1]))) return true;
    return false;
}
/** Formas de nombrar un ejercicio: entero o por sus dos primeras palabras con contenido. */
function rev_nombra(string $frase, string $nombre): bool {
    $f = mb_strtolower($frase); $n = mb_strtolower($nombre); if ($n === '' || $n === 'ejercicio propio') return false;
    if (str_contains($f, $n)) return true;
    $p = array_slice(array_values(array_filter(explode(' ', $n), fn($x) => mb_strlen($x) > 3 && !in_array($x, ['para', 'desde', 'entre'], true))), 0, 2);
    return count($p) === 2 && str_contains($f, implode(' ', $p));
}
/** 1 = la frase dice que sube, -1 = que baja, 0 = nada claro. */
function rev_sentido(string $f): int {
    $s = rev_afirma($f, REV_SUBE); $b = rev_afirma($f, REV_BAJA);
    return $s === $b ? 0 : ($s ? 1 : -1);
}
function rev_numeros(string $t): array {
    $t = (string)preg_replace(['/\d{4}-\d{2}-\d{2}/', '/(?<=\d)[.\x{202F}\x{00A0} ](?=\d{3}(?!\d))/u', '/(?<=\d),(?=\d)/'], ['', '', '.'], $t);
    preg_match_all('/\d+(?:\.\d+)?/', $t, $m); $o = []; foreach ($m[0] as $n) $o[(string)(float)$n] = 1; return $o;
}

/**
 * Motivos por los que la respuesta no se puede enseñar ([] = correcta).
 * $ctx: lo que se le mandó a la IA. $dicho: todo el texto que recibió (datos, conversación y pregunta).
 */
function coach_revisar(string $t, array $ctx, string $dicho): array {
    $mal = [];
    if (mb_strlen($t) > COACH_MAX_RESPUESTA || !preg_match('/\p{L}{2}/u', $t)) $mal[] = 'forma';
    if (preg_match(REV_INTERNO, $t)) $mal[] = 'interno';
    foreach (REV_PROHIBIDO as $k => $p) if (rev_afirma($t, $p)) $mal[] = $k;
    if (coach_cifras_ajenas($t, (string)preg_replace('/\d{4}-\d{2}-\d{2}/', '', $dicho))) $mal[] = 'cifra_modulo';

    // Kilos y porcentajes: solo los del registro, o la diferencia entre dos marcas del mismo ejercicio
    $rend = $ctx['mes']['rendimiento'] ?? []; $hay = rev_numeros($dicho); $gana = [];
    foreach ($rend as $r) $gana[(string)abs(round($r['mejor_28_dias']['kg'] - $r['mejor_28_anteriores']['kg'], 2))] = 1;
    foreach ($ctx['cifras']['marcas'] ?? [] as $r) $gana[(string)abs(round($r['kg'] - $r['antes'], 2))] = 1;
    $plano = (string)preg_replace('/(?<=\d),(?=\d)/', '.', $t);
    preg_match_all('/(\d+(?:\.\d+)?)\s*(kg|kilos|kilogramos|lb|libras|%|por ciento)/iu', $plano, $m, PREG_SET_ORDER);
    foreach ($m as [, $n, $u]) { $n = (string)(float)$n; if (!isset($hay[$n]) && !(isset($gana[$n]) && preg_match('/^k/i', $u))) { $mal[] = 'cifra_carga'; break; } }

    if (rev_afirma($t, '/\b(un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien)\s+(y \w+ )?(kilos?|kilogramos?|por ciento)\b/iu')) $mal[] = 'cifra_carga';   // en letra no se puede comprobar

    // Lo que la persona ya hizo: sesiones y series contadas por el servidor
    $c = $ctx['cifras'] ?? []; $sem = $ctx['mes']['semanas'] ?? [];
    foreach (['sesiones' => 'sesiones|entrenamientos', 'series' => 'series'] as $campo => $pal) {
        $ok = [(int)($c['semana'][$campo] ?? 0), (int)($c['anterior'][$campo] ?? 0), ...array_map('intval', array_column($sem, $campo)), array_sum(array_column($sem, $campo))];
        if ($campo === 'series') $ok = [...$ok, ...array_map('intval', array_values((array)($c['musculos'] ?? [])))]; else $ok = [...$ok, ...array_map('intval', array_column($ctx['historial'] ?? [], 'veces'))];
        $ok[] = abs($ok[0] - $ok[1]);
        if (preg_match_all('/\b(?:hiciste|completaste|llevas|registraste|entrenaste|acumulas|has hecho|has completado)\b[^.;]{0,30}?(\d+)\s+(?:' . $pal . ')/iu', $t, $m)) foreach ($m[1] as $n) if (!in_array((int)$n, $ok, true)) $mal[] = 'cifra_registro';
    }

    // Hacia dónde van las cosas: por ejercicio, por semana, en el descanso y frente a los objetivos
    $estado = array_column($ctx['informe_del_motor']['ejercicios'] ?? [], 'estado', 'id'); $nombres = array_column($ctx['historial'] ?? [], 'id', 'nombre');
    $a = $ctx['descanso']['ultimos_7_dias'] ?? []; $b = $ctx['descanso']['los_7_anteriores'] ?? []; $nu = $ctx['alimentacion'] ?? null; $ob = (array)($nu['objetivos_que_puso_la_persona'] ?? []);
    foreach (rev_frases($t) as $f) {
        $dir = []; $v = rev_sentido($f);
        foreach ($rend as $r) if (rev_nombra($f, $r['ejercicio'])) $dir[] = [$r['mejor_28_dias']['kg'], $r['mejor_28_dias']['reps']] <=> [$r['mejor_28_anteriores']['kg'], $r['mejor_28_anteriores']['reps']];
        $dir = array_values(array_unique($dir));
        if ($v && count($dir) === 1 && $dir[0] !== 0 && $dir[0] !== $v) $mal[] = 'sentido_ejercicio';
        $est = []; foreach ($nombres as $nom => $id) if (isset($estado[$id]) && rev_nombra($f, (string)$nom)) $est[] = $estado[$id];
        if ($est && !in_array('estancado', $est, true) && in_array('progresa', $est, true) && rev_afirma($f, '/\bestancad/iu')) $mal[] = 'estado_ejercicio';
        if (preg_match('/semana (anterior|pasada)|(que|a) la (anterior|pasada)/iu', $f)) {
            $mas = rev_afirma($f, '/\bm[aá]s\b/iu'); $menos = rev_afirma($f, '/\bmenos\b/iu');
            if ($mas !== $menos) foreach (['series', 'sesiones'] as $campo) if (preg_match('/\b(m[aá]s|menos)\s+' . $campo . '\b|\b' . $campo . '\b[^.;]{0,12}\b(m[aá]s|menos) que/iu', $f) && (($c['semana'][$campo] ?? 0) <=> ($c['anterior'][$campo] ?? 0)) !== ($mas ? 1 : -1)) $mal[] = 'sentido_semana';
            if ($v && preg_match('/\b(volumen|series|trabajo)\b/iu', $f) && !$dir && (($c['semana']['series'] ?? 0) <=> ($c['anterior']['series'] ?? 0)) !== $v) $mal[] = 'sentido_semana';
            if ($mas !== $menos && preg_match('/\b(entren(aste|as|ado)|trabaj(aste|as|ado)|hiciste)\s+(m[aá]s|menos) que\b/iu', $f) && (($c['semana']['series'] ?? 0) <=> ($c['anterior']['series'] ?? 0)) !== ($mas ? 1 : -1)) $mal[] = 'sentido_semana';
            if ($mas !== $menos && preg_match('/\b(dorm\w+|sue[ñn]o)\b[^.;]{0,25}\b(m[aá]s|menos)\b/iu', $f) && isset($a['horas_de_sueno'], $b['horas_de_sueno']) && ($a['horas_de_sueno'] <=> $b['horas_de_sueno']) !== ($mas ? 1 : -1)) $mal[] = 'sentido_descanso';
        }
        if ($v && preg_match('/\b(horas de sue[ñn]o|sue[ñn]o)\b[^.;,]{0,30}\b(sub|aument|baj|disminu)/iu', $f) && isset($a['horas_de_sueno'], $b['horas_de_sueno']) && ($a['horas_de_sueno'] <=> $b['horas_de_sueno']) !== $v) $mal[] = 'sentido_descanso';
        foreach (['fatiga_1_a_5' => 'fatiga|cansancio', 'estres_1_a_5' => 'estr[eé]s', 'calidad_1_a_5' => 'calidad', 'carga_muscular_1_a_5' => 'carga muscular'] as $k => $pal)
            if ($v && isset($a[$k], $b[$k]) && $a[$k] !== $b[$k] && preg_match('/\b(' . $pal . ')\b[^.;,]{0,40}\b(sub|aument|baj|disminu)/iu', $f) && ($a[$k] <=> $b[$k]) !== $v) $mal[] = 'sentido_descanso';
        if ($nu && preg_match('/objetivo/iu', $f)) foreach (['kcal' => 'kcal|calor[ií]a', 'proteina_g' => 'prote[ií]na', 'carbohidratos_g' => 'carbohidrato', 'grasa_g' => 'grasa', 'agua_ml' => 'agua'] as $k => $pal) {
            $x = $nu['media_7_dias'][$k] ?? null; if ($x === null || empty($ob[$k]) || !preg_match('/' . $pal . '/iu', $f)) continue;
            if (($x < $ob[$k] * .95 && rev_afirma($f, '/\b(super(ad\w*|as)|alcanza(s|do)|cumpl\w+|llegas|por encima)\b/iu')) || ($x > $ob[$k] * 1.05 && preg_match('/\b(por debajo|no llegas|no alcanzas|te faltan?)\b/iu', $f))) $mal[] = 'sentido_objetivo';
        }
        foreach ($ctx['ejercicios_con_molestia_marcada'] ?? [] as $nom) if (rev_nombra($f, $nom) && rev_afirma($f, '/\b(sub[ei]\w*|aument\w+|a[ñn]ad\w+|m[aá]s (peso|series|carga))\b/iu')) $mal[] = 'carga_con_molestia';
    }
    if (($ctx['nivel'] ?? null) === 'principiante' && rev_afirma($t, '/\b(al|hasta el) fallo\b/iu')) $mal[] = 'fallo_principiante';
    return array_values(array_unique($mal));
}
