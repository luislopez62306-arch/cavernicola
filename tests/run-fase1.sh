#!/usr/bin/env bash
# Pruebas de seguridad e integridad sobre una COPIA temporal de la app (no toca forja-app/config.php).
# Uso: bash tests/run-fase1.sh            (SQLite)
#      MYSQL_DSN=... MYSQL_USER=... MYSQL_PASS=... bash tests/run-fase1.sh   (MySQL/MariaDB recién creada)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMPD="$(mktemp -d)"; trap 'kill $PID 2>/dev/null || true; rm -rf "${TMPD:?}"' EXIT
APP="$TMPD/app"; cp -r "${APP_SRC:-$ROOT/forja-app}" "$APP"
# La copia no hereda configuración ni registros locales
if [ -f "${APP:?}/config.php" ]; then rm -f "${APP:?}/config.php"; fi
if [ -d "${APP:?}/var" ]; then rm -rf "${APP:?}/var"; fi
# doble de la librería de IA: solo para que el servidor la considere instalada (nunca se llama)
mkdir -p "$APP/vendor"; echo '<?php' > "$APP/vendor/autoload.php"
PORT="${PORT:-8140}"; STRIPE_PORT="${STRIPE_PORT:-8142}"
if [ -n "$MYSQL_DSN" ]; then DSN="$MYSQL_DSN"; DBU="${MYSQL_USER:-}"; DBP="${MYSQL_PASS:-}"; else python3 "$ROOT/tests/make_sqlite.py" "$TMPD/t.db" "$APP/schema.sql"; DSN="sqlite:$TMPD/t.db"; DBU=""; DBP=""; fi
cat > "$APP/config.php" <<PHP
<?php return ['db_dsn'=>'$DSN','db_user'=>'$DBU','db_pass'=>'$DBP','app_url'=>'http://127.0.0.1:$PORT','mail_from'=>'t@ejemplo.test','free_monthly_routines'=>3,
'stripe_secret'=>'sk_test_ficticia','stripe_price'=>'price_ficticio','stripe_webhook_secret'=>'whsec_prueba','stripe_api_base'=>'http://127.0.0.1:$STRIPE_PORT/v1/','anthropic_api_key'=>'clave-ficticia',
'backup_key_file'=>'$TMPD/claves/backup.key'];
PHP
(cd "$APP/public" && PHP_CLI_SERVER_WORKERS=6 exec php -d sendmail_path="cat >> $TMPD/correo.txt" -S 127.0.0.1:$PORT >"$TMPD/php.log" 2>&1) & PID=$!
sleep 1
export BASE="http://127.0.0.1:$PORT/" PORT STRIPE_PORT APP TMPD ROOT MAIL="$TMPD/correo.txt"
rc=0
case "${SOLO:-}" in K*) ;; *) timeout 400 node "$ROOT/tests/fase1/seguridad.js" || rc=1 ;; esac
case "${SOLO:-K}" in K*) timeout 400 node "$ROOT/tests/fase1/cliente.js" || rc=1 ;; esac
exit $rc
