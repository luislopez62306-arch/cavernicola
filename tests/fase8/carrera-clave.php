<?php
// Varios procesos piden a la vez la primera clave de las fotos o de las copias. Lo usan las pruebas FA11 y FA12.
// Uso: php carrera-clave.php APP fotos|copias HORA        (todos esperan a la misma HORA, en segundos con decimales)
[, $app, $tipo, $hora] = $argv; define('SIN_SESION', 1);
require "$app/src/bootstrap.php"; require_once "$app/src/claves.php"; require_once "$app/src/copias.php"; db();
while (microtime(true) < (float)$hora) usleep(20);
ob_start();
try { $r = 'ok ' . ($tipo === 'fotos' ? foto_clave_activa() : copia_clave_activa())[0]; } catch (Throwable $e) { $r = 'MAL ' . get_class($e) . ' ' . $e->getMessage(); }
ob_end_clean(); echo $r, "\n";
