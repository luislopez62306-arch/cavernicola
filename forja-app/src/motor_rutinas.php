<?php
declare(strict_types=1);

/**
 * Generador de rutinas 2.0 en el servidor. Mismas reglas (data/reglas.json) y mismo catálogo (data/ejercicios.json)
 * que tools/generador.js: para el mismo perfil, los dos dan la misma rutina (tests/fase6b/paridad.js lo comprueba).
 * Si cambias algo aquí, cámbialo también allí.
 */
final class MotorRutinas {
    const EQUIPO = ['barra', 'mancuernas', 'maquina', 'polea', 'smith', 'banda', 'banco', 'dominadas', 'paralelas'];
    const CUBRE = ['banco' => ['banco', 'barra', 'smith', 'maquina'], 'banco-romano' => ['maquina'], 'dominadas' => ['dominadas'], 'paralelas' => ['paralelas']];
    const DIF = ['principiante' => 2, 'intermedio' => 3, 'avanzado' => 3];
    const EMPUJE = ['empuje-inclinado', 'empuje-horizontal', 'empuje-declinado', 'empuje-vertical'];
    const TIRON = ['traccion-vertical', 'traccion-horizontal', 'extension-hombro', 'elevacion-posterior'];

    public array $R;
    private array $lista = [];
    private array $porId = [];
    private array $niveles;
    private array $nombres = [];

    public function __construct(array $catalogo, array $reglas) {
        $this->R = $reglas;
        $this->niveles = array_keys($reglas['niveles']);
        foreach ($catalogo as $i => $x) {
            $x['pos'] = $i; $x['g'] = $this->grupos($x['musculo']); $x['indirectos'] = $x['indirectos'] ?? [];
            $this->lista[] = $x; $this->porId[$x['id']] = $x;
            foreach (array_merge([$x['nombre']], $x['alias'] ?? []) as $n) $this->nombres[self::llave($n)] ??= $x['id'];
        }
    }
    public static function deArchivos(): self {
        static $m = null;
        if ($m) return $m;
        $lee = fn(string $f) => json_decode((string)file_get_contents(__DIR__ . '/../data/' . $f), true, 512, JSON_THROW_ON_ERROR);
        $c = $lee('ejercicios.json');
        return $m = new self($c['ejercicios'] ?? $c, $lee('reglas.json'));
    }
    private static function llave(string $s): string { return trim((string)preg_replace('/\s+/u', ' ', mb_strtolower($s))); }
    public function ficha(string $id): ?array { return $this->porId[$id] ?? null; }
    public function porNombre(string $nombre): ?array { $id = $this->nombres[self::llave($nombre)] ?? null; return $id ? $this->porId[$id] : null; }
    /** id => [nombre, músculo] para formularios. */
    public function catalogo(): array { $o = []; foreach ($this->lista as $x) if (($x['generador'] ?? true) !== false) $o[$x['id']] = [$x['nombre'], $x['g'][0] ?? '']; return $o; }

    /** Nombres que puede usar esa persona: su equipo, su nivel y sin lo que excluyó. */
    public function nombresPara(array $o): array { $p = $this->perfil($o); $n = []; foreach ($this->lista as $x) if (($x['generador'] ?? true) !== false && $this->apto($x, $p)) $n[] = $x['nombre']; return $n; }
    private function grupos(string $et): array {
        $m = mb_strtolower($et); $g = [];
        foreach ($this->R['claves_musculo'] as [$k, $v]) if (str_contains($m, $k) && !in_array($v, $g, true)) $g[] = $v;
        return $g;
    }
    /** Series directas por músculo de una rutina en pantalla: [['ej' => [['id', 'series'], …]], …]. */
    public function directas(array $dias): array { $o = []; foreach ($dias as $d) foreach ($d['ej'] as $e) foreach ($this->porId[$e['id']]['g'] ?? [] as $g) $o[$g] = ($o[$g] ?? 0) + $e['series']; return $o; }
    private static function pct(int $n, int $p): int { return intdiv($n * $p + 50, 100); }
    private static function frase(array $l): string { $l = array_values($l); return count($l) < 2 ? implode('', $l) : implode(', ', array_slice($l, 0, -1)) . ' y ' . end($l); }
    private function musculo(string $m): string { return mb_strtolower($this->R['musculos'][$m]); }

    private function disponible(array $x, ?array $equipo): bool {
        if ($equipo === null) return true;
        if ($x['equipo'] !== 'corporal' && !in_array($x['equipo'], $equipo, true)) return false;
        if (!in_array('detalle', $equipo, true)) return true;
        foreach ($x['requiere'] ?? [] as $q) if (!array_intersect(self::CUBRE[$q], $equipo)) return false;
        return true;
    }

    /** Convierte lo que llegue (formulario, perfil guardado, coach) en un perfil válido. */
    public function perfil(array $p): array {
        $R = $this->R;
        $lista = fn($v) => is_array($v) ? array_values(array_unique(array_filter($v, 'is_string'))) : [];
        $uno = fn($v, array $ops, string $d) => is_string($v) && in_array($v, $ops, true) ? $v : $d;
        $ent = fn($v) => is_int($v) || (is_string($v) && preg_match('/^\s*-?\d+/', $v)) ? (int)$v : 0;
        $dias = max(2, min(6, $ent($p['dias'] ?? 0) ?: 4));
        $mus = fn($v) => array_values(array_filter($lista($v), fn($m) => isset($R['musculos'][$m])));
        $custom = is_array($p['dias_custom'] ?? null) ? array_values(array_filter(array_map($mus, array_slice($p['dias_custom'], 0, 6)))) : [];
        $min = $ent($p['minutos'] ?? 0);
        $ids = fn($v, int $n) => array_slice(array_values(array_filter($lista($v), fn($i) => isset($this->porId[$i]))), 0, $n);
        return [
            'nivel' => $uno($p['nivel'] ?? null, $this->niveles, 'principiante'), 'objetivo' => $uno($p['objetivo'] ?? null, array_keys($R['objetivos']), 'masa'),
            'dias' => ($p['reparto'] ?? null) === 'custom' && $custom ? count($custom) : $dias, 'minutos' => in_array($min, $R['tiempo']['minutos'], true) ? $min : $R['tiempo']['defecto'],
            'equipo' => is_array($p['equipo'] ?? null) ? array_values(array_filter($lista($p['equipo']), fn($k) => $k === 'detalle' || in_array($k, self::EQUIPO, true))) : null,
            'prioridades' => array_slice($mus($p['prioridades'] ?? []), 0, 3), 'favoritos' => $ids($p['favoritos'] ?? [], 12), 'excluidos' => $ids($p['excluidos'] ?? [], 40),
            'estilo' => $uno($p['estilo'] ?? null, ['mixto', 'maquinas', 'libres'], 'mixto'), 'tecnicas' => array_values(array_filter($lista($p['tecnicas'] ?? []), fn($t) => isset($R['tecnicas'][$t]))),
            'rendimiento' => $uno($p['rendimiento'] ?? null, ['progresa', 'lento', 'estancado'], 'progresa'),
            'pausa' => ($p['pausa'] ?? false) === true, 'semanas' => isset($R['periodos'][(string)$ent($p['semanas'] ?? 0)]) ? $ent($p['semanas']) : 6,
            'reparto' => $uno($p['reparto'] ?? null, array_keys($R['repartos']), 'auto'), 'dias_custom' => $custom,
            'les' => $uno($p['les'] ?? null, ['rodilla', 'hombro', 'lumbar'], 'ninguna'), 'recup' => $uno($p['recup'] ?? null, ['buena', 'media', 'baja'], 'sin'),
        ];
    }

