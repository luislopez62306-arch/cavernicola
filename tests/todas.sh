#!/usr/bin/env bash
# Toda la batería, por conjuntos a la vez (cada uno con su copia temporal y sus puertos). Mismas pruebas que `npm test`.
# Uso: bash tests/todas.sh [carpeta-de-registros]     JOBS=3
cd "$(dirname "$0")/.."; D="${1:-$(mktemp -d)}"; mkdir -p "$D"
printf '%s\n' "estatica|node tests/e2e-static.js && node tests/fase1/pwa.js && bash tests/run-php.sh" \
 "fase1|PORT=8340 STRIPE_PORT=8342 bash tests/run-fase1.sh" "fase1b|PORT=8350 STRIPE_PORT=8352 bash tests/run-fase1b.sh" "fase2a|PORT=8370 STRIPE_PORT=8372 bash tests/run-fase2a.sh" \
 "fase3|PORT=8390 STRIPE_PORT=8392 IA_PORT=8393 bash tests/run-fase3.sh" "fase4|PORT=8400 STRIPE_PORT=8402 IA_PORT=8403 bash tests/run-fase4.sh" "fase6b|PORT=8410 STRIPE_PORT=8412 IA_PORT=8413 bash tests/run-fase6b.sh" "fase7|PORT=8420 STRIPE_PORT=8422 IA_PORT=8423 bash tests/run-fase7.sh" "fase8|PORT=8430 STRIPE_PORT=8432 IA_PORT=8433 bash tests/run-fase8.sh" |
 D="$D" xargs -P "${JOBS:-3}" -d '\n' -I{} bash -c 'n="${1%%|*}"; bash -c "${1#*|}" > "$D/$n.txt" 2>&1; echo "$n: salida $? · $(grep -hE "[0-9]+/[0-9]+ (pruebas|perfiles)" "$D/$n.txt" | tr "\n" " ")"; grep "^FAIL" "$D/$n.txt" | cut -c1-500' _ {}
! grep -lq "^FAIL" "$D"/*.txt
