<?php
declare(strict_types=1);
// Claves y cifrado autenticado (XChaCha20-Poly1305), compartido por las copias de seguridad y las fotografías.
//   · backup.key  → cifra las copias. Sin ella las copias no se leen.
//   · fotos.key   → cifra las fotografías guardadas. Si se pierde, las fotos se recuperan de una copia (que usa backup.key).
// Un archivo de claves tiene una por línea (id:base64). La primera es la activa; las demás sirven para leer lo anterior.
require_once __DIR__ . '/carpetas.php';

const FOTO_MAGIA = "RIRFT1\n";   // foto cifrada: magia + id de clave (8) + nonce (24) + texto cifrado
class ClaveFalta extends RuntimeException {}

/** Claves del archivo: [id => 32 bytes]. */
function claves_leer(string $archivo): array {
    $out = [];
    foreach (is_file($archivo) ? (@file($archivo, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) : [] as $l)
        if (preg_match('/^([0-9a-f]{8}):([A-Za-z0-9+\/]{43}=)$/', trim($l), $m)) $out[$m[1]] = base64_decode($m[2]);
    return $out;
}
/** Segunda lectura cuando parece que no hay clave: [claves, existe el archivo, marca]. Las claves se leen al final, porque otra petición
 *  puede estar creándola: si el archivo o la marca ya existían, la clave también tiene que verse, y si no se ve es que falta de verdad. */
function claves_releer(string $archivo, string $marca): array {
    $m = sistema_leer($marca); clearstatcache(true, $archivo); $hay = is_file($archivo);
    return [claves_leer($archivo), $hay, $m];
}
function clave_archivo_fotos(): string { return (string)(cfg('fotos_key_file', '') ?: copia_fuera_de_la_web('claves-rir') . '/fotos.key'); }

/** Añade una clave nueva como activa (las anteriores se conservan). Devuelve su id. $soloSiFalta: si otra petición ya la creó, usa esa. */
function clave_nueva(string $archivo, string $ajuste, bool $soloSiFalta = false): string {
    $dir = dirname($archivo);
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) throw new RuntimeException("No se pudo crear la carpeta de claves $dir");
    if (copia_es_publica($dir)) throw new RuntimeException("La carpeta de claves $dir es accesible desde la web. Define $ajuste fuera de public_html.");
    if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\n");
    $previo = umask(0077);
    $candado = @fopen("$archivo.lock", 'c');
    try {
        if (!$candado || !flock($candado, LOCK_EX)) throw new RuntimeException("No se pudo bloquear la carpeta de claves $dir");
        $hay = claves_leer($archivo);
        if ($soloSiFalta && $hay) return (string)array_key_first($hay);
        do { $id = bin2hex(random_bytes(4)); } while (isset($hay[$id]));
        $antes = is_file($archivo) ? (string)file_get_contents($archivo) : ''; $tmp = $archivo . '.tmp'; $txt = $id . ':' . base64_encode(random_bytes(32)) . "\n" . $antes;
        if (file_put_contents($tmp, $txt) !== strlen($txt) || !rename($tmp, $archivo)) throw new RuntimeException("No se pudo escribir la clave en $archivo");
        @chmod($archivo, 0600);
        return $id;
    } finally { if ($candado) { flock($candado, LOCK_UN); fclose($candado); } umask($previo); }
}
/** Quita del archivo las claves indicadas (nunca la activa). */
function claves_retirar(string $archivo, array $ids): void {
    $hay = claves_leer($archivo); $activa = (string)array_key_first($hay); $txt = '';
    foreach ($hay as $id => $k) if ((string)$id === $activa || !in_array((string)$id, $ids, true)) $txt .= $id . ':' . base64_encode($k) . "\n";
    $previo = umask(0077); $ok = file_put_contents("$archivo.tmp", $txt) === strlen($txt) && rename("$archivo.tmp", $archivo); umask($previo);
    if (!$ok) throw new RuntimeException("No se pudo escribir $archivo");
}

function sellar(string $magia, string $datos, string $id, string $clave, string $contexto = ''): string {
    $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
    return $magia . $id . $nonce . sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($datos, $magia . $id . $contexto, $nonce, $clave);
}
/** Devuelve el contenido, o null si está dañado, modificado o no corresponde a este contexto. ClaveFalta si no hay clave. */
function abrir_sello(string $magia, string $bruto, array $claves, string $contexto = ''): ?string {
    $n = strlen($magia); $id = substr($bruto, $n, 8); $largo = SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES;
    if (!isset($claves[$id])) throw new ClaveFalta('clave ' . preg_replace('/[^0-9a-f]/', '?', $id));
    $nonce = substr($bruto, $n + 8, $largo); $cifrado = substr($bruto, $n + 8 + $largo);
    if (strlen($nonce) !== $largo || strlen($cifrado) < 16) return null;
    $claro = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt($cifrado, $magia . $id . $contexto, $nonce, $claves[$id]);
    return $claro === false ? null : $claro;
}

// ---------- fotografías ----------
/** Clave con la que se cifran las fotos nuevas: [id, clave]. Se crea sola la primera vez; nunca si ya hubo otra. */
function foto_clave_activa(): array {
    $a = clave_archivo_fotos(); $k = claves_leer($a);
    if (!$k) {
        [$k, $hay, $marca] = claves_releer($a, 'clave_fotos');
        if (!$k && $hay) throw new ClaveFalta('el archivo de la clave de las fotos no es válido');
        if (!$k && $marca) throw new ClaveFalta('falta la clave de las fotos');
        if (!$k) { clave_nueva($a, 'fotos_key_file', true); $k = claves_leer($a); }
        if (!$k) throw new ClaveFalta('no se pudo leer la clave de las fotos');
        sistema_guardar('clave_fotos', (string)array_key_first($k));
        log_evento('clave_fotos_creada', ['id' => (string)array_key_first($k)]);
    } elseif (!sistema_leer('clave_fotos')) sistema_guardar('clave_fotos', (string)array_key_first($k));
    $id = (string)array_key_first($k);
    return [$id, $k[$id]];
}
/** El cifrado va atado a la cuenta y a la foto: un archivo cambiado de sitio no se abre. */
function foto_contexto(int $uid, string $id): string { return "|$uid|$id"; }
function foto_cifrada(string $bruto): bool { return str_starts_with($bruto, FOTO_MAGIA); }
function foto_sellar(int $uid, string $id, string $jpg): string { [$k, $clave] = foto_clave_activa(); return sellar(FOTO_MAGIA, $jpg, $k, $clave, foto_contexto($uid, $id)); }
/** JPEG en claro de un archivo del almacén (las fotos anteriores a la fase 8 pueden estar aún sin cifrar). null si está dañado. */
function foto_abrir(int $uid, string $id, string $bruto): ?string {
    if (foto_cifrada($bruto)) return abrir_sello(FOTO_MAGIA, $bruto, claves_leer(clave_archivo_fotos()), foto_contexto($uid, $id));
    return str_starts_with($bruto, "\xFF\xD8\xFF") ? $bruto : null;
}