    private function baseDe(string $k, int $dias): ?string {
        $r = $this->R['repartos'][$k];
        return isset($r['dias']) ? (isset($r['dias'][(string)$dias]) ? $k : null) : ($r['base'][(string)$dias] ?? null);
    }
    /** @return array{clave:string,motivo:string[],privado:string[]} */
    public function elegirReparto(array $p): array {
        $r = fn(string $c, array $m, array $priv = []) => ['clave' => $c, 'motivo' => $m, 'privado' => $priv];
        $pr = $p['prioridades'];
        if ($p['pausa']) return $r('regreso', ['Vienes de una pausa: conviene volver con menos series y más margen.']);
        if ($p['equipo'] !== null && !array_intersect(['barra', 'maquina', 'polea', 'smith'], $p['equipo'])) return $r('casa', ['Con el equipo que marcaste no hay barra, máquinas ni poleas: la rutina se arma con lo que tienes en casa.']);
        if ($p['objetivo'] === 'powerbuilding' && $p['dias'] >= 3) return $r('power', ['Tu objetivo combina fuerza y músculo: cada día abre con un básico pesado.']);
        if ($p['recup'] === 'baja' && $p['dias'] <= 4) return $r('bajo', [], ['Dijiste que te cuesta recuperarte: se elige un reparto con menos series.']);
        if ($p['minutos'] <= 30 && $p['dias'] <= 4) return $r('bajo', ['Con 30 minutos por sesión rinde más hacer pocas series bien hechas.']);
        if ($p['nivel'] === 'avanzado' && count($pr) === 1 && $p['dias'] >= 4) return $r('especial', ['Con experiencia y una sola prioridad (' . $this->musculo($pr[0]) . ') se puede dar un día más a ese músculo y mantener el resto.']);
        if ($p['dias'] <= 3) return $r('full', ['Con ' . $p['dias'] . ' días, el cuerpo completo permite repetir cada músculo en la semana.']);
        if ($p['dias'] === 4) return $r('ul', ['Con 4 días, torso y pierna entrena cada músculo dos veces con descanso entre medias.']);
        if ($p['dias'] === 5) return $r('ul_ppl', ['Con 5 días, combinar torso/pierna con empuje/tirón/pierna deja cada músculo en dos sesiones.']);
        if (array_intersect(['biceps', 'triceps', 'hombro'], $pr)) return $r('arnold', ['Con 6 días y prioridad en hombros o brazos, este reparto les da su propio día.']);
        return $r('ppl', ['Con 6 días, empuje/tirón/pierna repetido dos veces reparte bien el trabajo.']);
    }

    private function objetivos(array $p, string $clave): array {
        $V = $this->R['volumen']; $rep = $this->R['repartos'][$clave]; $out = [];
        $suma = $this->R['ajuste_objetivo'][$p['objetivo']] ?? []; $mant = $this->R['mantener_objetivo'][$p['objetivo']] ?? [];
        foreach (array_keys($this->R['musculos']) as $m) {
            $v = $V['base'][$p['nivel']][$m]; $prio = in_array($m, $p['prioridades'], true);
            if ($v === 0 && !$prio && !($clave === 'custom' && array_filter($p['dias_custom'], fn($d) => in_array($m, $d, true)))) { $out[$m] = 0; continue; }
            if ($v === 0) $v = 4;
            $v = self::pct($v, $this->R['objetivos'][$p['objetivo']]['vol']) + ($suma[$m] ?? 0);
            if (in_array($m, $mant, true) && !$prio) $v = self::pct($v, 60);
            if (isset($rep['vol'])) $v = self::pct($v, $rep['vol']);
            if (isset($rep['resto']) && $p['prioridades'] && !$prio) $v = self::pct($v, $rep['resto']);
            if ($p['recup'] !== 'sin') $v = self::pct($v, $V['recuperacion'][$p['recup']]);
            if ($prio) $v += $V['extra_prioridad'][$p['nivel']];
            $out[$m] = max(2, min($V['techo'][$p['nivel']][$m], $v));
        }
        // Priorizar el pecho no puede dejar la espalda atrás: su objetivo es al menos el 80 % del de pecho
        $out['dorsal'] = min($V['techo'][$p['nivel']]['dorsal'], max($out['dorsal'], self::pct($out['pecho'], 80)));
        return $out;
    }

    private function apto(array $x, array $p): bool {
        return ($x['generador'] ?? true) !== false && ($x['carga'] ?? '') !== 'combinada' && $this->disponible($x, $p['equipo']) && $x['dificultad'] <= self::DIF[$p['nivel']]
            && !in_array($x['id'], $p['excluidos'], true) && !($p['les'] !== 'ninguna' && in_array($p['les'], $x['exige'] ?? [], true));
    }
    private function techo(array $p, string $g): int { return $this->R['volumen']['techo'][$p['nivel']][$g]; }
    private function nota(array $x, array $p, array $cx): int {
        foreach ($x['g'] as $g) if (($cx['hechas'][$g] ?? 0) + 2 > $this->techo($p, $g)) return -1000;
        $n = 100 - $x['orden'] * 5;
        if (in_array($x['id'], $p['favoritos'], true)) $n += 60;
        if (in_array($x['id'], $cx['semana'], true)) $n -= 25;
        if ($p['nivel'] === 'principiante' && $x['dificultad'] === 1) $n += 12;
        if ($p['nivel'] === 'intermedio' && $x['dificultad'] === 3) $n -= 15;
        if ($p['estilo'] === 'maquinas' && in_array($x['equipo'], ['maquina', 'polea', 'smith'], true)) $n += 25;
        if ($p['estilo'] === 'libres' && in_array($x['equipo'], ['barra', 'mancuernas'], true)) $n += 25;
        if (!empty($x['unilateral']) && $p['minutos'] <= 45) $n -= 12;
        if ($cx['principal'] && !empty($x['riesgo'])) $n += 30;
        foreach (array_slice($x['g'], 1) as $g) if (($cx['hechas'][$g] ?? 0) + $cx['n'] > $this->techo($p, $g)) $n -= 40;
        return $n;
    }
    private function elegir(string $m, string $patron, array $p, array $cx): ?array {
        $mejor = null; $mn = -100;
        foreach ($this->lista as $x) {
            if ($x['patron'] !== $patron || ($x['g'][0] ?? '') !== $m || in_array($x['id'], $cx['sesion'], true) || count(array_filter($cx['sesion'], fn($i) => $this->porId[$i]['patron'] === $patron)) > 1 || !$this->apto($x, $p)) continue;
            $n = $this->nota($x, $p, $cx);
            if ($mejor === null ? $n > $mn : ($n > $mn || ($n === $mn && $x['orden'] < $mejor['orden']))) { $mejor = $x; $mn = $n; }
        }
        return $mejor;
    }
    private function familia(string $a, string $b): bool { foreach ($this->R['familias'] as $f) if (in_array($a, $f, true) && in_array($b, $f, true)) return true; return false; }
    /** Otros ejercicios que cumplen la misma función con el equipo indicado, del más al menos parecido. */
    public function alternativas(string $id, array $perfil, array $evitar = [], int $n = 3): array {
        $x = $this->porId[$id] ?? null; if (!$x) return [];
        $q = $this->perfil($perfil); $out = []; $evitar[] = $id;
        // Si no queda ninguno del mismo movimiento o familia, vale otro que trabaje el mismo músculo antes que dejar el hueco
        foreach ([false, true] as $amplio) if (!$out) foreach ($this->lista as $y) {
            if (in_array($y['id'], $evitar, true) || ($y['g'][0] ?? '') !== ($x['g'][0] ?? '') || !$this->apto($y, $q)) continue;
            $mismo = $y['patron'] === $x['patron']; if (!$mismo && !$this->familia($x['patron'], $y['patron']) && !($amplio && $y['musculo'] === $x['musculo'])) continue;
            $out[] = [($mismo ? 50 : 0) + ($y['musculo'] === $x['musculo'] ? 10 : 0) + ($y['tipo'] === $x['tipo'] ? 10 : 0) + (in_array($y['id'], $q['favoritos'], true) ? 20 : 0) - $y['orden'] * 2, $y['pos'], $y['id']];
        }
        usort($out, fn($a, $b) => $b[0] <=> $a[0] ?: $a[1] <=> $b[1]);
        return array_map(fn($y) => $y[2], array_slice($out, 0, $n));
    }

