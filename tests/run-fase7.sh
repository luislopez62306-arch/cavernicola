#!/usr/bin/env bash
# Pruebas de la fase 7: reglas y cálculos (Node) y app con cuentas sobre una copia temporal.
# Uso: bash tests/run-fase7.sh        SOLO='W|S1 ' para filtrar por prefijo las de la app.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -z "$SOLO" ]; then node "$ROOT/tests/fase7/unidad.js"; node "$ROOT/tests/fase7/nube.js"; fi
IA_PORT="${IA_PORT:-8393}" MAIN="$ROOT/tests/fase7/main.js" PORT="${PORT:-8390}" STRIPE_PORT="${STRIPE_PORT:-8392}" bash "$ROOT/tests/run-fase1b.sh"
