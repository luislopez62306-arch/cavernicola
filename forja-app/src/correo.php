<?php
declare(strict_types=1);
// Envío de correo: con 'resend_api_key' usa Resend (API HTTPS, no cae en spam como mail()); si no, mail() de PHP.
function enviar_correo(string $para, string $asunto, string $texto): bool {
    $from = (string)cfg('mail_from', 'no-responder@localhost');
    $key = (string)cfg('resend_api_key', '');
    if ($key !== '') {
        $ch = curl_init(rtrim((string)cfg('resend_api_base', 'https://api.resend.com'), '/') . '/emails');
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode(['from' => $from, 'to' => [$para], 'subject' => $asunto, 'text' => $texto])]);
        $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
        return $r !== false && $code >= 200 && $code < 300;
    }
    return @mail($para, '=?UTF-8?B?' . base64_encode($asunto) . '?=', $texto, "From: $from\r\nContent-Type: text/plain; charset=UTF-8");
}