    private static function txtDesc(int $s): string { return $s < 120 ? $s . ' s' : ($s % 60 === 0 ? (string)intdiv($s, 60) : intdiv($s, 60) . ',5') . ' min'; }
    private static function pesado(array $x): bool { return $x['tipo'] === 'c' && in_array($x['equipo'], ['barra', 'smith', 'maquina', 'polea'], true); }
    private function pauta(array $x, array $p, ?string $principal, bool $suave): array {
        $C = $this->R['carga']; $n = $p['nivel']; $c = $C[$x['tipo']];
        $o = ['reps' => $c['reps'][$n === 'principiante' ? 1 : 0], 'rir' => $c['rir'][$n], 'seg' => $c['desc'][$n], 'tempo' => $c['tempo']];
        if ($p['objetivo'] === 'bajar') { $o['seg'] = min($o['seg'], $C['bajar']['desc'][$x['tipo']]); if ($x['tipo'] === 'i') $o['reps'] = $C['bajar']['reps_i']; }
        if (!empty($x['riesgo'])) $o['rir'] = $C['rir_riesgo'][$n];
        if ($principal && self::pesado($x)) { $o['reps'] = $C['principal'][$principal][$n][0]; $o['seg'] = $C['principal']['desc']; if ($n !== 'principiante' && empty($x['riesgo'])) $o['rir'] = '1–2'; }
        if ($p['minutos'] <= 45 && !$principal) $o['seg'] = min($o['seg'], $C['bajar']['desc'][$x['tipo']]);
        if ($suave) $o['rir'] = '3';
        return $o;
    }

    private function segSerie(string $reps, bool $uni): int {
        $T = $this->R['tiempo']; $t = $T['trabajo'];
        if (preg_match('/^(\d+)(?:[–-](\d+))?$/u', $reps, $m)) $t = max($T['trabajo_min'], min($T['trabajo_max'], intdiv(((int)$m[1] + (int)($m[2] ?? $m[1])) * $T['por_rep'], 2)));
        return $uni ? $t * 2 : $t;
    }
    private function minutosDe(array $ej): int {
        if (!$ej) return 0;
        $T = $this->R['tiempo']; $s = $T['calentamiento'] + $T['aproximacion'] + 30;
        foreach (array_values($ej) as $i => $e) {
            $x = $this->porId[$e->id];
            $s += $e->series * $this->segSerie((string)$e->reps, !empty($x['unilateral'])) + max(0, $e->series - 1) * ($e->tech === 'ss' ? self::pct($e->seg, 50) : $e->seg) + $e->extra * 45 + $T['cambio'] + ($i && $x['tipo'] === 'c' ? $T['aproximacion_extra'] : 0);
        }
        return intdiv($s, 60);
    }

    private function contar(array $dias): array {
        $d = $i = $f = [];
        foreach ($dias as $k => $dia) foreach ($dia as $e) {
            $x = $this->porId[$e->id] ?? null; if (!$x) continue; $n = $e->series + ($e->extra ?? 0);
            foreach ($x['g'] as $g) { $d[$g] = ($d[$g] ?? 0) + $n; $f[$g][$k] = 1; }
            foreach ($x['indirectos'] as $g) if (!in_array($g, $x['g'], true)) $i[$g] = ($i[$g] ?? 0) + $n;
        }
        return [$d, $i, $f];
    }

    private function diasDe(array $p, string $clave): array {
        if ($clave === 'custom') return array_map(fn($ms, $i) => ['Día ' . ($i + 1), $ms], $p['dias_custom'], array_keys($p['dias_custom']));
        $tabla = $this->R['repartos'][$this->baseDe($clave, $p['dias'])]['dias'][(string)$p['dias']]; $tope = $this->R['repartos'][$clave]['prioridad'] ?? 0;
        if ($tope) foreach ($p['prioridades'] as $m) {
            $veces = count(array_filter($tabla, fn($d) => in_array($m, $d[1], true)));
            for ($i = count($tabla) - 1; $i >= 0 && $veces < $tope; $i--) if (!in_array($m, $tabla[$i][1], true)) { $tabla[$i][1][] = $m; $veces++; }
        }
        foreach ($p['prioridades'] as $m) {
            if (array_filter($tabla, fn($d) => in_array($m, $d[1], true))) continue;
            $con = array_slice(array_keys(array_filter($tabla, fn($d) => in_array($this->R['acompana'][$m] ?? '', $d[1], true))), 0, 2);
            foreach ($con ?: [0] as $k) $tabla[$k][1][] = $m;
        }
        return $tabla;
    }

    private function suma(array &$hechas, object $e, int $n): void { foreach ($this->porId[$e->id]['g'] as $g) $hechas[$g] = ($hechas[$g] ?? 0) + $n; }
    private static function fila(array $x, string $m, int $n, array $r, int $cabeza = 0): object {
        return (object)['id' => $x['id'], 'm' => $m, 'tipo' => $x['tipo'], 'series' => $n, 'extra' => 0, 'reps' => $r['reps'], 'rir' => $r['rir'], 'seg' => $r['seg'], 'tempo' => $r['tempo'], 'tech' => '', 'cabeza' => $cabeza];
    }

