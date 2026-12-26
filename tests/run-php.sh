#!/usr/bin/env bash
# Prueba de extremo a extremo de la app PHP con SQLite temporal. Uso: bash tests/run-php.sh
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -e "$ROOT/forja-app/config.php" ] && { echo "Ya existe forja-app/config.php; muévelo antes de probar."; exit 1; }
TMP="$(mktemp -d)"; trap 'kill $PID 2>/dev/null || true; rm -rf "$TMP"; rm -f "$ROOT/forja-app/config.php"' EXIT
# MYSQL_DSN=mysql:host=127.0.0.1;dbname=forja;charset=utf8mb4 MYSQL_USER=forja MYSQL_PASS=pw  → prueba contra MySQL/MariaDB real
if [ -n "$MYSQL_DSN" ]; then DSN="$MYSQL_DSN"; DBU="${MYSQL_USER:-}"; DBP="${MYSQL_PASS:-}"; else python3 "$ROOT/tests/make_sqlite.py" "$TMP/t.db"; DSN="sqlite:$TMP/t.db"; DBU=""; DBP=""; fi
cat > "$ROOT/forja-app/config.php" <<PHP
<?php return ['db_dsn'=>'$DSN','db_user'=>'$DBU','db_pass'=>'$DBP','app_name'=>'Forja','app_url'=>'http://127.0.0.1:8099','mail_from'=>'t@t.test','free_monthly_routines'=>3,'stripe_secret'=>'sk_test_x','stripe_price'=>'price_x','stripe_webhook_secret'=>'whsec_test','stripe_api_base'=>'http://127.0.0.1:8098/v1/','backup_key_file'=>'$TMP/claves/backup.key','anthropic_api_key'=>'','ia_solo_pro'=>false];
PHP
(cd "$ROOT/forja-app/public" && exec php -S 127.0.0.1:8099 >/dev/null 2>&1) & PID=$!
sleep 1
STRIPE_PORT=8098 BASE=http://127.0.0.1:8099/ DB="$TMP/t.db" BACKUP_DIR="$TMP/bk" ROOT="$ROOT" node "$ROOT/tests/e2e-php.js"
