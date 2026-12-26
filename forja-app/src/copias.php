<?php
declare(strict_types=1);
// Formato y cifrado de las copias de seguridad, compartido por bin/backup.php, bin/restore.php y bin/clave.php.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/fotos.php';
require_once __DIR__ . '/version.php';

// Orden de restauración: primero usuarios (las demás dependen). No se copian enlaces temporales, contadores ni alertas.
const COPIA_TABLAS = ['usuarios', 'progreso', 'progreso_historial', 'rutinas', 'stripe_eventos', 'consentimientos', 'stripe_disputas', 'stripe_duplicadas', 'entrenos', 'ia_consumo', 'coach_mensajes', 'coach_memoria', 'coach_propuestas', 'coach_perfil', 'mediciones',
    'admins', 'admin_auditoria', 'actividad', 'pagos', 'cuotas', 'incidencias', 'registros', 'fotos'];
// Tablas que una versión anterior no conoce (bin/convertir-copia.php)
const COPIA_ANTERIORES = ['6b' => ['registros', 'fotos'], '4-5' => ['registros', 'fotos']];
const COPIA_MAGIA = "RIRBK2\n";   // cabecera de una copia cifrada: magia + id de clave (8) + nonce (24) + texto cifrado

function copia_conexion(): PDO {
    $c = require __DIR__ . '/../config.php';
    return new PDO($c['db_dsn'], $c['db_user'] ?? null, $c['db_pass'] ?? null,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
}

function copia_huella(array $tablas): string { return hash('sha256', (string)json_encode($tablas, JSON_UNESCAPED_UNICODE)); }

// ---------- claves ----------
function copia_claves(string $archivo): array { return claves_leer($archivo); }
function copia_archivo_claves(): string { return (string)(cfg('backup_key_file', '') ?: copia_fuera_de_la_web('claves-rir') . '/backup.key'); }
function copia_carpeta_defecto(): string { return copia_fuera_de_la_web('backups-rir'); }

function copia_clave_nueva(string $archivo): string { return clave_nueva($archivo, 'backup_key_file'); }

/** Clave con la que se cifran las copias nuevas: [id, clave]. La crea solo si nunca hubo una. */
function copia_clave_activa(): array {
    $archivo = copia_archivo_claves();
    $claves = copia_claves($archivo);
    if (!$claves) {
        [$claves, $hay, $previa] = claves_releer($archivo, 'clave_copias');
        if (!$claves && $hay) throw new RuntimeException("El archivo de clave $archivo no tiene una clave válida.");
        if (!$claves && $previa) throw new RuntimeException("Falta la clave de las copias (id {$previa['valor']}) en $archivo. "
            . "Recupérala de tu copia externa. No se crea otra: las copias anteriores quedarían ilegibles. (Si la diste por perdida: php bin/clave.php rotar)");
    }
    if (!$claves) {
        clave_nueva($archivo, 'backup_key_file', true);
        $claves = copia_claves($archivo);
        echo "Se creó la clave de cifrado en $archivo. Guarda una copia FUERA de este servidor y ejecuta: php bin/clave.php confirmar\n";
    }
    $id = (string)array_key_first($claves);
    return [$id, $claves[$id]];
}

// ---------- formato ----------
function copia_cifrar(string $datos, string $id, string $clave): string { return sellar(COPIA_MAGIA, $datos, $id, $clave); }
function copia_descifrar(string $bruto, array $claves): string {
    try { $claro = abrir_sello(COPIA_MAGIA, $bruto, $claves); }
    catch (ClaveFalta $e) { throw new RuntimeException('Copia cifrada con una clave que no está en el archivo de claves (id ' . substr($e->getMessage(), 6) . '). Usa --clave con el archivo correcto.'); }
    if ($claro === null) throw new RuntimeException('Copia no válida: la clave no coincide o el archivo fue modificado o está corrupto.');
    return $claro;
}

/** Lee y comprueba una copia (cifrada o de versiones anteriores). Devuelve las tablas o lanza una excepción. */
function copia_leer(string $file, ?array $claves = null): array {
    $bruto = is_file($file) ? file_get_contents($file) : false;
    if (is_string($bruto) && str_starts_with($bruto, COPIA_MAGIA)) $bruto = copia_descifrar($bruto, $claves ?? copia_claves(copia_archivo_claves()));
    $json = $bruto !== false ? @gzdecode($bruto) : false;
    $d = $json !== false ? json_decode($json, true) : null;
    if (!is_array($d) || !isset($d['usuarios']) || !is_array($d['usuarios'])) throw new RuntimeException('Copia no válida: no es un archivo de copia de RIR o está corrupto.');
    // Una copia de una versión posterior puede traer tablas que esta no conoce: se dice cuáles y no se restaura a medias
    $ajenas = array_diff(array_keys(array_filter($d, 'is_array')), COPIA_TABLAS, ['reset_tokens']);
    if ($ajenas || (int)($d['esquema'] ?? 0) > ESQUEMA_VERSION) throw new RuntimeException('Copia de una versión posterior de la app (' . preg_replace('/[^\w.\-]/', '', (string)($d['version'] ?? 'desconocida')) . ')' . ($ajenas ? ': tiene datos que esta no conoce (' . preg_replace('/[^a-z_, ]/', '', implode(', ', $ajenas)) . ')' : '') . '. No se restaura a medias: usa esa versión, o conviértela allí con bin/convertir-copia.php.');
    $tablas = array_intersect_key($d, array_flip(array_merge(COPIA_TABLAS, ['reset_tokens'])));
    if (isset($d['huella'])) {   // las copias anteriores a la fase 1 no traen huella
        if (!hash_equals((string)$d['huella'], copia_huella($tablas))) throw new RuntimeException('Copia no válida: el contenido no coincide con su huella (corrupta o modificada).');
    }
    unset($tablas['reset_tokens']);
    return $tablas;
}

// ---------- fotografías ----------
// Cada foto se copia una vez, cifrada, en <copias>/fotos. Las que ya no existen en la app se conservan 14 días más, como el resto de copias.
function copia_foto_leer(string $file, string $id, array $claves): string {
    $b = (string)file_get_contents($file);
    if (str_starts_with($b, COPIA_MAGIA)) $b = copia_descifrar($b, $claves);
    if (!str_starts_with($b, $id)) throw new RuntimeException("La copia de la foto $id no es válida.");
    return substr($b, strlen($id));
}
/** Copia las que falten y retira las antiguas. Devuelve [nuevas, sin archivo]. */
function copia_fotos(array $filas, string $dir, string $idClave, string $clave): array {
    $dir .= '/fotos'; $nuevas = 0; $faltan = 0; $hay = [];
    if ($filas && !is_dir($dir) && !mkdir($dir, 0700, true)) throw new RuntimeException("No se pudo crear $dir");
    foreach ($filas as $f) {
        $hay[$f['id']] = 1; $to = "$dir/{$f['id']}.foto"; $uid = (int)$f['usuario_id'];
        if (is_file("$to.baja")) rename("$to.baja", $to);
        if (is_file($to) && ($clave === '' || str_starts_with((string)file_get_contents($to, false, null, 0, 7), COPIA_MAGIA))) continue;
        $b = foto_leer($uid, $f['id']);   // en claro solo en memoria: la copia lleva su propio cifrado y no depende de fotos.key
        if ($b === null || !hash_equals((string)$f['huella'], hash('sha256', $b))) { $faltan++; continue; }
        if (file_put_contents("$to.tmp", $clave === '' ? $f['id'] . $b : copia_cifrar($f['id'] . $b, $idClave, $clave)) === false) throw new RuntimeException("No se pudo escribir $to");
        chmod("$to.tmp", 0600);
        if (copia_foto_leer("$to.tmp", $f['id'], [$idClave => $clave]) !== $b || !rename("$to.tmp", $to)) throw new RuntimeException("No se pudo guardar $to");
        $nuevas++;
    }
    foreach (glob("$dir/*.foto") ?: [] as $x) if (!isset($hay[basename($x, '.foto')])) { rename($x, "$x.baja"); touch("$x.baja"); }
    foreach (glob("$dir/*.baja") ?: [] as $x) if (filemtime($x) < time() - 14 * 86400) unlink($x);
    return [$nuevas, $faltan];
}
/** Devuelve a su sitio las fotos de una copia, cifradas con la clave activa. No pisa las que ya están y se pueden abrir. Devuelve [repuestas, que faltan]. */
function copia_fotos_reponer(array $filas, string $dir, array $claves): array {
    $si = 0; $no = 0;
    foreach ($filas as $f) {
        $uid = (int)$f['usuario_id']; $id = (string)$f['id']; $to = foto_ruta($uid, $id);
        try { $ya = is_file($to) ? foto_abrir($uid, $id, (string)file_get_contents($to)) : null; } catch (ClaveFalta $e) { $ya = null; }
        if ($ya !== null && hash_equals((string)$f['huella'], hash('sha256', $ya))) continue;
        $de = "$dir/{$f['id']}.foto"; if (!is_file($de)) $de .= '.baja';
        try { $b = is_file($de) ? copia_foto_leer($de, $f['id'], $claves) : null; } catch (RuntimeException $e) { $b = null; }
        if ($b === null || !hash_equals((string)$f['huella'], hash('sha256', $b))) { $no++; continue; }
        if (!is_dir(dirname($to))) @mkdir(dirname($to), 0700, true);
        try { if (foto_escribir($to, foto_sellar($uid, $id, $b))) $si++; else $no++; } catch (ClaveFalta $e) { $no++; }
    }
    return [$si, $no];
}