    public function generar(array $o): array {
        $R = $this->R; $V = $R['volumen']; $T = $R['tiempo'];
        $p = $this->perfil($o); $nv = $p['nivel']; $avisos = []; $notas = [];
        $sug = $this->elegirReparto($p); $clave = $p['reparto'] === 'auto' ? $sug['clave'] : $p['reparto']; $manual = $p['reparto'] !== 'auto';
        if ($clave === 'custom' && !$p['dias_custom']) { $avisos[] = 'La rutina personalizada necesita al menos un día con músculos: se usó el reparto sugerido.'; $clave = $sug['clave']; $manual = false; }
        if ($clave !== 'custom' && !$this->baseDe($clave, $p['dias'])) {
            $r = $R['repartos'][$clave]; $admite = array_map('intval', array_keys($r['dias'] ?? $r['base'])); $antes = $p['dias'];
            $abajo = array_filter($admite, fn($n) => $n < $p['dias']);
            if ($abajo) { $p['dias'] = max($abajo); $avisos[] = $r['l'] . ' se organiza en ' . self::frase($admite) . ' días: la rutina tiene ' . $p['dias'] . ' en lugar de ' . $antes . '.'; }
            else { $avisos[] = $r['l'] . ' necesita al menos ' . min($admite) . ' días y tienes ' . $antes . ': se usó el reparto sugerido.'; $clave = $sug['clave']; $manual = false; }
        }
        $rep = $R['repartos'][$clave];
        if (isset($rep['equipo'])) $p['equipo'] = array_merge(['detalle'], $p['equipo'] !== null ? array_values(array_filter($p['equipo'], fn($k) => in_array($k, $rep['equipo'], true))) : $rep['equipo']);
        $suave = !empty($rep['suave']); $principal = $rep['principal'] ?? (in_array($p['objetivo'], ['fuerza', 'powerbuilding'], true) ? $p['objetivo'] : null);
        $meta = $this->objetivos($p, $clave); $tabla = $this->diasDe($p, $clave); $hechas = []; $semana = []; $vez = []; $recortes = []; $sinEjercicio = [];
        $tiene = fn(string $m, int $desde = 0) => count(array_filter($tabla, fn($d, $i) => $i >= $desde && in_array($m, $d[1], true), ARRAY_FILTER_USE_BOTH));
        if ($clave === 'custom') foreach ($meta as $m => $_) if (!$tiene($m)) $meta[$m] = 0;
        $plan = $meta; $total = 0;
        foreach ($meta as $m => $v) $total += $m === 'gluteo' && !in_array($m, $p['prioridades'], true) ? 0 : $v;
        $caben = count($tabla) * min($V['sesion_series'][$nv], intdiv($p['minutos'] * 60 - $T['calentamiento'] - $T['aproximacion'], $T['por_serie'][$nv]));
        if ($total > $caben) {
            $pide = 0; foreach ($p['prioridades'] as $m) $pide += $meta[$m];
            $fijo = min($pide, intdiv($caben * 40, 100)); $f = max(30, intdiv(100 * max(0, $caben - $fijo), max(1, $total - $pide)));
            if ($pide) foreach ($p['prioridades'] as $m) $plan[$m] = max(2, intdiv($meta[$m] * $fijo, $pide));
            foreach ($plan as $m => $v) if ($v && !in_array($m, $p['prioridades'], true)) $plan[$m] = max(2, self::pct($v, $f));
        }
        $dias = [];
        foreach ($tabla as $di => [$nombre, $ms]) {
            $orden = array_merge(array_filter($ms, fn($m) => in_array($m, $p['prioridades'], true)), array_filter($ms, fn($m) => !in_array($m, $p['prioridades'], true)));
            $ej = []; $sesion = [];
            foreach ($orden as $m) {
                $falta = $plan[$m] - ($hechas[$m] ?? 0); if ($falta <= 0) continue;
                $quedan = max(1, $tiene($m, $di));
                if ($quedan > 1 && count($ej) >= 3 && !in_array($m, $p['prioridades'], true) && ($this->minutosDe($ej) + 6 > $p['minutos'] || count($ej) >= $V['sesion_ejercicios'][$nv])) continue;
                $k = $vez[$m] = isset($vez[$m]) ? $vez[$m] + 1 : 0;
                $cupo = min($V['sesion_musculo'][$nv], intdiv($falta + $quedan - 1, $quedan));
                if ($falta < 2) continue;
                if ($falta <= 3) $cupo = $falta; elseif ($cupo < 2) $cupo = 2;
                $max = $V['series_ejercicio'][$nv]; $partes = $cupo === $max + 1 && $plan[$m] <= 6 ? 1 : intdiv($cupo + $max - 1, $max); $sec = $R['secuencias'][$m][$k % count($R['secuencias'][$m])];
                $esPrincipal = $principal && !$ej && isset($R['principales'][$m]);
                $puestas = 0; $patrones = $esPrincipal ? array_values(array_unique(array_merge([$R['principales'][$m]], $sec))) : $sec; $hueco = 0;
                for ($i = 0; $i < $partes; $i++) {
                    $n = max(2, intdiv($cupo, $partes) + ($i < $cupo % $partes ? 1 : 0)); $x = null; $cabeza = false;
                    while ($hueco < count($patrones) && !$x) { $cabeza = $esPrincipal && !$ej; $x = $this->elegir($m, $patrones[$hueco++], $p, ['sesion' => $sesion, 'semana' => $semana, 'hechas' => $hechas, 'n' => $n, 'principal' => $cabeza]); }
                    if (!$x) for ($q = 0; $q < count($patrones) && !$x; $q++) $x = $this->elegir($m, $patrones[$q], $p, ['sesion' => $sesion, 'semana' => $semana, 'hechas' => $hechas, 'n' => $n, 'principal' => false]);
                    if (!$x) { if (!$puestas && !in_array($m, $sinEjercicio, true)) $sinEjercicio[] = $m; break; }
                    if ($cabeza && self::pesado($x)) $n = max($n, $R['carga']['principal'][$principal][$nv][1]);
                    foreach ($x['g'] as $g) $n = min($n, $this->techo($p, $g) - ($hechas[$g] ?? 0));
                    if ($n < 2) break;
                    $e = self::fila($x, $m, $n, $this->pauta($x, $p, $cabeza ? $principal : null, $suave), $cabeza ? 1 : 0);
                    $ej[] = $e; $this->suma($hechas, $e, $n); $sesion[] = $x['id']; $semana[] = $x['id']; $puestas += $n;
                    if ($puestas >= $cupo) break;
                }
            }
            $this->ajustarTope($ej, $p, $hechas, $recortes);
            $dias[] = (object)['nombre' => $nombre, 'ms' => $ms, 'sesion' => $sesion, 'ejercicios' => $ej, 'minutos' => 0];
        }
        $this->completar($dias, $p, $meta, $hechas, $semana, $suave);
        if ($this->equilibrar($dias, $p, $hechas)) $avisos[] = 'Se pasaron series de empuje a tracción para que la espalda no se quede atrás.';
        if ($this->pierna($dias, $p, $hechas)) $avisos[] = 'Se repartieron las series de pierna para que el femoral no se quede atrás del cuádriceps.';
        array_push($avisos, ...$this->nivelar($dias, $p, $clave));
        $fst = (object)['puesto' => false, 'm' => null];
        foreach ($dias as $d) { $this->tecnicas($d->ejercicios, $p, $hechas, $avisos, $fst); $this->ajustarTope($d->ejercicios, $p, $hechas, $recortes); }
        $this->equilibrar($dias, $p, $hechas);
        if ($fst->m && !$fst->puesto) $avisos[] = 'FST-7 no cabe en el volumen semanal de ' . $this->musculo($fst->m) . ': no se añadió.';
        for ($i = count($dias) - 1; $i >= 0; $i--) if (!$dias[$i]->ejercicios) { $avisos[] = '«' . $dias[$i]->nombre . '» quedó sin ejercicios y se quitó de la rutina.'; array_splice($dias, $i, 1); }

        if ($sinEjercicio) $avisos[] = 'Con tu equipo y tus exclusiones no hay ejercicio para ' . self::frase(array_map([$this, 'musculo'], $sinEjercicio)) . ': ese trabajo no está en la rutina.';
        if ($this->balance(array_map(fn($d) => $d->ejercicios, $dias), $p)['mal']) $avisos[] = 'Con este tiempo y estas prioridades la tracción queda corta frente al empuje: añade un remo si un día te sobra tiempo.';
        [$d, $ind, $f] = $this->contar(array_map(fn($x) => $x->ejercicios, $dias)); $pres = [];
        foreach (array_keys($R['musculos']) as $m) if ($meta[$m] > 0 || !empty($d[$m]) || !empty($ind[$m])) $pres[] = ['m' => $m, 'objetivo' => $meta[$m], 'directas' => $d[$m] ?? 0, 'indirectas' => $ind[$m] ?? 0, 'dias' => count($f[$m] ?? []), 'techo' => $this->techo($p, $m)];
        $quedan = array_values(array_filter($pres, fn($x) => $x['directas'] < $x['objetivo']));
        if ($total > $caben) $avisos[] = 'En ' . count($tabla) . ' sesiones de ' . $p['minutos'] . ' minutos caben unas ' . $caben . ' series de las ' . $total . ' de tu objetivo: se redujo todo en proporción' . ($p['prioridades'] ? ', menos tu prioridad' : '') . '. Con más tiempo o un día más se recuperan.';
        $recortado = array_filter(array_map(fn($x) => $x['m'], $quedan), fn($m) => isset($recortes[$m]));
        if ($recortado) $avisos[] = 'Para que las sesiones no se alarguen se recortaron series de ' . self::frase(array_map([$this, 'musculo'], $recortado)) . '.';
        if ($quedan) $avisos[] = 'Quedan por debajo de tu objetivo semanal: ' . self::frase(array_map(fn($x) => $this->musculo($x['m']) . ' (' . $x['directas'] . ' de ' . $x['objetivo'] . ')', $quedan)) . '.';
        foreach ($dias as $x) { $x->minutos = $this->minutosDe($x->ejercicios); if ($x->minutos > $p['minutos']) $avisos[] = '«' . $x->nombre . '» se estima en ' . $x->minutos . ' minutos: con menos se quedaría en muy pocas series para que valga la pena.'; }

        if ($p['les'] !== 'ninguna') $notas[] = 'Por tu molestia en ' . ['rodilla' => 'la rodilla', 'hombro' => 'el hombro', 'lumbar' => 'la zona lumbar'][$p['les']] . ' no se incluyen los ejercicios que suelen exigir más esa zona. No es una rutina de rehabilitación.';
        if ($p['recup'] === 'baja') $notas[] = 'Bajé el volumen porque dijiste que te cuesta recuperarte.';
        if ($clave === $sug['clave']) array_push($notas, ...$sug['privado']);
        $motivo = $manual ? ['Elegiste este reparto.'] : $sug['motivo'];
        if ($manual && $clave !== $sug['clave']) $motivo[] = 'Por tu perfil, la sugerencia era ' . $R['repartos'][$sug['clave']]['l'] . '.';
        $motivo[] = $rep['t'];
        array_push($notas, 'Las series por músculo son una referencia orientativa, no una medida exacta de lo que tu cuerpo necesita.', 'Al llegar al tope del rango en todas las series, la app te propondrá subir el peso; tú decides.');
        if ($p['rendimiento'] === 'estancado') $notas[] = 'Si llevas tiempo sin mejorar, mantén estos ejercicios al menos 4 semanas y anota cada serie: así se ve qué cambiar.';
        if ($p['objetivo'] === 'bajar') $notas[] = 'El cardio suave va mejor lejos de los días de pierna y no se cuenta en estas series.';

        $salida = [];
        foreach ($dias as $x) {
            $ids = array_map(fn($e) => $e->id, $x->ejercicios); $ms = array_values(array_unique(array_map(fn($e) => $e->m, $x->ejercicios))); $primero = $this->porId[$ids[0]]; $filas = [];
            $cal = array_merge(['5 min de movimiento suave'], array_map(fn($m) => $R['calentamiento'][$m], array_slice($ms, 0, 3)));
            if (($primero['carga'] ?? '') !== 'corporal') $cal[] = 'Series de aproximación en ' . mb_strtolower($primero['nombre']) . ': 50 %×8 y 70 %×4 del peso de hoy';
            foreach ($x->ejercicios as $e) {
                $y = $this->porId[$e->id]; $alt = $this->alternativas($e->id, $p, $ids, 1)[0] ?? null;
                $filas[] = ['id' => $y['id'], 'nombre' => $y['nombre'], 'musculo' => $y['musculo'], 'tipo' => $y['tipo'], 'series' => $e->series, 'extra' => $e->extra, 'reps' => $e->reps, 'rir' => $e->rir, 'tempo' => $e->tempo, 'descanso' => self::txtDesc($e->seg), 'seg' => $e->seg,
                    'tecnica' => $y['instrucciones'], 'alternativa' => $alt ? $this->porId[$alt]['nombre'] : '—', 'tech' => $e->tech, 'mejora' => in_array($e->m, $p['prioridades'], true)];
            }
            $salida[] = ['nombre' => $x->nombre, 'minutos' => $x->minutos, 'prioridad' => (bool)array_intersect($ms, $p['prioridades']), 'musculos' => $ms, 'calentamiento' => $cal, 'ejercicios' => $filas, 'finisher' => ''];
        }
        $r = ['v' => 2, 'origen' => 'generador', 'nombre' => preg_replace('/ \(.*\)$/u', '', $rep['l']) . ' · ' . $p['dias'] . ' días', 'nivel' => $nv, 'objetivo' => $p['objetivo'], 'reparto' => $clave,
            'resumen' => $R['objetivos'][$p['objetivo']]['l'] . '. ' . $R['objetivos'][$p['objetivo']]['t'], 'motivo' => $motivo, 'dias' => $salida, 'semanas' => $p['semanas'], 'presupuesto' => $pres, 'avisos' => $avisos, 'notas' => $notas];
        if ($p['les'] !== 'ninguna') $r['salud'] = true;
        if ($p['recup'] !== 'sin') $r['recup'] = true;
        return $r;
    }

