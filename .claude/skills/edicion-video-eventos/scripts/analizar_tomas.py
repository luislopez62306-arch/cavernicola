#!/usr/bin/env python3
"""Revisa tomas: tambaleo (separado del paneo intencional), enfoque, exposición.

Uso: python3 analizar_tomas.py <carpeta_o_clips...> -o <carpeta_salida>

Por clip genera <nombre>_contacto.jpg (6 fotogramas) y una fila en reporte.tsv.
Métricas (resolución de análisis 640 px de ancho, independientes de 4K/1080p):
  tambaleo  = vibración alta frecuencia de la cámara, % del ancho por fotograma
  paneo     = movimiento suave e intencional, % del ancho por fotograma
  peor_seg  = segundo con más tambaleo (para recortar alrededor)
  nitidez   = varianza del Laplaciano (más alto = más nítido; relativo entre clips)
  luz       = luma media 0-255; quemado/negro = % de píxeles recortados
"""
import argparse, json, os, re, subprocess, sys, tempfile
import numpy as np

EXT = (".mp4", ".mov", ".mkv", ".m4v", ".avi", ".mts")
AW = 640  # ancho de análisis


def info(path):
    d = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate:stream_side_data=rotation:format=duration",
         "-of", "json", path], capture_output=True, text=True).stdout)
    s = d["streams"][0]
    w, h = s["width"], s["height"]
    rot = 0
    for sd in s.get("side_data_list", []):
        rot = int(sd.get("rotation", 0) or 0)
    if abs(rot) % 180 == 90:
        w, h = h, w  # como se ve en pantalla
    n, den = s["r_frame_rate"].split("/")
    return w, h, float(n) / float(den or 1), float(d["format"]["duration"])


def movimiento(path, w, h, fps, tmp):
    trf = os.path.join(tmp, "m.trf")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-vf",
                    f"scale={AW}:-2,vidstabdetect=shakiness=8:accuracy=9:result={trf}",
                    "-f", "null", "-"], check=True)
    g = []
    for line in open(trf):
        if not line.startswith("Frame"):
            continue
        lm = re.findall(r"\(LM (-?\d+) (-?\d+) \d+ \d+ \d+ ([\d.]+)", line)
        if len(lm) >= 5:
            a = np.array([[float(x), float(y)] for x, y, _ in lm])
            g.append(np.median(a, axis=0))
        else:
            g.append(g[-1] if g else np.zeros(2))
    if len(g) < 10:
        return None
    g = np.array(g) / AW * 100  # % del ancho
    k = max(3, int(fps / 3) | 1)  # ventana ~1/3 s
    ker = np.ones(k) / k
    suave = np.column_stack([np.convolve(g[:, i], ker, mode="same") for i in range(2)])
    jit = np.linalg.norm(g - suave, axis=1)
    pan = np.linalg.norm(suave, axis=1)
    porseg = [jit[int(i * fps):int((i + 1) * fps)].mean() for i in range(int(len(jit) / fps) or 1)]
    return float(jit.mean()), float(pan.mean()), int(np.argmax(porseg)), [round(float(x), 2) for x in porseg]


def fotogramas(path, dur, w, h, n=6):
    fh = int(round(AW * h / w / 2) * 2)
    out = []
    for i in range(n):
        t = dur * (i + 0.5) / n
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", path, "-frames:v", "1",
                              "-vf", f"scale={AW}:{fh}", "-pix_fmt", "gray", "-f", "rawvideo", "-"],
                             capture_output=True).stdout
        if len(raw) == AW * fh:
            out.append(np.frombuffer(raw, np.uint8).reshape(fh, AW).astype(np.float32))
    return out


def nitidez(fr):
    lap = fr[1:-1, 1:-1] * -4 + fr[:-2, 1:-1] + fr[2:, 1:-1] + fr[1:-1, :-2] + fr[1:-1, 2:]
    return float(lap.var())


def clasificar(t, nit, luz, quem, neg):
    prob = []
    if t >= 0.35: prob.append("tambaleo fuerte")
    elif t >= 0.15: prob.append("tambaleo leve")
    if nit < 40: prob.append("posible desenfoque")
    if luz < 45 or neg > 25: prob.append("oscuro")
    if quem > 12: prob.append("quemado")
    if "tambaleo fuerte" in prob or "posible desenfoque" in prob:
        est = "dudoso/descartar"
    elif "tambaleo leve" in prob:
        est = "estabilizar"
    elif prob:
        est = "revisar"
    else:
        est = "bueno"
    return est, ", ".join(prob) or "-"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("entradas", nargs="+")
    ap.add_argument("-o", "--out", required=True)
    a = ap.parse_args()
    clips = []
    for e in a.entradas:
        if os.path.isdir(e):
            clips += sorted(os.path.join(e, f) for f in os.listdir(e) if f.lower().endswith(EXT))
        else:
            clips.append(e)
    os.makedirs(a.out, exist_ok=True)
    rep = open(os.path.join(a.out, "reporte.tsv"), "w")
    cols = ["clip", "resolucion", "fps", "dur_s", "tambaleo", "paneo", "peor_seg", "nitidez", "luz", "quemado%", "negro%", "estado", "notas"]
    rep.write("\t".join(cols) + "\n")
    print("\t".join(cols))
    detalle = {}
    with tempfile.TemporaryDirectory() as tmp:
        for c in clips:
            nom = os.path.splitext(os.path.basename(c))[0]
            w, h, fps, dur = info(c)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", c, "-vf",
                            f"fps=6/{max(dur,1):.2f},scale=360:-2,tile=3x2", "-frames:v", "1",
                            os.path.join(a.out, f"{nom}_contacto.jpg")])
            m = movimiento(c, w, h, fps, tmp)
            frs = fotogramas(c, dur, w, h)
            nit = float(np.median([nitidez(f) for f in frs])) if frs else 0
            px = np.concatenate([f.ravel() for f in frs]) if frs else np.zeros(1)
            luz, quem, neg = float(px.mean()), float((px > 250).mean() * 100), float((px < 8).mean() * 100)
            t, p, peor, porseg = m if m else (float("nan"), float("nan"), 0, [])
            est, notas = clasificar(t, nit, luz, quem, neg)
            fila = [nom, f"{w}x{h}", f"{fps:.0f}", f"{dur:.1f}", f"{t:.2f}", f"{p:.2f}", str(peor),
                    f"{nit:.0f}", f"{luz:.0f}", f"{quem:.1f}", f"{neg:.1f}", est, notas]
            rep.write("\t".join(fila) + "\n"); rep.flush()
            print("\t".join(fila))
            detalle[nom] = {"tambaleo_por_segundo": porseg}
    json.dump(detalle, open(os.path.join(a.out, "detalle.json"), "w"), indent=1)
    print(f"\nHojas de contacto en {a.out}. Umbrales orientativos: confírmalos mirando las imágenes.")


if __name__ == "__main__":
    main()
