#!/usr/bin/env bash
# Pruebas de la fase 6B: motor (Node), paridad JS/PHP y app con cuentas sobre una copia temporal.
# Uso: bash tests/run-fase6b.sh        SOLO='W|S1 ' para filtrar por prefijo las de la app.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -z "$SOLO" ]; then node "$ROOT/tests/fase6b/unidad.js"; N="${N:-1500}" node "$ROOT/tests/fase6b/paridad.js"; fi
IA_PORT="${IA_PORT:-8193}" MAIN="$ROOT/tests/fase6b/main.js" PORT="${PORT:-8190}" STRIPE_PORT="${STRIPE_PORT:-8192}" bash "$ROOT/tests/run-fase1b.sh"