    private function completar(array $dias, array $p, array $meta, array &$hechas, array &$semana, bool $suave): void {
        $V = $this->R['volumen']; $nv = $p['nivel']; $sinSitio = [];
        $enDia = fn($d, $m) => array_sum(array_map(fn($e) => $e->m === $m ? $e->series : 0, $d->ejercicios)); $series = fn($d) => array_sum(array_map(fn($e) => $e->series, $d->ejercicios));
        $sirve = function (array $x, int $n) use (&$hechas, $p): bool { foreach ($x['g'] as $g) if (($hechas[$g] ?? 0) + $n > $this->techo($p, $g)) return false; return true; };
        while (true) {
            $faltan = array_values(array_filter(array_keys($meta), fn($m) => !in_array($m, $sinSitio, true) && $meta[$m] - ($hechas[$m] ?? 0) > 0));
            if (!$faltan) return;
            usort($faltan, fn($a, $b) => intdiv(($hechas[$a] ?? 0) * 1000, $meta[$a]) <=> intdiv(($hechas[$b] ?? 0) * 1000, $meta[$b]));
            $m = $faltan[0]; $resta = $meta[$m] - ($hechas[$m] ?? 0);
            $cand = array_values(array_filter($dias, fn($d) => in_array($m, $d->ms, true) && $enDia($d, $m) < $V['sesion_musculo'][$nv] && $series($d) < $V['sesion_series'][$nv]));
            usort($cand, fn($a, $b) => $enDia($a, $m) <=> $enDia($b, $m) ?: $this->minutosDe($a->ejercicios) <=> $this->minutosDe($b->ejercicios));
            $puesto = false;
            foreach ($cand as $d) {
                $e = null; foreach ($d->ejercicios as $y) if ($y->m === $m && !$y->cabeza && $y->series < $V['series_ejercicio'][$nv] && $sirve($this->porId[$y->id], 1)) { $e = $y; break; }
                if ($e) { $e->series++; if ($this->minutosDe($d->ejercicios) <= $p['minutos']) { $this->suma($hechas, $e, 1); $puesto = true; break; } $e->series--; }
                $n = min(3, $resta, $V['sesion_musculo'][$nv] - $enDia($d, $m), $V['sesion_series'][$nv] - $series($d));
                if ($n < 2 || count($d->ejercicios) >= $V['sesion_ejercicios'][$nv]) continue;
                $usados = array_map(fn($y) => $this->porId[$y->id]['patron'], $d->ejercicios); $x = null;
                foreach ($this->R['secuencias'][$m][0] as $k) { if (in_array($k, $usados, true)) continue; if ($x = $this->elegir($m, $k, $p, ['sesion' => $d->sesion, 'semana' => $semana, 'hechas' => $hechas, 'n' => $n, 'principal' => false])) break; }
                if (!$x || !$sirve($x, $n)) continue;
                $nuevo = self::fila($x, $m, $n, $this->pauta($x, $p, null, $suave));
                $d->ejercicios[] = $nuevo; if ($this->minutosDe($d->ejercicios) > $p['minutos']) { array_pop($d->ejercicios); continue; }
                $this->suma($hechas, $nuevo, $n); $d->sesion[] = $x['id']; $semana[] = $x['id']; $puesto = true; break;
            }
            if (!$puesto) $sinSitio[] = $m;
        }
    }

