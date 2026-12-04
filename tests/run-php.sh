#!/usr/bin/env bash
# Prueba de extremo a extremo de la app PHP con SQLite temporal. Uso: bash tests/run-php.sh
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'kill $PID 2>/dev/null; rm -rf "$TMP"; rm -f "$ROOT/forja-app/config.php"' EXIT
[ -e "$ROOT/forja-app/config.php" ] && { echo "Ya existe forja-app/config.php; muévelo antes de probar."; exit 1; }
python3 "$ROOT/tests/make_sqlite.py" "$TMP/t.db"
cat > "$ROOT/forja-app/config.php" <<PHP
<?php return ['db_dsn'=>'sqlite:$TMP/t.db','db_user'=>null,'db_pass'=>null,'app_name'=>'Forja','app_url'=>'http://127.0.0.1:8099','mail_from'=>'t@t.test','free_monthly_routines'=>3,'anthropic_api_key'=>'','ia_solo_pro'=>false];
PHP
(cd "$ROOT/forja-app/public" && php -S 127.0.0.1:8099 >/dev/null 2>&1) & PID=$!
sleep 1
BASE=http://127.0.0.1:8099/ DB="$TMP/t.db" BACKUP_DIR="$TMP/bk" ROOT="$ROOT" node "$ROOT/tests/e2e-php.js"
