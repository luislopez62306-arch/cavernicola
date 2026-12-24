<?php
declare(strict_types=1);
// Fotografías privadas de progreso. El archivo vive fuera de la web y solo sale por api/fotos.php, a su dueño y con su autorización.
// En el disco va cifrada (src/claves.php): quien lea la carpeta sin la clave no ve nada, y un archivo cambiado de cuenta no se abre.
// Cada imagen se vuelve a crear con GD: así no conserva ubicación, modelo de teléfono ni ningún otro metadato. Nadie las analiza.
require_once __DIR__ . '/consentimiento.php';
require_once __DIR__ . '/claves.php';

const FOTO_VISTAS = ['frente', 'perfil', 'espalda', 'otra'];
const FOTO_LADO = 1600;            // lado mayor de lo que se guarda
const FOTO_PIXELES = 40000000;     // lo más grande que se acepta abrir
const FOTO_TIPOS = [IMAGETYPE_JPEG => 'imagecreatefromjpeg', IMAGETYPE_PNG => 'imagecreatefrompng', IMAGETYPE_WEBP => 'imagecreatefromwebp'];

function fotos_permitido(int $uid): bool { return consentimiento($uid, 'fotos', CONSENTIMIENTOS['fotos'][0]); }
function fotos_max(): int { return max(1, (int)cfg('fotos_max', 120)); }
function fotos_bytes_max(): int { return max(1, (int)cfg('fotos_mb', 60)) * 1048576; }
/** «12M» → bytes (ini_parse_quantity es de PHP 8.2 y la app admite 8.1). */
function ini_bytes(string $v): int { return (int)$v * (['k' => 1024, 'm' => 1048576, 'g' => 1073741824][strtolower(substr(trim($v), -1))] ?? 1); }
/** Lo que de verdad se puede subir: el ajuste de config.php o el límite de PHP del servidor, el menor. */
function foto_subida_max(): int {
    $l = [max(1, (int)cfg('foto_mb', 12)) * 1048576];
    foreach (['upload_max_filesize', 'post_max_size'] as $k) if (($n = ini_bytes((string)ini_get($k))) > 0) $l[] = $n;
    return min($l);
}
function foto_pesa_texto(): string { return 'La foto no llegó o pesa más de ' . str_replace('.', ',', (string)round(foto_subida_max() / 1048576, 1)) . ' MB, el máximo de este servidor. Prueba con una más pequeña.'; }
function fotos_dir(): string { return rtrim((string)(cfg('fotos_dir', '') ?: copia_fuera_de_la_web('fotos-rir')), '/'); }
/** Motivo por el que no se pueden guardar fotografías en este servidor, o ''. */
function fotos_problema(): string {
    if (!function_exists('imagecreatefromjpeg') || !function_exists('imagejpeg')) return 'falta la extensión GD de PHP';
    if (!function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt')) return 'falta la extensión sodium de PHP';
    $d = fotos_dir();
    if (!is_dir($d) && !@mkdir($d, 0700, true) && !is_dir($d)) return 'no se pudo crear la carpeta de fotografías';
    if (copia_es_publica($d)) return 'la carpeta de fotografías es accesible desde la web';
    if (!is_file("$d/.htaccess")) @file_put_contents("$d/.htaccess", "Require all denied\n");
    if (!is_writable($d)) return 'la carpeta de fotografías no permite escribir';
    try { foto_clave_activa(); } catch (Throwable $e) { return $e instanceof ClaveFalta ? $e->getMessage() : 'no se pudo preparar la clave de las fotos'; }
    return '';
}
function foto_id_valido($id): bool { return is_string($id) && preg_match('/^[0-9a-f]{32}\z/', $id) === 1; }
function foto_ruta(int $uid, string $id): string {
    if (!foto_id_valido($id) || $uid < 1) throw new InvalidArgumentException('foto no válida');
    return fotos_dir() . "/$uid/$id.jpg";
}
function fotos_lista(int $uid): array {
    $s = db()->prepare('SELECT id, fecha, vista, ancho, alto, bytes FROM fotos WHERE usuario_id = ? ORDER BY fecha DESC, creado DESC, id'); $s->execute([$uid]);
    return array_map(fn($f) => ['id' => $f['id'], 'fecha' => $f['fecha'], 'vista' => $f['vista'], 'ancho' => (int)$f['ancho'], 'alto' => (int)$f['alto'], 'bytes' => (int)$f['bytes']], $s->fetchAll());
}
/** Bytes que PHP deja usar, o 0 si no hay límite. */
function memoria_limite(): int {
    $v = trim((string)ini_get('memory_limit')); $n = (int)$v;
    return $n <= 0 ? 0 : $n * (['k' => 1024, 'm' => 1048576, 'g' => 1073741824][strtolower(substr($v, -1))] ?? 1);
}

/** HEIC, HEIF o AVIF por su firma. GD no los abre, así que no se podrían limpiar los metadatos: se rechazan explicando qué hacer. */
function foto_es_heic(string $archivo): bool { return preg_match('/^....ftyp(hei|hev|mif1|msf1|avif)/s', (string)@file_get_contents($archivo, false, null, 0, 16)) === 1; }

/** Vuelve a crear la imagen, derecha, reducida y sin metadatos. Devuelve [jpeg, ancho, alto] o el texto del error. */
function foto_limpiar(string $archivo): array|string {
    $i = @getimagesize($archivo);
    if (!$i || !isset(FOTO_TIPOS[$i[2]]) || !function_exists(FOTO_TIPOS[$i[2]])) return foto_es_heic($archivo) ? 'Las fotos HEIC no se pueden guardar en este servidor. Conviértela a JPG: en el iPhone, Ajustes › Cámara › Formatos › «Más compatible».' : 'Ese archivo no es una foto JPG, PNG o WebP.';
    [$w, $h] = $i;
    if ($w < 100 || $h < 100) return 'La foto es demasiado pequeña.';
    if ($w * $h > FOTO_PIXELES) return 'La foto tiene demasiada resolución. Reduce su tamaño e inténtalo de nuevo.';
    $lim = memoria_limite();
    if ($lim && memory_get_usage() + $w * $h * 5 + 40 * 1048576 > $lim) return 'La foto es demasiado grande para este servidor. Reduce su tamaño e inténtalo de nuevo.';
    $giro = 0;
    if ($i[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) $giro = [3 => 180, 6 => -90, 8 => 90][(int)((@exif_read_data($archivo) ?: [])['Orientation'] ?? 0)] ?? 0;
    $im = @(FOTO_TIPOS[$i[2]])($archivo);
    if (!$im) return 'No se pudo leer la foto. Puede estar dañada.';
    $f = min(1, FOTO_LADO / max($w, $h)); $nw = max(1, (int)round($w * $f)); $nh = max(1, (int)round($h * $f));
    $out = imagecreatetruecolor($nw, $nh); imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));
    imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $w, $h); unset($im);
    if ($giro) $out = imagerotate($out, $giro, 0);
    ob_start(); $ok = imagejpeg($out, null, 85); $jpg = (string)ob_get_clean();
    return $ok && $jpg !== '' ? [$jpg, imagesx($out), imagesy($out)] : 'No se pudo preparar la foto.';
}