    private function balance(array $dias, array $p): array {
        $emp = $tir = 0;
        foreach ($dias as $d) foreach ($d as $e) { $pt = $this->porId[$e->id]['patron'] ?? ''; if (in_array($pt, self::EMPUJE, true)) $emp += $e->series; if (in_array($pt, self::TIRON, true)) $tir += $e->series; }
        $posible = false; foreach ($this->lista as $x) if (($x['g'][0] ?? '') === 'dorsal' && $this->apto($x, $p)) { $posible = true; break; }
        return ['emp' => $emp, 'tir' => $tir, 'mal' => $posible && $emp >= 8 && $tir * 100 < $emp * (array_intersect(['pecho', 'hombro'], $p['prioridades']) ? 40 : 60)];
    }
    private function equilibrar(array $dias, array $p, array &$hechas): bool {
        $hubo = false; $es = fn($e, array $l) => in_array($this->porId[$e->id]['patron'], $l, true);
        while ($this->balance(array_map(fn($d) => $d->ejercicios, $dias), $p)['mal']) {
            $hecho = false;
            foreach ($dias as $d) {
                $a = $b = null;
                foreach ($d->ejercicios as $e) {
                    if ($es($e, self::EMPUJE) && $e->series > 2 && !$e->tech) $a = $e;
                    if (!$b && $es($e, self::TIRON) && $e->series < 5) { $cabe = true; foreach ($this->porId[$e->id]['g'] as $g) if (($hechas[$g] ?? 0) >= $this->techo($p, $g)) $cabe = false; if ($cabe) $b = $e; }
                }
                if ($a && $b) { $a->series--; $this->suma($hechas, $a, -1); $b->series++; $this->suma($hechas, $b, 1); $hecho = true; break; }
            }
            if (!$hecho) foreach ($dias as $d) {
                $l = array_values(array_filter($d->ejercicios, fn($e) => $es($e, self::EMPUJE) && !$e->tech)); if (!$l) continue; $a = end($l);
                if ($a->series > 2) { $a->series--; $this->suma($hechas, $a, -1); $hecho = true; break; }
                $x = null; foreach (['traccion-horizontal', 'traccion-vertical', 'elevacion-posterior'] as $k) $x = $x ?? $this->elegir($k === 'elevacion-posterior' ? 'hombro' : 'dorsal', $k, $p, ['sesion' => $d->sesion, 'semana' => [], 'hechas' => $hechas, 'n' => $a->series, 'principal' => false]);
                if (!$x || (count($l) < 2 && !$p['prioridades'] && count($dias) > 2 && !in_array('dorsal', $d->ms, true))) continue;
                $i = array_search($a, $d->ejercicios, true); $this->suma($hechas, $a, -$a->series);
                $d->ejercicios[$i] = self::fila($x, $x['g'][0], $a->series, $this->pauta($x, $p, null, false)); $this->suma($hechas, $d->ejercicios[$i], $a->series); $d->sesion[] = $x['id']; $hecho = true; break;
            }
            if (!$hecho) return $hubo; $hubo = true;
        }
        return $hubo;
    }

    /** El femoral llega al menos al porcentaje de referencia del cuádriceps, salvo que el cuádriceps sea la prioridad. */
    private function pierna(array $dias, array $p, array &$hechas): bool {
        $E = $this->R['equilibrio']; $V = $this->R['volumen']; $nv = $p['nivel']; $hubo = false;
        if (in_array('cuadriceps', $p['prioridades'], true)) return false;
        while (($hechas['cuadriceps'] ?? 0) >= 6 && ($hechas['femoral'] ?? 0) * 100 < $hechas['cuadriceps'] * $E['femoral_cuadriceps']) {
            $hecho = false;
            foreach ([false, true] as $cambio) foreach ($dias as $d) {
                if ($hecho) break;
                $e = $a = null; $fem = 0;
                foreach ($d->ejercicios as $x) {
                    if ($x->m === 'femoral') $fem += $x->series;
                    if ($x->m === 'cuadriceps' && !$x->cabeza && $x->series > 2) $a = $x;
                    if (!$e && $x->m === 'femoral' && $x->series < $V['series_ejercicio'][$nv]) { $cabe = true; foreach ($this->porId[$x->id]['g'] as $g) if (($hechas[$g] ?? 0) >= $this->techo($p, $g)) $cabe = false; if ($cabe) $e = $x; }
                }
                if (!$e || $fem >= $V['sesion_musculo'][$nv] || ($cambio && !$a)) continue;
                if (!$cambio) $a = null;
                if ($a) { $a->series--; $this->suma($hechas, $a, -1); } $e->series++; $this->suma($hechas, $e, 1);
                if ($this->minutosDe($d->ejercicios) > $p['minutos'] || array_sum(array_map(fn($x) => $x->series, $d->ejercicios)) > $V['sesion_series'][$nv]) { $e->series--; $this->suma($hechas, $e, -1); if ($a) { $a->series++; $this->suma($hechas, $a, 1); } continue; }
                $hecho = true;
            }
            if (!$hecho) return $hubo; $hubo = true;
        }
        return $hubo;
    }
    /** Pasa trabajo de la sesión más larga a las cortas sin cambiar el total semanal ni la frecuencia de cada músculo. */
    private function nivelar(array $dias, array $p, string $clave): array {
        $E = $this->R['equilibrio']; $V = $this->R['volumen']; $nv = $p['nivel']; $movidos = [];
        $min = fn($d) => $this->minutosDe($d->ejercicios); $sum = fn($d, $m = null) => array_sum(array_map(fn($e) => $m === null || $e->m === $m ? $e->series : 0, $d->ejercicios));
        $frecuencia = fn($m) => count(array_filter($dias, fn($d) => $sum($d, $m) > 0)); $grupos = fn($e) => implode(',', $this->porId[$e->id]['g']);
        $cabe = fn($d) => count($d->ejercicios) <= $V['sesion_ejercicios'][$nv] && $sum($d) <= $V['sesion_series'][$nv] && $min($d) <= $p['minutos'];
        for ($vuelta = 0; $vuelta < 40; $vuelta++) {
            $orden = array_values(array_filter($dias, fn($d) => (bool)$d->ejercicios)); usort($orden, fn($a, $b) => $min($a) <=> $min($b)); $hecho = false;
            if (count($orden) < 2) return [];
            $L = array_pop($orden);
            foreach ($orden as $S) {
                $l0 = $min($L); $dif = $l0 - $min($S); if ($dif <= $E['minutos']) break;
                $mejora = fn() => abs($min($L) - $min($S)) < $dif && $min($S) < $l0;
                for ($i = count($L->ejercicios) - 1; $i > 0 && !$hecho; $i--) {
                    $e = $L->ejercicios[$i]; $x = $this->porId[$e->id]; $propio = in_array($e->m, $S->ms, true); $suelto = $clave !== 'custom' && $dif > $E['minutos_ajeno'] && in_array($e->m, $E['moviles'], true);
                    if ($e->cabeza || count($L->ejercicios) <= 3 || !($propio || $suelto) || array_filter($S->ejercicios, fn($y) => $y->id === $e->id) || count(array_filter($S->ejercicios, fn($y) => $this->porId[$y->id]['patron'] === $x['patron'])) > 1 || $sum($S, $e->m) + $e->series > $V['sesion_musculo'][$nv]) continue;
                    $antes = $frecuencia($e->m); array_splice($L->ejercicios, $i, 1); $S->ejercicios[] = $e;
                    if ($cabe($S) && $mejora() && $frecuencia($e->m) >= min(2, $antes)) { $hecho = true; if (!$propio) { $S->ms[] = $e->m; $movidos[] = [$e->m, $S->nombre]; } }
                    else { array_pop($S->ejercicios); array_splice($L->ejercicios, $i, 0, [$e]); }
                }
                // Si no se puede mover un ejercicio entero, se pasa una serie a otro del mismo músculo y los mismos grupos
                for ($i = count($L->ejercicios) - 1; $i >= 0 && !$hecho; $i--) {
                    $e = $L->ejercicios[$i]; if ($e->cabeza || $e->series < 3) continue;
                    $y = null; foreach ($S->ejercicios as $z) if ($z->m === $e->m && !$z->cabeza && $z->series < $V['series_ejercicio'][$nv] && $grupos($z) === $grupos($e)) { $y = $z; break; }
                    if (!$y || $sum($S, $e->m) >= $V['sesion_musculo'][$nv]) continue;
                    $e->series--; $y->series++; if ($cabe($S) && $mejora()) $hecho = true; else { $e->series++; $y->series--; }
                }
                if ($hecho) break;
            }
            if (!$hecho) break;
        }
        return array_map(fn($x) => 'Para que las sesiones duren parecido, parte del trabajo de ' . $this->musculo($x[0]) . ' va en «' . $x[1] . '».', $movidos);
    }

