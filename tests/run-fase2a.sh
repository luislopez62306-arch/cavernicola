#!/usr/bin/env bash
# Pruebas de la fase 2A: motor (Node puro) y app PHP sobre una copia temporal (mismo arnés que la 1B).
# Uso: bash tests/run-fase2a.sh        SOLO='G|M' para filtrar por prefijo.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/tests/fase2a/motor.js" ]; then SOLO="$SOLO" node "$ROOT/tests/fase2a/motor.js"; fi
if [ -z "$SOLO" ]; then node "$ROOT/tests/fase2a/estatico.js"; fi
MAIN="$ROOT/tests/fase2a/main.js" PORT="${PORT:-8170}" STRIPE_PORT="${STRIPE_PORT:-8172}" bash "$ROOT/tests/run-fase1b.sh"
