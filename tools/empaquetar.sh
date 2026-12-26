#!/usr/bin/env bash
# Distribución limpia para el hosting: solo lo que hay en git de forja-app/, con las librerías de producción y sin pruebas.
#   bash tools/empaquetar.sh SALIDA.zip            Exige que no haya cambios sin confirmar.
set -euo pipefail
R="$(cd "$(dirname "$0")/.." && pwd)"; cd "$R"; OUT="${1:?Indica el archivo de salida}"; case "$OUT" in /*) ;; *) OUT="$PWD/$OUT";; esac
[ -z "$(git status --porcelain -- forja-app tools)" ] || { echo "Hay cambios sin confirmar en forja-app/ o tools/." >&2; exit 1; }
T="$(mktemp -d)"; trap 'rm -rf "${T:?}"' EXIT
git archive HEAD forja-app | tar -x -C "$T"; A="$T/forja-app"
composer install -d "$A" --no-dev --classmap-authoritative --no-interaction --no-progress --quiet
composer audit -d "$A" --no-interaction --locked >/dev/null || { echo "composer audit encontró avisos de seguridad." >&2; exit 1; }
# las librerías traen pruebas y documentación que la app no usa
find "$A/vendor" -mindepth 3 -maxdepth 3 -type d \( -iname tests -o -iname test -o -iname docs -o -iname examples -o -iname .github -o -iname scripts \) -prune -exec rm -rf {} +
[ ! -e "$A/config.php" ] && [ ! -e "$A/var" ] || { echo "Se colaría config.php o var/." >&2; exit 1; }
if grep -rIlE 'sk_live_[0-9A-Za-z]{10}|sk-ant-[0-9A-Za-z-]{20}|whsec_[0-9A-Za-z]{24}|re_[0-9A-Za-z]{20}|BEGIN [A-Z ]*PRIVATE KEY' "$A" --include='*' --exclude-dir=vendor; then echo "Parece haber un secreto en los archivos de arriba." >&2; exit 1; fi
if find "$T" \( -name '*.key' -o -name '*.enc' -o -name '*.db' -o -name '.env' -o -name '*.sqlite' \) | grep .; then echo "Hay archivos privados." >&2; exit 1; fi
for f in $(cd "$A" && find . -name '*.php' -not -path './vendor/*'); do php -l "$A/$f" >/dev/null; done
(cd "$A" && printf 'version %s\ncommit %s\n' "$(php -r "require 'src/version.php'; echo APP_VERSION;")" "$(git -C "$R" rev-parse --short HEAD)" > VERSION.txt && find . -type f ! -name SUMAS.txt | LC_ALL=C sort | xargs -d '\n' sha256sum > SUMAS.txt)
rm -f "$OUT"; (cd "$T" && zip -qrX "$OUT" forja-app); echo "OK $OUT · $(du -h "$OUT" | cut -f1) · $(unzip -Z1 "$OUT" | grep -vc '/$') archivos"