    private function tecnicas(array &$ej, array $p, array &$hechas, array &$avisos, object $fst): void {
        $R = $this->R; $V = $R['volumen']; $tope = $R['tecnicas_por_sesion'][$p['nivel']]; $nv = array_search($p['nivel'], $this->niveles, true);
        if (!$p['tecnicas']) return;
        if (!$tope) { $t = 'Las técnicas avanzadas quedan fuera en nivel principiante: primero conviene progresar con series normales.'; if (!in_array($t, $avisos, true)) $avisos[] = $t; return; }
        if ($p['les'] !== 'ninguna') return;
        $claves = array_keys($R['tecnicas']); $orden = $p['tecnicas'];
        usort($orden, fn($a, $b) => $R['tecnicas'][$b]['fatiga'] <=> $R['tecnicas'][$a]['fatiga'] ?: array_search($a, $claves, true) <=> array_search($b, $claves, true));
        foreach ($orden as $t) {
            if ($t === 'fst7' && $fst->puesto) continue;
            $q = $R['tecnicas'][$t]; if (array_search($q['min'], $this->niveles, true) > $nv || ($q['fatiga'] > 1 && $tope < 1)) continue;
            $libres = array_values(array_filter($ej, fn($e) => !$e->tech && in_array($e->tipo, $q['tipos'], true)));
            if ($t === 'top') {
                $e = null; foreach ($ej as $x) if ($x->cabeza && !$x->tech) { $e = $x; break; }
                if (!$e && $ej && $ej[0]->tipo === 'c' && !$ej[0]->tech) $e = $ej[0];
                if ($e && $e->series >= 3) $e->tech = 'top';
                continue;
            }
            if ($t === 'ss') {
                $a = $b = null; foreach ($libres as $e) { if (!$a && $e->m === 'biceps') $a = $e; if (!$b && $e->m === 'triceps') $b = $e; }
                if ($a && $b && $a->series === $b->series) { $a->tech = $b->tech = 'ss'; array_splice($ej, array_search($b, $ej, true), 1); array_splice($ej, array_search($a, $ej, true) + 1, 0, [$b]); }
                continue;
            }
            $c = array_values(array_filter($libres, fn($e) => empty($this->porId[$e->id]['riesgo']) && !in_array($this->porId[$e->id]['equipo'], ['corporal', 'banda'], true) && $e->m !== 'abs'));
            $pr = array_values(array_filter($c, fn($x) => in_array($x->m, $p['prioridades'], true)));
            $e = $pr ? end($pr) : ($t === 'fst7' || !$c ? null : end($c));
            if (!$e) continue;
            $cabe = function (int $n) use ($e, &$hechas, $p): bool { foreach ($this->porId[$e->id]['g'] as $g) if (($hechas[$g] ?? 0) + $n > $this->techo($p, $g)) return false; return true; };
            if ($t === 'fst7') {
                $mas = 7 - $e->series; $enSesion = 0; foreach ($ej as $x) if ($x->m === $e->m) $enSesion += $x->series + $x->extra;
                if (!$cabe($mas) || $enSesion + $mas > $V['sesion_musculo'][$p['nivel']] + 2) { $fst->m = $e->m; continue; }
                $this->suma($hechas, $e, $mas); $e->series = 7; $e->tech = 'fst7'; $e->reps = '10–15'; $e->rir = '1–2'; $e->seg = 40; $tope = 0; $fst->puesto = true; continue;
            }
            if ($e->series >= 3) { $e->series--; $e->extra = 1; } elseif ($cabe(1)) { $e->extra = 1; $this->suma($hechas, $e, 1); } else continue;
            $e->tech = $t; $tope--;
        }
    }

