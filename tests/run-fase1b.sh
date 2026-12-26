#!/usr/bin/env bash
# Pruebas de la fase 1B sobre una COPIA temporal de la app (no toca forja-app/config.php).
# Uso: bash tests/run-fase1b.sh        SOLO='R|V1' para filtrar por prefijo.
#      MYSQL_DSN=... MYSQL_USER=... MYSQL_PASS=... bash tests/run-fase1b.sh   (base recién creada con schema.sql)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMPD="$(mktemp -d)"; trap 'kill $PID 2>/dev/null || true; if [ -n "$GUARDAR" ]; then mkdir -p "$GUARDAR"; cp "$TMPD/php.log" "$GUARDAR/"; cp -r "$APP/var" "$GUARDAR/" 2>/dev/null || true; fi; rm -rf "${TMPD:?}"' EXIT
APP="$TMPD/app"; cp -r "${APP_SRC:-$ROOT/forja-app}" "$APP"
if [ -f "${APP:?}/config.php" ]; then rm -f "${APP:?}/config.php"; fi
if [ -d "${APP:?}/var" ]; then rm -rf "${APP:?}/var"; fi
# La fase 3 usa las librerías reales contra una API falsa (IA_PORT); el resto, un doble vacío que nunca se llama.
if [ -n "$IA_PORT" ]; then [ -f "$APP/vendor/anthropic-ai/sdk/composer.json" ] || { echo "Faltan dependencias: composer install -d forja-app"; exit 1; }
else mkdir -p "$APP/vendor"; echo '<?php' > "$APP/vendor/autoload.php"; fi
PORT="${PORT:-8150}"; STRIPE_PORT="${STRIPE_PORT:-8152}"
if [ -n "$MYSQL_DSN" ]; then DSN="$MYSQL_DSN"; DBU="${MYSQL_USER:-}"; DBP="${MYSQL_PASS:-}"; else python3 "$ROOT/tests/make_sqlite.py" "$TMPD/t.db" "$APP/schema.sql"; DSN="sqlite:$TMPD/t.db"; DBU=""; DBP=""; fi
cat > "$APP/config.php" <<PHP
<?php return ['db_dsn'=>'$DSN','db_user'=>'$DBU','db_pass'=>'$DBP','app_url'=>'http://127.0.0.1:$PORT','mail_from'=>'t@ejemplo.test','free_monthly_routines'=>3,
'stripe_secret'=>'sk_test_ficticia','stripe_price'=>'price_ficticio','stripe_webhook_secret'=>'whsec_prueba','stripe_api_base'=>'http://127.0.0.1:$STRIPE_PORT/v1/','anthropic_api_key'=>'clave-ficticia',
'anthropic_base_url'=>'http://127.0.0.1:${IA_PORT:-9}','salud_token'=>'token-ficticio-de-salud-1234567890','alerta_correo'=>'avisos@ejemplo.test'];
PHP
(cd "$APP/public" && PHP_CLI_SERVER_WORKERS=6 exec php -d opcache.enable=0 -d sendmail_path="cat >> $TMPD/correo.txt" -S 127.0.0.1:$PORT >"$TMPD/php.log" 2>&1) & PID=$!
sleep 1
export BASE="http://127.0.0.1:$PORT/" PORT STRIPE_PORT APP TMPD ROOT MAIL="$TMPD/correo.txt"
timeout 900 node "${MAIN:-$ROOT/tests/fase1b/main.js}"
