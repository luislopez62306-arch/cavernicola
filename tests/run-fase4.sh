#!/usr/bin/env bash
# Pruebas de la fase 4-5: app PHP sobre una copia temporal (arnés de la 1B) con la API de Anthropic falsa.
# Uso: bash tests/run-fase4.sh        SOLO='D|N1 ' para filtrar por prefijo.   Capturas: CAPTURAS=carpeta
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IA_PORT="${IA_PORT:-8193}" MAIN="$ROOT/tests/fase4/main.js" PORT="${PORT:-8190}" STRIPE_PORT="${STRIPE_PORT:-8192}" bash "$ROOT/tests/run-fase1b.sh"