/** Guarda una foto subida. Devuelve [código HTTP, respuesta]. */
function foto_guardar(int $uid, string $archivo, string $fecha, string $vista): array {
    $d = DateTime::createFromFormat('!Y-m-d', $fecha);
    if (!$d || $d->format('Y-m-d') !== $fecha || $fecha < '1990-01-01' || $fecha > date('Y-m-d', time() + 86400)) return [422, ['error' => 'La fecha no es válida.']];
    if (!in_array($vista, FOTO_VISTAS, true)) return [422, ['error' => 'Elige frente, perfil, espalda u otra.']];
    if (!fotos_permitido($uid)) return [403, ['error' => 'Falta tu autorización para guardar fotografías.', 'sin_permiso' => true]];
    if ($p = fotos_problema()) { log_evento('fotos_no_disponibles', ['motivo' => $p]); return [503, ['error' => 'Las fotografías no están disponibles en este momento.']]; }
    $r = foto_limpiar($archivo);
    if (is_string($r)) return [422, ['error' => $r]];
    [$jpg, $w, $h] = $r; $huella = hash('sha256', $jpg); $id = bin2hex(random_bytes(16)); $ruta = foto_ruta($uid, $id);
    if (!is_dir(dirname($ruta)) && !@mkdir(dirname($ruta), 0700, true) && !is_dir(dirname($ruta))) return [503, ['error' => 'No se pudo guardar la foto.']];
    if (!foto_escribir($ruta, foto_sellar($uid, $id, $jpg))) return [503, ['error' => 'No se pudo guardar la foto.']];
    try {
        $res = db_tx(function (PDO $pdo) use ($uid, $id, $fecha, $vista, $jpg, $w, $h, $huella): array {
            $pdo->prepare('SELECT id FROM usuarios WHERE id = ?' . for_update())->execute([$uid]);   // de una en una por cuenta: los límites no se saltan
            if (!fotos_permitido($uid)) return [403, ['error' => 'Falta tu autorización para guardar fotografías.', 'sin_permiso' => true]];
            $s = $pdo->prepare('SELECT id FROM fotos WHERE usuario_id = ? AND huella = ? AND fecha = ? AND vista = ?'); $s->execute([$uid, $huella, $fecha, $vista]);
            if ($ya = $s->fetchColumn()) { $s->closeCursor(); return [200, ['ok' => true, 'id' => $ya, 'repetida' => true]]; }
            $s = $pdo->prepare('SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS b FROM fotos WHERE usuario_id = ?'); $s->execute([$uid]); $t = $s->fetch(); $s->closeCursor();
            if ((int)$t['n'] >= fotos_max() || (int)$t['b'] + strlen($jpg) > fotos_bytes_max()) return [409, ['error' => 'Llegaste al límite de fotografías. Borra alguna para añadir otra.', 'lleno' => true]];
            $pdo->prepare('INSERT INTO fotos (id, usuario_id, fecha, vista, bytes, ancho, alto, huella, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([$id, $uid, $fecha, $vista, strlen($jpg), $w, $h, $huella, now()]);
            return [201, ['ok' => true, 'id' => $id]];
        });
    } catch (Throwable $e) { @unlink($ruta); throw $e; }
    if ($res[0] !== 201) @unlink($ruta);
    return $res;
}

/** Escribe entero o no escribe: primero en un archivo aparte. */
function foto_escribir(string $ruta, string $bytes): bool {
    $previo = umask(0077); $ok = @file_put_contents("$ruta.tmp", $bytes) === strlen($bytes) && @rename("$ruta.tmp", $ruta); umask($previo);
    if (!$ok) @unlink("$ruta.tmp");
    return $ok;
}
/** Bytes del JPEG de una foto, ya descifrados. null si falta el archivo, está dañado o falta su clave (queda anotado). */
function foto_leer(int $uid, string $id): ?string {
    $r = foto_ruta($uid, $id); $b = is_file($r) ? @file_get_contents($r) : false;
    if ($b === false) return null;
    try { $jpg = foto_abrir($uid, $id, $b); } catch (ClaveFalta $e) { alerta('clave_fotos_falta', 'Hay fotografías que no se pueden abrir: ' . $e->getMessage() . '. Recupera fotos.key o restáuralas de una copia (docs/fase-8/RECUPERACION.md).'); return null; }
    if ($jpg === null) alerta('foto_danada', 'Una fotografía guardada está dañada o fue modificada. Restáurala de una copia.');
    return $jpg;
}
/** Bytes de la foto si es de esta persona y la autorización sigue en pie; si no, null (no se distingue el motivo). */
function foto_de(int $uid, $id): ?string {
    if (!foto_id_valido($id) || !fotos_permitido($uid)) return null;
    $s = db()->prepare('SELECT id FROM fotos WHERE id = ? AND usuario_id = ?'); $s->execute([$id, $uid]);
    if ($s->fetchColumn() !== $id) return null;
    return foto_leer($uid, $id);
}
function foto_borrar(int $uid, $id): bool {
    if (!foto_id_valido($id)) return false;
    $s = db()->prepare('DELETE FROM fotos WHERE id = ? AND usuario_id = ?'); $s->execute([$id, $uid]);
    if ($s->rowCount() < 1) return false;
    @unlink(foto_ruta($uid, $id));
    return true;
}
/** Borra del disco la carpeta de una cuenta. Se llama al borrar las fotos o la cuenta. */
function fotos_vaciar_carpeta(int $uid): void {
    $d = fotos_dir() . "/$uid";
    foreach (glob("$d/*") ?: [] as $f) if (is_file($f)) @unlink($f);
    if (is_dir($d)) @rmdir($d);
}
function borrar_fotos(int $uid): void {
    db_tx(function (PDO $pdo) use ($uid): void {
        $pdo->prepare('SELECT id FROM usuarios WHERE id = ?' . for_update())->execute([$uid]);
        $pdo->prepare('DELETE FROM fotos WHERE usuario_id = ?')->execute([$uid]);
    });
    fotos_vaciar_carpeta($uid);
    log_evento('datos_fotos_borrados', ['usuario' => $uid]);
}

/** Manda las fotos en un ZIP sin comprimir, escrito al vuelo: no deja copias temporales en el servidor. */
function fotos_zip(int $uid): void {
    $dir = ''; $pos = 0; $n = 0;
    foreach (array_reverse(fotos_lista($uid)) as $f) {
        $b = foto_leer($uid, $f['id']);
        if ($b === null) continue;
        $nombre = $f['fecha'] . '-' . $f['vista'] . '-' . substr($f['id'], 0, 6) . '.jpg'; $crc = crc32($b); $t = strlen($b);
        [$a, $m, $d] = array_map('intval', explode('-', $f['fecha'])); $fechaDos = ((max(1980, $a) - 1980) << 9) | ($m << 5) | $d;
        $datos = pack('vvvvv', 20, 0, 0, 0, $fechaDos) . pack('VVV', $crc, $t, $t) . pack('vv', strlen($nombre), 0);
        echo "PK\x03\x04", $datos, $nombre, $b;
        $dir .= "PK\x01\x02" . pack('v', 20) . $datos . pack('vvvVV', 0, 0, 0, 0, $pos) . $nombre;
        $pos += 30 + strlen($nombre) + $t; $n++; flush();
    }
    echo $dir, "PK\x05\x06", pack('vvvvVVv', 0, 0, $n, $n, strlen($dir), $pos, 0);
}
/** Archivos sin ficha y con más de un día: restos de una subida cortada. Si no hay ninguna ficha no toca nada, por si la tabla se perdió. */
function fotos_huerfanas(PDO $pdo, bool $borrar): int {
    $n = 0; $ids = array_flip($pdo->query('SELECT id FROM fotos')->fetchAll(PDO::FETCH_COLUMN));
    foreach (glob(fotos_dir() . '/*/*') ?: [] as $f) {
        if (!is_file($f) || filemtime($f) > time() - 86400 || (str_ends_with($f, '.jpg') && isset($ids[basename($f, '.jpg')]))) continue;
        $n++; if ($borrar && $ids) @unlink($f);
    }
    return $n;
}

// ---------- mantenimiento del cifrado (bin/fotos.php y las tareas programadas) ----------
/** Recorre las fotos con ficha: [uid, id, ruta]. */
function fotos_todas(PDO $pdo): iterable { foreach ($pdo->query('SELECT id, usuario_id FROM fotos ORDER BY usuario_id, id')->fetchAll(PDO::FETCH_ASSOC) as $f) yield [(int)$f['usuario_id'], (string)$f['id'], foto_ruta((int)$f['usuario_id'], (string)$f['id'])]; }
/** Cuántas hay cifradas con cada clave, sin cifrar o sin archivo. Solo lee la cabecera. */
function fotos_estado(PDO $pdo): array {
    $e = ['total' => 0, 'sin_cifrar' => 0, 'sin_archivo' => 0, 'claves' => []];
    foreach (fotos_todas($pdo) as [, , $r]) {
        $e['total']++; $b = is_file($r) ? (string)@file_get_contents($r, false, null, 0, strlen(FOTO_MAGIA) + 8) : null;
        if ($b === null) $e['sin_archivo']++; elseif (!foto_cifrada($b)) $e['sin_cifrar']++; else { $k = substr($b, strlen(FOTO_MAGIA)); $e['claves'][$k] = ($e['claves'][$k] ?? 0) + 1; }
    }
    return $e;
}
/** Deja todas cifradas con la clave activa. Comprueba cada una antes de sustituirla y se puede repetir. Devuelve [cambiadas, con problemas]. */
function fotos_cifrar_pendientes(PDO $pdo, int $max = PHP_INT_MAX): array {
    $si = 0; $mal = 0; [$k] = foto_clave_activa(); $al = FOTO_MAGIA . $k;
    foreach (fotos_todas($pdo) as [$uid, $id, $r]) {
        if ($si >= $max) break;
        if (!is_file($r) || (string)@file_get_contents($r, false, null, 0, strlen($al)) === $al) continue;
        try { $jpg = foto_abrir($uid, $id, (string)file_get_contents($r)); } catch (ClaveFalta $e) { $jpg = null; }
        if ($jpg === null) { $mal++; continue; }
        $nuevo = foto_sellar($uid, $id, $jpg);
        if (foto_abrir($uid, $id, $nuevo) !== $jpg || !foto_escribir($r, $nuevo)) { $mal++; continue; }
        $si++;
        $s = $pdo->prepare('SELECT 1 FROM fotos WHERE id = ?'); $s->execute([$id]);   // si su dueño la borró mientras tanto, no puede reaparecer
        if (!$s->fetchColumn()) @unlink($r);
    }
    return [$si, $mal];
}
