#!/usr/bin/env bash
# Comprueba las reglas .htaccess con un Apache real (despliegue "repositorio entero en public_html").
# Requiere: apache2 + libapache2-mod-php. Uso: bash tests/apache.sh
set -e
command -v apache2 >/dev/null || { echo "apache2 no está instalado; se omite"; exit 0; }
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; T="$(mktemp -d)"; PORT="${PORT:-8160}"
trap 'apache2 -f "${T:?}/apache.conf" -k stop 2>/dev/null || true; sleep 1; rm -rf "${T:?}"' EXIT
mkdir -p "$T/public_html"
git -C "$ROOT" ls-files -z --cached --others --exclude-standard | (cd "$ROOT" && xargs -0 -I{} cp --parents {} "$T/public_html/")
mkdir -p "$T/public_html/.git" "$T/public_html/forja-app/var/log" "$T/public_html/forja-app/var/claves" "$T/public_html/claves-rir" "$T/public_html/backups-rir" "$T/public_html/fotos-rir/1"
echo imagen > "$T/public_html/fotos-rir/1/a.jpg"
echo secreto > "$T/public_html/forja-app/var/claves/app_secret"; echo clave-ficticia > "$T/public_html/claves-rir/backup.key"; echo clave-ficticia > "$T/public_html/claves-rir/fotos.key"; echo datos > "$T/public_html/backups-rir/forja-2026-01-01.json.gz.enc"; echo clave-ficticia > "$T/public_html/suelta.key"
echo secreto > "$T/public_html/.git/config"; echo secreto > "$T/public_html/forja-app/var/log/app.log"
python3 "$ROOT/tests/make_sqlite.py" "$T/t.db"
echo "<?php return ['db_dsn'=>'sqlite:$T/t.db','db_user'=>'','db_pass'=>'clave-ficticia'];" > "$T/public_html/forja-app/config.php"
chmod -R a+rwX "$T"
M=/usr/lib/apache2/modules
cat > "$T/apache.conf" <<CONF
ServerRoot "$T"
PidFile "$T/apache.pid"
Listen 127.0.0.1:$PORT
ServerName localhost
User www-data
Group www-data
ErrorLog "$T/error.log"
LoadModule mpm_prefork_module $M/mod_mpm_prefork.so
LoadModule authz_core_module $M/mod_authz_core.so
LoadModule rewrite_module $M/mod_rewrite.so
LoadModule dir_module $M/mod_dir.so
LoadModule mime_module $M/mod_mime.so
LoadModule headers_module $M/mod_headers.so
LoadModule filter_module $M/mod_filter.so
LoadModule deflate_module $M/mod_deflate.so
LoadModule php_module $M/libphp8.3.so
TypesConfig /etc/mime.types
<FilesMatch \.php$>
  SetHandler application/x-httpd-php
</FilesMatch>
DirectoryIndex index.php index.html
DocumentRoot "$T/public_html"
<Directory "$T/public_html">
  AllowOverride All
  Require all granted
</Directory>
CONF
apache2 -f "$T/apache.conf" -k start; sleep 1
fails=0
chk() { # código esperado, ruta
  c=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$PORT/$2")
  if [[ " $1 " == *" $c "* ]]; then echo "ok   $c /$2"; else echo "FAIL $c (esperado $1) /$2"; fails=1; fi
}
for r in .git/config .gitignore .claude/skills/entrenador-hipertrofia/SKILL.md tools/build.py tools/plan-data.json tests/run-php.sh docs/fase-1/AUDITORIA-INICIAL.md DEPLOY.md README.md package.json vercel-site/index.html \
  forja-app/config.php forja-app/config.example.php forja-app/schema.sql forja-app/migracion-fase1.sql forja-app/composer.json forja-app/src/bootstrap.php forja-app/data/plan.json forja-app/bin/backup.php forja-app/var/log/app.log forja-app/.gitignore \
  forja-app/migracion-fase1b.sql forja-app/bin/clave.php forja-app/bin/reconciliar.php forja-app/bin/vigilar.php forja-app/bin/alertas.php forja-app/bin/probar-servicios.php forja-app/bin/pro.php \
  forja-app/migracion-fase4.sql forja-app/bin/admin.php forja-app/bin/mediciones.php forja-app/src/admin.php forja-app/src/planes.php \
  forja-app/var/claves/app_secret claves-rir/backup.key backups-rir/forja-2026-01-01.json.gz.enc suelta.key \
  fotos-rir/1/a.jpg forja-app/migracion-fase7.sql forja-app/bin/requisitos.php forja-app/src/fotos.php forja-app/src/registros.php forja-app/src/coach_modulos.php forja-app/data/alimentos.json \
  claves-rir/fotos.key forja-app/bin/fotos.php forja-app/bin/convertir-copia.php forja-app/src/claves.php forja-app/src/version.php forja-app/src/coach_revision.php; do chk "403" "$r"; done
chk "401" forja-app/api/fotos.php
chk "401" forja-app/api/modulos.php
chk "200" forja-app/salud.php
chk "302" forja-app/verificar.php
chk "200" forja-app/index.php
chk "200" forja-app/entrar.php
chk "200" forja-app/assets/app.js
chk "200" forja-app/sw.js
chk "302" forja-app/app.php
chk "404 403" forja-app/no-existe.php
chk "200" forja-app/planes.php
chk "404" forja-app/admin.php          # sin permiso, como si no existiera
chk "200" forja-app/assets/diseno.css
chk "200" forja-app/assets/fonts/archivo-latin.woff2
c=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/forja-app/entrar.php"); [ "$c" = 301 ] && echo "ok   301 sin HTTPS redirige" || { echo "FAIL $c sin HTTPS"; fails=1; }
h=$(curl -s -D - -o /dev/null -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$PORT/forja-app/entrar.php")
for x in Content-Security-Policy Strict-Transport-Security X-Frame-Options 'secure; HttpOnly; SameSite=Lax'; do grep -qi "$x" <<<"$h" && echo "ok   cabecera $x" || { echo "FAIL falta $x"; fails=1; }; done
cab() { curl -s -D - -o /dev/null -H 'X-Forwarded-Proto: https' -H 'Accept-Encoding: gzip' "http://127.0.0.1:$PORT/forja-app/$1"; }
quiere() { grep -qi "$2" <<<"$(cab "$1")" && echo "ok   $1 → $2" || { echo "FAIL $1 sin «$2»"; fails=1; }; }
noquiere() { grep -qi "$2" <<<"$(cab "$1")" && { echo "FAIL $1 lleva «$2»"; fails=1; } || echo "ok   $1 no lleva $2"; }
quiere 'assets/app.js?v=25' 'Content-Encoding: gzip'; quiere 'assets/app.js?v=25' 'max-age=31536000, immutable'; quiere 'sw.js' 'Cache-Control: no-cache'; quiere 'offline.html' 'Cache-Control: no-cache'
noquiere 'assets/app.js' immutable; noquiere 'entrar.php?v=25' immutable; noquiere 'app.php?v=25' immutable; noquiere 'sw.js?v=25' immutable; noquiere 'salud.php?v=25' immutable
exit $fails
