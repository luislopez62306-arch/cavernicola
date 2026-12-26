<?php
declare(strict_types=1);
// Adaptador del SDK de Anthropic. No sabe de cupos ni de la base de datos: recibe una petición y dice qué pasó.
// estado: 'ok' · 'fallida' (el proveedor no la cobró) · 'rechazada' (cobrada o quizá cobrada, pero inservible).
// certeza: 'confirmado' (llegó el consumo real) · 'desconocido' (pudo cobrarse y no se sabe cuánto) · 'sin_cobro'.
// Una consulta es UNA llamada: sin reintentos automáticos y sin cambiar de modelo si la rechaza.

/** $p: system, messages, schema, max_tokens, effort. $estimados: lo que se anota si no se llega a saber el consumo. */
function ia_llamar(array $p, int $estimados = 0): array {
    $modelo = (string)cfg('anthropic_model', 'claude-opus-5-5');
    $sin = ['datos' => null, 'entrada' => 0, 'salida' => 0, 'modelo' => $modelo, 'certeza' => 'sin_cobro'];
    $quiza = array_merge($sin, ['estado' => 'rechazada', 'salida' => $estimados, 'certeza' => 'desconocido']);
    $enviada = false;
    try {
        require_once __DIR__ . '/../vendor/autoload.php';
        $cliente = new \Anthropic\Client(apiKey: (string)cfg('anthropic_api_key'), baseUrl: cfg('anthropic_base_url') ?: null,
            requestOptions: ['timeout' => (float)cfg('ia_timeout', 90), 'maxRetries' => 0,   // un reintento puede cobrarse dos veces
                // el límite de tiempo lo tiene que aplicar quien hace la petición HTTP
                'transporter' => new \GuzzleHttp\Client(['timeout' => (float)cfg('ia_timeout', 90), 'connect_timeout' => 10, 'http_errors' => false])]);
        $salida = ['format' => ['type' => 'json_schema', 'schema' => $p['schema']]];
        if (!str_starts_with($modelo, 'claude-haiku-4')) $salida['effort'] = $p['effort'] ?? 'medium';
        $args = ['model' => $modelo, 'maxTokens' => (int)($p['max_tokens'] ?? 16000), 'system' => $p['system'], 'messages' => $p['messages'], 'outputConfig' => $salida];
        $enviada = true;
        $m = $cliente->messages->create(...$args);
    } catch (\Anthropic\Core\Exceptions\APIStatusException $e) {
        $tipo = $e->type?->value ?? 'error';
        error_log('RIR IA: la API respondió con error (' . $tipo . ')');
        // 408 y 504 son esperas agotadas a medio camino: el proveedor pudo haber trabajado
        if (in_array((int)$e->status, [408, 504], true)) return array_merge($quiza, ['error' => 'timeout']);
        return array_merge($sin, ['estado' => 'fallida', 'error' => 'api_' . $tipo]);
    } catch (\Anthropic\Core\Exceptions\APIConnectionException $e) {
        if (ia_pudo_cobrarse($e)) { error_log('RIR IA: la respuesta no llegó a tiempo'); return array_merge($quiza, ['error' => 'timeout']); }
        error_log('RIR IA: sin conexión con la API'); return array_merge($sin, ['estado' => 'fallida', 'error' => 'red']);
    } catch (\Throwable $e) {
        error_log('RIR IA: ' . get_class($e) . ': ' . $e->getMessage());
        // Si la petición ya había salido, no se puede asegurar que no se cobrara
        return $enviada ? array_merge($quiza, ['error' => 'cliente']) : array_merge($sin, ['estado' => 'fallida', 'error' => 'cliente']);
    }
    $r = ia_uso($m->usage) + ['datos' => null, 'modelo' => (string)($m->model ?? $modelo), 'certeza' => 'confirmado'];
    $fin = (string)(is_object($m->stopReason) ? $m->stopReason->value : $m->stopReason);
    if ($fin !== 'end_turn') { error_log('RIR IA: respuesta detenida (' . $fin . ')'); return $r + ['estado' => 'rechazada', 'error' => $fin]; }
    foreach ($m->content as $b) {
        if ($b->type !== 'text') continue;
        $d = json_decode($b->text, true);
        return is_array($d) ? array_merge($r, ['datos' => $d, 'estado' => 'ok', 'error' => '']) : $r + ['estado' => 'rechazada', 'error' => 'invalida'];
    }
    return $r + ['estado' => 'rechazada', 'error' => 'vacia'];
}

/** Si no se llegó a conectar, no hay cobro; si la petición salió y no volvió la respuesta, puede haberlo. */
function ia_pudo_cobrarse(Throwable $e): bool {
    for ($x = $e; $x; $x = $x->getPrevious()) {
        if (!preg_match('/cURL error (\d+): (.*)/s', $x->getMessage(), $m)) continue;
        if (in_array((int)$m[1], [5, 6, 7, 35, 51, 58, 60, 77], true)) return false;   // no se pudo conectar o negociar
        return !preg_match('/^(Connection timed out|Resolving timed out|Failed to connect)/i', $m[2]);
    }
    return true;   // ante la duda se cuenta
}

/** Tokens que informa el proveedor (incluida la caché, que esta app no usa). */
function ia_uso(object $u): array {
    $suma = fn(object $x) => [(int)($x->inputTokens ?? 0) + (int)($x->cacheCreationInputTokens ?? 0) + (int)($x->cacheReadInputTokens ?? 0), (int)($x->outputTokens ?? 0)];
    [$e, $s] = $suma($u);
    return ['entrada' => $e, 'salida' => $s];
}
