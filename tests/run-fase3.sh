#!/usr/bin/env bash
# Pruebas de la fase 3: reglas puras (sin servidor) y app PHP sobre una copia temporal (arnés de la 1B).
# Uso: bash tests/run-fase3.sh        SOLO='H|C1' para filtrar por prefijo.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Las pruebas de la IA usan el SDK real; en una copia limpia: composer install -d forja-app
SOLO="$SOLO" node "$ROOT/tests/fase3/unit.js"
IA_PORT="${IA_PORT:-8193}" MAIN="$ROOT/tests/fase3/main.js" PORT="${PORT:-8190}" STRIPE_PORT="${STRIPE_PORT:-8192}" bash "$ROOT/tests/run-fase1b.sh"
