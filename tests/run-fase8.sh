#!/usr/bin/env bash
# Pruebas de la fase 8 (RC1) sobre una copia temporal de la app. Datos ficticios.
# Uso: bash tests/run-fase8.sh        SOLO='FA|SA' para filtrar por prefijo.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -z "$SOLO" ]; then for f in "$ROOT"/tests/fase8/unidad*.js; do [ -f "$f" ] && node "$f"; done; fi
IA_PORT="${IA_PORT:-8433}" MAIN="$ROOT/tests/fase8/main.js" PORT="${PORT:-8430}" STRIPE_PORT="${STRIPE_PORT:-8432}" bash "$ROOT/tests/run-fase1b.sh"
