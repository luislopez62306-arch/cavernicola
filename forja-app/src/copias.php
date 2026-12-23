<?php
declare(strict_types=1);
// Formato y cifrado de las copias de seguridad, compartido por bin/backup.php, bin/restore.php y bin/clave.php.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/fotos.php';

// Orden de restauración: primero usuarios (las demás dependen). No se copian enlaces temporales, contadores ni alertas.
const COPIA_TABLAS = ['usuarios', 'progreso', 'progreso_historial', 'rutinas', 'stripe_eventos', 'consentimientos', 'stripe_disputas', 'stripe_duplicadas', 'entrenos', 'ia_consumo', 'coach_mensajes', 'coach_memoria', 'coach_propuestas', 'coach_perfil', 'mediciones',
    'admins', 'admin_auditoria', 'actividad', 'pagos', 'cuotas', 'incidencias', 'registros', 'fotos'];
const COPIA_MAGIA = "RIRBK2\n";   // cabecera de una copia cifrada: magia + id de clave (8) + nonce (24) + texto cifrado

function copia_conexion(): PDO {
    $c = require __DIR__ . '/../config.php';
    return new PDO($c['db_dsn'], $c['db_user'] ?? null, $c['db_pass'] ?? null,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
}

function copia_huella(array $tablas): string { return hash('sha256', (string)json_encode($tablas, JSON_UNESCAPED_UNICODE)); }

// ---------- claves ----------
/** Claves del archivo: [id => 32 bytes]. La primera línea es la activa; las demás sirven para copias antiguas. */
function copia_claves(string $archivo): array {
    $out = [];
    foreach (is_file($archivo) ? file($archivo, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : [] as $l) {
        if (preg_match('/^([0-9a-f]{8}):([A-Za-z0-9+\/]{43}=)$/', trim($l), $m)) $out[$m[1]] = base64_decode($m[2]);
    }
    return $out;
}

function copia_archivo_claves(): string { return (string)(cfg('backup_key_file', '') ?: copia_fuera_de_la_web('claves-rir') . '/backup.key'); }
function copia_carpeta_defecto(): string { return copia_fuera_de_la_web('backups-rir'); }

/** Añade una clave nueva como activa (las anteriores se conservan). Devuelve su id. */
function copia_clave_nueva(string $archivo): string {
    $dir = dirname($archivo);
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) throw new RuntimeException("No se pudo crear la carpeta de claves $dir");
    if (copia_es_publica($dir)) throw new RuntimeException("La carpeta de claves $dir es accesible desde la web. Define backup_key_file fuera de public_html.");
    @file_put_contents("$dir/.htaccess", "Require all denied\n");
    do { $id = bin2hex(random_bytes(4)); } while (isset(copia_claves($archivo)[$id]));
    $antes = is_file($archivo) ? file_get_contents($archivo) : '';
    $tmp = $archivo . '.tmp';
    $previo = umask(0077);
    $ok = file_put_contents($tmp, $id . ':' . base64_encode(random_bytes(32)) . "\n" . $antes) !== false && rename($tmp, $archivo);
    umask($previo);
    if (!$ok) throw new RuntimeException("No se pudo escribir la clave en $archivo");
    chmod($archivo, 0600);
    return $id;
}

/** Clave con la que se cifran las copias nuevas: [id, clave]. La crea solo si nunca hubo una. */
function copia_clave_activa(): array {
    $archivo = copia_archivo_claves();
    $claves = copia_claves($archivo);
    if (!$claves) {
        if (is_file($archivo)) throw new RuntimeException("El archivo de clave $archivo no tiene una clave válida.");
        if ($previa = sistema_leer('clave_copias')) throw new RuntimeException("Falta la clave de las copias (id {$previa['valor']}) en $archivo. "
            . "Recupérala de tu copia externa. No se crea otra: las copias anteriores quedarían ilegibles. (Si la diste por perdida: php bin/clave.php rotar)");
        copia_clave_nueva($archivo);
        $claves = copia_claves($archivo);
        echo "Se creó la clave de cifrado en $archivo. Guarda una copia FUERA de este servidor y ejecuta: php bin/clave.php confirmar\n";
    }
    $id = (string)array_key_first($claves);
    return [$id, $claves[$id]];
}

// ---------- formato ----------
function copia_cifrar(string $datos, string $id, string $clave): string {
    $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
    return COPIA_MAGIA . $id . $nonce . sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($datos, COPIA_MAGIA . $id, $nonce, $clave);
}
function copia_descifrar(string $bruto, array $claves): string {
    $n = strlen(COPIA_MAGIA); $id = substr($bruto, $n, 8);
    $nonce = substr($bruto, $n + 8, SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
    $cifrado = substr($bruto, $n + 8 + strlen($nonce));
    if (!isset($claves[$id])) throw new RuntimeException('Copia cifrada con una clave que no está en el archivo de claves (id ' . preg_replace('/[^0-9a-f]/', '?', $id) . '). Usa --clave con el archivo correcto.');
    $claro = strlen($cifrado) >= 16 ? sodium_crypto_aead_xchacha20poly1305_ietf_decrypt($cifrado, COPIA_MAGIA . $id, $nonce, $claves[$id]) : false;
    if ($claro === false) throw new RuntimeException('Copia no válida: la clave no coincide o el archivo fue modificado o está corrupto.');
    return $claro;
}

/** Lee y comprueba una copia (cifrada o de versiones anteriores). Devuelve las tablas o lanza una excepción. */
function copia_leer(string $file, ?array $claves = null): array {
    $bruto = is_file($file) ? file_get_contents($file) : false;
    if (is_string($bruto) && str_starts_with($bruto, COPIA_MAGIA)) $bruto = copia_descifrar($bruto, $claves ?? copia_claves(copia_archivo_claves()));
    $json = $bruto !== false ? @gzdecode($bruto) : false;
    $d = $json !== false ? json_decode($json, true) : null;
    if (!is_array($d) || !isset($d['usuarios']) || !is_array($d['usuarios'])) throw new RuntimeException('Copia no válida: no es un archivo de copia de RIR o está corrupto.');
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
        $hay[$f['id']] = 1; $to = "$dir/{$f['id']}.foto"; $de = foto_ruta((int)$f['usuario_id'], $f['id']);
        if (is_file("$to.baja")) rename("$to.baja", $to);
        if (is_file($to) && ($clave === '' || str_starts_with((string)file_get_contents($to, false, null, 0, 7), COPIA_MAGIA))) continue;
        $b = is_file($de) ? file_get_contents($de) : false;
        if ($b === false) { $faltan++; continue; }
        if (file_put_contents("$to.tmp", $clave === '' ? $f['id'] . $b : copia_cifrar($f['id'] . $b, $idClave, $clave)) === false) throw new RuntimeException("No se pudo escribir $to");
        chmod("$to.tmp", 0600);
        if (copia_foto_leer("$to.tmp", $f['id'], [$idClave => $clave]) !== $b || !rename("$to.tmp", $to)) throw new RuntimeException("No se pudo guardar $to");
        $nuevas++;
    }
    foreach (glob("$dir/*.foto") ?: [] as $x) if (!isset($hay[basename($x, '.foto')])) { rename($x, "$x.baja"); touch("$x.baja"); }
    foreach (glob("$dir/*.baja") ?: [] as $x) if (filemtime($x) < time() - 14 * 86400) unlink($x);
    return [$nuevas, $faltan];
}
/** Devuelve a su sitio las fotos de una copia. No pisa las que ya están. Devuelve [repuestas, que faltan]. */
function copia_fotos_reponer(array $filas, string $dir, array $claves): array {
    $si = 0; $no = 0;
    foreach ($filas as $f) {
        $to = foto_ruta((int)$f['usuario_id'], (string)$f['id']); if (is_file($to) && hash_equals((string)$f['huella'], hash_file('sha256', $to))) continue;
        $de = "$dir/{$f['id']}.foto"; if (!is_file($de)) $de .= '.baja';
        try { $b = is_file($de) ? copia_foto_leer($de, $f['id'], $claves) : null; } catch (RuntimeException $e) { $b = null; }
        if ($b === null || !hash_equals((string)$f['huella'], hash('sha256', $b))) { $no++; continue; }
        if (!is_dir(dirname($to))) mkdir(dirname($to), 0700, true);
        file_put_contents($to, $b); chmod($to, 0600); $si++;
    }
    return [$si, $no];
}
