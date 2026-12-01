#!/usr/bin/env bash
# Uso: analizar_tomas.sh <carpeta_clips> <carpeta_salida>
# Por clip: info, hoja de contacto (6 fotogramas) y score de tambaleo.
set -u
IN="${1:?carpeta de clips}"; OUT="${2:?carpeta de salida}"
command -v ffmpeg >/dev/null || { echo "Falta ffmpeg"; exit 1; }
mkdir -p "$OUT"
REP="$OUT/reporte.tsv"; printf "clip\tresolucion\tfps\tduracion_s\ttambaleo\testado\n" > "$REP"
shopt -s nullglob nocaseglob
for f in "$IN"/*.{mp4,mov,mkv,m4v,avi}; do
  b=$(basename "${f%.*}")
  info=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate:format=duration -of csv=p=0 "$f" | tr '\n' ',')
  w=$(echo "$info" | cut -d, -f1); h=$(echo "$info" | cut -d, -f2)
  fps=$(echo "$info" | cut -d, -f3 | awk -F/ '{printf "%.1f",$1/($2?$2:1)}')
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f" | awk '{printf "%.1f",$1}')
  # hoja de contacto
  ffmpeg -v error -y -i "$f" -vf "fps=6/${dur:-6},scale=320:-1,tile=3x2" -frames:v 1 "$OUT/${b}_contacto.jpg" 2>/dev/null
  # tambaleo: vidstabdetect si existe; si no, diferencia media entre fotogramas
  if ffmpeg -hide_banner -filters 2>/dev/null | grep -q vidstabdetect; then
    ffmpeg -v error -y -i "$f" -vf "vidstabdetect=result=$OUT/${b}.trf" -f null - 2>/dev/null
    score=$(grep -v '^#' "$OUT/${b}.trf" 2>/dev/null | awk '{gsub(/[()]/,""); if ($3 ~ /^-?[0-9.]+$/){s+=sqrt($3*$3+$4*$4);n++}} END{if(n)printf "%.1f",s/n; else print "NA"}')
  else
    score=$(ffmpeg -v info -i "$f" -vf "select='not(mod(n,5))',tblend=all_mode=difference,signalstats" -f null - 2>&1 | awk -F'YAVG:' '/YAVG/{split($2,a," ");s+=a[1];n++} END{if(n)printf "%.1f",s/n; else print "NA"}')
  fi
  est="revisar"
  if [[ "$score" != "NA" ]]; then
    est=$(awk -v s="$score" 'BEGIN{print (s<3)?"bueno":(s<8)?"estabilizar":"dudoso/descartar"}')
  fi
  printf "%s\t%sx%s\t%s\t%s\t%s\t%s\n" "$b" "$w" "$h" "$fps" "$dur" "$score" "$est" | tee -a "$REP"
done
echo "Reporte: $REP | Hojas de contacto: $OUT/*_contacto.jpg"
echo "Los umbrales son orientativos: confirma mirando las hojas de contacto."
