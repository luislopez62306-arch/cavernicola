#!/usr/bin/env bash
# Uso: estabilizar.sh entrada salida [suave|medio|fuerte]
set -eu
IN="${1:?entrada}"; OUT="${2:?salida}"; NIV="${3:-medio}"
case "$NIV" in suave) SM=10;; fuerte) SM=45;; *) SM=25;; esac
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
if ffmpeg -hide_banner -filters 2>/dev/null | grep -q vidstabtransform; then
  ffmpeg -v error -y -i "$IN" -vf "vidstabdetect=shakiness=7:accuracy=15:result=$T/t.trf" -f null -
  ffmpeg -v error -y -i "$IN" -vf "vidstabtransform=input=$T/t.trf:smoothing=$SM:zoom=3:optzoom=1,unsharp=5:5:0.6" \
    -c:v libx264 -crf 16 -preset slow -c:a copy "$OUT"
else
  echo "vidstab no disponible: usando deshake (resultado más limitado)"
  ffmpeg -v error -y -i "$IN" -vf "deshake=rx=32:ry=32" -c:v libx264 -crf 16 -preset slow -c:a copy "$OUT"
fi
echo "Listo: $OUT (compara antes/después; revisa deformación y recorte)"
