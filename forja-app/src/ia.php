<?php
declare(strict_types=1);

// Coach IA: pide a Claude una rutina en JSON validado por esquema (structured outputs).
// Requiere `composer install` (SDK oficial anthropic-ai/sdk) y anthropic_api_key en config.php.

function rutina_schema(): array {
    $str = ['type' => 'string'];
    $ej = [
        'type' => 'object',
        'properties' => ['nombre' => $str, 'musculo' => $str, 'series' => ['type' => 'integer'], 'reps' => $str, 'rir' => $str, 'tempo' => $str, 'descanso' => $str, 'tecnica' => $str, 'alternativa' => $str],
        'required' => ['nombre', 'musculo', 'series', 'reps', 'rir', 'tempo', 'descanso', 'tecnica', 'alternativa'],
        'additionalProperties' => false,
    ];
    $dia = [
        'type' => 'object',
        'properties' => ['nombre' => $str, 'ejercicios' => ['type' => 'array', 'items' => $ej], 'finisher' => $str],
        'required' => ['nombre', 'ejercicios', 'finisher'],
        'additionalProperties' => false,
    ];
    return [
        'type' => 'object',
        'properties' => ['nombre' => $str, 'resumen' => $str, 'dias' => ['type' => 'array', 'items' => $dia], 'notas' => ['type' => 'array', 'items' => $str]],
        'required' => ['nombre', 'resumen', 'dias', 'notas'],
        'additionalProperties' => false,
    ];
}

require_once __DIR__ . '/texto_seguro.php';

const IA_SYSTEM = <<<TXT
Eres un coach de culturismo de élite, con el estilo de los preparadores del Mr. Olympia. Diseñas rutinas de hipertrofia en español.
Reglas del método:
- Series efectivas por músculo y semana: principiante 8–12, intermedio 12–18, avanzado 16–22; el músculo prioritario hasta 24.
- Frecuencia de 2 veces por semana por músculo; el prioritario va primero en su sesión.
- Reps: compuestos 6–10, accesorios 8–15, aislamiento 12–20. RIR 1–3; último aislamiento RIR 0.
- Tempo 3-1-1 por defecto. Descansos: compuestos 2–3 min, accesorios 90 s, aislamiento 45–60 s.
- FST-7 (7×10–15, 30–45 s) solo para intermedio o avanzado, como finisher del músculo prioritario.
- Si hay lesión o molestia, sustituye los ejercicios que cargan esa zona y explícalo en las notas. No diagnostiques y no propongas umbrales de dolor ni seguir entrenando con molestia.
- Nunca recomiendes esteroides, SARMs, diuréticos ni fármacos.
Cada día lleva entre 5 y 8 ejercicios. "tecnica" es una indicación concreta de ejecución en una frase. "finisher" va vacío si no aplica.
TXT . "\n- Regla fija sobre dolor: " . REGLA_DOLOR;

/** Devuelve la rutina como array, o null si la IA no pudo responder. */
function generar_rutina_ia(array $p): ?array {
    require_once __DIR__ . '/../vendor/autoload.php';
    $client = new \Anthropic\Client(apiKey: (string)cfg('anthropic_api_key'));
    $pedido = sprintf(
        'Diseña una rutina de %d días por semana. Nivel: %s. Músculo prioritario: %s. Lesión o molestia: %s.',
        $p['dias'], $p['nivel'], PRIO_LABEL[$p['prio']], $p['les'] === 'ninguna' ? 'ninguna' : LES_LABEL[$p['les']]
    );
    try {
        $message = $client->messages->create(
            model: (string)cfg('anthropic_model', 'claude-opus-5-5'),
            maxTokens: 16000,
            system: IA_SYSTEM,
            messages: [['role' => 'user', 'content' => $pedido]],
            outputConfig: ['effort' => 'medium', 'format' => ['type' => 'json_schema', 'schema' => rutina_schema()]],
        );
    } catch (\Anthropic\Core\Exceptions\APIStatusException $e) {
        error_log('RIR IA: error de la API (' . ($e->type?->value ?? 'desconocido') . '): ' . $e->getMessage());
        return null;
    } catch (\Throwable $e) {
        error_log('RIR IA: ' . $e->getMessage());
        return null;
    }
    if ($message->stopReason === 'refusal' || $message->stopReason === 'max_tokens') {
        error_log('RIR IA: respuesta detenida (' . $message->stopReason . ')');
        return null;
    }
    foreach ($message->content as $block) {
        if ($block->type === 'text') {
            $data = json_decode($block->text, true);
            return is_array($data) && isset($data['dias']) ? rutina_segura($data) : null;
        }
    }
    return null;
}