    private function ajustarTope(array &$ej, array $p, array &$hechas, array &$recortes): void {
        $V = $this->R['volumen']; $nv = $p['nivel'];
        $quita = function (object $e, int $n) use (&$hechas, &$recortes): void { $this->suma($hechas, $e, -$n); $recortes[$e->m] = 1; };
        $sinSs = function () use (&$ej): void { foreach ($ej as $x) if ($x->tech === 'ss') $x->tech = ''; };
        $pasa = function () use (&$ej, $V, $nv, $p): string { return count($ej) > $V['sesion_ejercicios'][$nv] || array_sum(array_map(fn($e) => $e->series + $e->extra, $ej)) > $V['sesion_series'][$nv] ? 'tope' : ($this->minutosDe($ej) > $p['minutos'] ? 'tiempo' : ''); };
        $prio = fn($e) => in_array($e->m, $p['prioridades'], true) || $e->cabeza;
        $busca = function (callable $f) use (&$ej): int { for ($i = count($ej) - 1; $i >= 0; $i--) if ($f($ej[$i])) return $i; return -1; };
        $repetido = function ($e) use (&$ej): bool { foreach ($ej as $x) if ($x !== $e && $x->m === $e->m) return true; return false; };
        $saca = function (int $k) use (&$ej, $quita, $sinSs): void { $quita($ej[$k], $ej[$k]->series + $ej[$k]->extra); if ($ej[$k]->tech === 'ss') $sinSs(); array_splice($ej, $k, 1); };
        for ($por = $pasa(); $por; $por = $pasa()) {
            $k = -1;
            if ($por === 'tope' && count($ej) > $V['sesion_ejercicios'][$nv]) { $k = $busca(fn($e) => !$prio($e) && $repetido($e)); if ($k < 0) $k = $busca(fn($e) => !$prio($e)); }
            if ($k >= 0) { $saca($k); continue; }
            $k = $busca(fn($e) => !$prio($e) && $e->tipo === 'i' && $e->series > 2 && $e->tech !== 'ss');
            if ($k < 0) $k = $busca(fn($e) => !$prio($e) && $e->series > 2);
            if ($k >= 0) { $ej[$k]->series--; $quita($ej[$k], 1); if ($ej[$k]->tech === 'ss') $sinSs(); continue; }
            if (count($ej) > 3) { $k = $busca(fn($e) => !$prio($e) && $repetido($e)); if ($k < 0) $k = $busca(fn($e) => !$prio($e) && $e->tipo === 'i'); if ($k < 0) $k = $busca(fn($e) => !$prio($e)); }
            if ($k >= 0) { $saca($k); continue; }
            $k = $busca(fn($e) => $e->series > ($e->cabeza ? 3 : 2) && $e->tech !== 'fst7');
            if ($k >= 0) { $ej[$k]->series--; $quita($ej[$k], 1); continue; }
            if (count($ej) > 3) { $saca(count($ej) - 1); continue; }
            break;
        }
    }

    /** Problemas de una rutina, venga de donde venga. Lista vacía = correcta. */
    public function validar(array $r, array $o): array {
        $p = $this->perfil($o); $R = $this->R; $out = []; $nv = array_search($p['nivel'], $this->niveles, true); $listas = [];
        $mal = function (string $tipo, string $texto) use (&$out): void { $out[] = ['tipo' => $tipo, 'texto' => $texto]; };
        $dias = is_array($r['dias'] ?? null) ? $r['dias'] : [];
        if (!$dias) $mal('forma', 'La rutina no tiene días.');
        if (count($dias) > $p['dias']) $mal('dias', 'Tiene ' . count($dias) . ' días y puedes entrenar ' . $p['dias'] . '.');
        foreach ($dias as $d) {
            $vistos = []; $pats = []; $fuertes = 0; $l = [];
            foreach ($d['ejercicios'] ?? [] as $e) {
                $x = $this->porId[$e['id'] ?? ''] ?? null;
                if (!$x) { $mal('id', 'Ejercicio fuera del catálogo: ' . ($e['nombre'] ?? $e['id'] ?? '?') . '.'); continue; }
                if (in_array($x['id'], $vistos, true)) $mal('repetido', '«' . $x['nombre'] . '» aparece dos veces en ' . $d['nombre'] . '.');
                $vistos[] = $x['id']; $pats[$x['patron']] = ($pats[$x['patron']] ?? 0) + 1;
                if (!$this->disponible($x, $p['equipo'])) $mal('equipo', '«' . $x['nombre'] . '» no se puede hacer con tu equipo.');
                if (in_array($x['id'], $p['excluidos'], true)) $mal('excluido', 'Pediste no incluir «' . $x['nombre'] . '».');
                if ($x['dificultad'] > self::DIF[$p['nivel']]) $mal('dificultad', '«' . $x['nombre'] . '» es demasiado exigente para tu nivel.');
                if ($p['les'] !== 'ninguna' && in_array($p['les'], $x['exige'] ?? [], true)) $mal('molestia', '«' . $x['nombre'] . '» suele exigir la zona que te molesta.');
                if (!($e['series'] >= 1 && $e['series'] <= 7)) $mal('series', '«' . $x['nombre'] . '» tiene ' . $e['series'] . ' series.');
                if (!empty($x['riesgo']) && !(preg_match('/^\s*(\d+)/', (string)$e['rir'], $c) && (int)$c[1] >= 2)) $mal('fallo', '«' . $x['nombre'] . '» no debe acercarse al fallo.');
                $tc = $e['tech'] ?? ''; $t = $R['tecnicas'][$tc] ?? null;
                if ($tc && (!$t || array_search($t['min'], $this->niveles, true) > $nv || !in_array($tc, $p['tecnicas'], true))) $mal('tecnica', 'Técnica no pedida o no indicada para tu nivel en «' . $x['nombre'] . '».');
                if ($t && $t['fatiga'] > 1) $fuertes++;
                $l[] = (object)['id' => $x['id'], 'series' => (int)$e['series'], 'extra' => (int)($e['extra'] ?? 0)];
            }
            foreach ($pats as $k => $n) if ($n > 2) $mal('redundante', $d['nombre'] . ' repite ' . $n . ' veces el mismo movimiento (' . mb_strtolower($R['patrones'][$k]) . ').');
            if ($fuertes > $R['tecnicas_por_sesion'][$p['nivel']]) $mal('tecnica', $d['nombre'] . ' tiene demasiadas técnicas avanzadas.');
            $listas[] = $l;
        }
        foreach ($this->contar($listas)[0] as $m => $n) if ($n > $this->techo($p, $m)) $mal('volumen', $R['musculos'][$m] . ' suma ' . $n . ' series directas y el límite para tu nivel es ' . $this->techo($p, $m) . '.');
        $b = $this->balance($listas, $p); if ($b['mal']) $mal('equilibrio', 'Hay ' . $b['emp'] . ' series de empuje y solo ' . $b['tir'] . ' de tracción.');
        return $out;
    }

    /** Las reglas que se envían al coach IA: los mismos números que usa este generador. */
    public function reglasTexto(array $o): string {
        $p = $this->perfil($o); $R = $this->R; $V = $R['volumen']; $n = $p['nivel']; $b = [];
        foreach ($R['musculos'] as $m => $l) if ($V['base'][$n][$m]) $b[] = $l . ' ' . $V['base'][$n][$m] . ' (máx. ' . $V['techo'][$n][$m] . ')';
        $rn = fn($k) => $R['carga'][$k]['reps'][$n === 'principiante' ? 1 : 0] . ' reps, RIR ' . $R['carga'][$k]['rir'][$n];
        return implode("\n", ['Series directas por músculo y semana (objetivo orientativo y máximo): ' . implode(', ', $b) . '.',
            'Compuestos ' . $rn('c') . '; accesorios ' . $rn('a') . '; aislamientos ' . $rn('i') . '. Ejercicios con barra pesada: RIR 2 o más, nunca al fallo.',
            'Máximo ' . $V['sesion_ejercicios'][$n] . ' ejercicios y ' . $V['sesion_series'][$n] . ' series por sesión, y ' . $V['sesion_musculo'][$n] . ' series por músculo y sesión. Cada sesión cabe en ' . $p['minutos'] . ' minutos.',
            $p['tecnicas'] && $R['tecnicas_por_sesion'][$n] ? 'Técnicas permitidas porque las pidió: ' . implode(', ', array_map(fn($x) => $R['tecnicas'][$x]['l'], $p['tecnicas'])) . '; máximo ' . $R['tecnicas_por_sesion'][$n] . ' por sesión y sus series cuentan en el total.' : 'Sin técnicas avanzadas (drop set, rest-pause, myo-reps, FST-7): no las pidió o no corresponden a su nivel. "finisher" siempre vacío.',
            'Usa solo ejercicios del catálogo y del equipo disponible. Ninguna serie fuera de esos máximos.']);
    }
}
