#!/usr/bin/env bash
# Comprueba con un Apache real que la app responde y protege lo mismo se coloque como se coloque: contenido en la raíz del dominio, o dominio apuntando a public/. Uso: bash tests/apache-rutas.sh
command -v apache2 >/dev/null || { echo "apache2 no está instalado; se omite"; exit 0; }
R="$(cd "$(dirname "$0")/.." && pwd)"; mal=0; M=/usr/lib/apache2/modules
for modo in raiz public; do T=$(mktemp -d); P="${PORT:-8171}"; mkdir -p $T/dom/app; cp -r $R/forja-app/. $T/dom/app/; rm -rf $T/dom/app/vendor $T/dom/app/var; python3 $R/tests/make_sqlite.py $T/t.db; echo "<?php return ['db_dsn'=>'sqlite:$T/t.db','db_user'=>'','db_pass'=>'x'];" > $T/dom/app/config.php; chmod -R a+rwX $T
D=$T/dom/app; [ $modo = public ] && D=$D/public
{ echo "ServerRoot \"$T\"
PidFile \"$T/p.pid\"
Listen 127.0.0.1:$P
ServerName localhost
User www-data
Group www-data
ErrorLog \"$T/e.log\""; for m in mpm_prefork authz_core rewrite dir mime headers filter deflate; do echo "LoadModule ${m}_module $M/mod_$m.so"; done; echo "LoadModule php_module $M/libphp8.3.so
TypesConfig /etc/mime.types
<FilesMatch \\.php\$>
SetHandler application/x-httpd-php
</FilesMatch>
DirectoryIndex index.php
DocumentRoot \"$D\"
<Directory \"$T/dom\">
AllowOverride All
Require all granted
</Directory>"; } > $T/a.conf
apache2 -f $T/a.conf -k start; sleep 1; echo "== $modo"
prueba() { c=$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$P/$2"); if [ "$c" = "$1" ]; then echo "ok   $modo $c /$2"; else echo "FAIL $modo $c (esperado $1) /$2"; mal=1; fi; }
prueba 200 ""; prueba 200 entrar.php; prueba 200 "assets/app.js?v=25"; prueba 200 sw.js; prueba 401 api/progreso.php; prueba 403 .htaccess; prueba 404 no-existe.php
n=403; [ $modo = public ] && n=404; for r in config.php src/bootstrap.php bin/backup.php schema.sql; do prueba $n $r; done
c=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$P/entrar.php"); [ "$c" = 301 ] && echo "ok   $modo sin HTTPS redirige" || { echo "FAIL $modo $c sin HTTPS"; mal=1; }
apache2 -f $T/a.conf -k stop; sleep 1; rm -rf "${T:?}"; done
exit $mal
