#!/usr/bin/env python3
"""Arma un reel desde un timeline JSON con ffmpeg.

Uso: python3 render.py timeline.json [--preview]
  --preview: 540p y encode rápido para revisar el corte antes del máster.

Timeline (ver references/timeline.md para todos los campos):
{
  "salida": "reel.mp4",
  "formato": "9:16" | "16:9" | "4:5",
  "fps": 30,
  "musica": "cancion.mp3", "musica_inicio": 0,
  "beats": "beats.json",            # opcional: activa cortes al beat
  "ducking": 0.2,                   # volumen de la música bajo audio real
  "lufs": -14,
  "titulo": {"texto": "Juliana + Jonathan", "inicio": 2, "dur": 2.5},
  "credito": "@MIESTUDIO",
  "fundido_final": 1.5,
  "segmentos": [
    {"clip": "a.mp4", "in": 3.2, "beats": 4},            # dura 4 beats
    {"clip": "b.mp4", "in": 0, "dur": 1.5, "bn": true},   # blanco y negro
    {"clip": "c.mp4", "in": 10, "dur": 3, "vel": 0.4},    # cámara lenta
    {"clip": "d.mp4", "in": 2, "rampa": [[0.8, 3], [1.2, 0.4]]},  # speed ramp
    {"clip": "e.mp4", "in": 5, "dur": 3, "audio_real": true},     # votos
    {"clip": "f.mp4", "in": 0, "dur": 2, "encuadre_x": 0.3}       # reencuadre
  ]
}
"""
import argparse, json, os, shutil, subprocess, sys, tempfile

RES = {"9:16": (1080, 1920), "16:9": (1920, 1080), "4:5": (1080, 1350), "1:1": (1080, 1080)}
FUENTES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    "/System/Library/Fonts/Supplemental/Georgia.ttf",
    "C:/Windows/Fonts/georgia.ttf",
]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("ffmpeg falló:\n" + " ".join(cmd) + "\n" + r.stderr[-2000:])
    return r.stdout


def probe(path):
    out = run(["ffprobe", "-v", "error", "-show_entries",
               "stream=codec_type,width,height,r_frame_rate:stream_side_data=rotation:format=duration",
               "-of", "json", path])
    d = json.loads(out)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    if not v:
        sys.exit(f"{path} no tiene video")
    n, den = v["r_frame_rate"].split("/")
    w, h = int(v["width"]), int(v["height"])
    rot = next((int(sd.get("rotation", 0) or 0) for sd in v.get("side_data_list", [])), 0)
    if abs(rot) % 180 == 90:  # iPhone vertical: ffmpeg la gira al decodificar
        w, h = h, w
    return {"w": w, "h": h,
            "fps": float(n) / float(den or 1),
            "audio": any(s["codec_type"] == "audio" for s in d["streams"]),
            "dur": float(d["format"]["duration"])}


def atempo_chain(v):
    # atempo admite 0.5–2; encadenar para otros valores
    parts = []
    while v < 0.5:
        parts.append("atempo=0.5"); v /= 0.5
    while v > 2:
        parts.append("atempo=2"); v /= 2
    parts.append(f"atempo={v:.4f}")
    return ",".join(parts)


def filtro_video(seg, info, W, H, fps, vel):
    f = []
    if vel != 1:
        f.append(f"setpts=PTS/{vel}")
        if vel < 1 and seg.get("interpolar"):
            f.append(f"minterpolate=fps={fps}:mi_mode=mci")
    # reencuadre: recorta al aspecto destino, posición horizontal/vertical 0-1
    ex, ey = seg.get("encuadre_x", 0.5), seg.get("encuadre_y", 0.5)
    zoom = seg.get("zoom", 1.0)
    f.append(
        f"crop='min(iw,ih*{W}/{H})/{zoom}':'min(ih,iw*{H}/{W})/{zoom}':"
        f"'(iw-ow)*{ex}':'(ih-oh)*{ey}'")
    f.append(f"scale={W}:{H}:flags=lanczos,setsar=1")
    emp = seg.get("empuje")
    if emp:  # push-in suave: crece hasta +emp (ej. 0.15 = 15 %) durante el plano
        D = max(0.2, seg.get("_dur", seg.get("dur", 1.0)))
        f.append(f"scale=w='trunc({W}*(1+{emp}*min(t,{D})/{D})/2)*2':h=-2:eval=frame:flags=bilinear,crop={W}:{H}")
    if seg.get("bn"):
        f.append("hue=s=0,eq=contrast=1.15:brightness=-0.02")
    if seg.get("flash"):
        f.append("fade=t=in:st=0:d=0.12:color=white")
    if seg.get("color"):
        f.append(seg["color"])  # filtro ffmpeg libre, ej. "eq=saturation=1.1"
    f.append(f"fps={fps},format=yuv420p")
    return ",".join(f)


def render_pieza(seg, info, src_in, src_dur, vel, W, H, fps, out, enc):
    vf = filtro_video(seg, info, W, H, fps, vel)
    out_dur = src_dur / vel
    cmd = ["ffmpeg", "-v", "error", "-y", "-ss", f"{src_in:.3f}", "-t", f"{src_dur:.3f}",
           "-i", seg["clip"]]
    usa_audio = seg.get("audio_real") and info["audio"]
    if not usa_audio:
        cmd += ["-f", "lavfi", "-t", f"{out_dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
    cmd += ["-vf", vf]
    if usa_audio:
        af = "aresample=48000,aformat=channel_layouts=stereo"
        if vel != 1:
            af = atempo_chain(vel) + "," + af
        cmd += ["-af", af, "-map", "0:v:0", "-map", "0:a:0"]
    else:
        cmd += ["-map", "0:v:0", "-map", "1:a"]
    cmd += ["-t", f"{out_dur:.3f}"] + enc + ["-c:a", "pcm_s16le", out]
    run(cmd)
    return out_dur


def duraciones_al_beat(segs, beats, offset):
    """Convierte 'beats': n (admite 0.5, 1.5…) en duraciones que caen exactas en la rejilla de medios beats."""
    bs = [b - offset for b in beats if b - offset >= 0]
    grid = []
    for a0, b0 in zip(bs, bs[1:]):
        grid += [a0, (a0 + b0) / 2]
    grid.append(bs[-1])
    t, idx = 0.0, 0
    for s in segs:
        if "beats" in s:
            while idx < len(grid) - 1 and grid[idx] < t - 0.05:
                idx += 1
            fin = idx + max(1, int(round(float(s["beats"]) * 2)))
            if fin < len(grid):
                s["_dur"] = max(0.15, grid[fin] - t)
                idx = fin
            else:
                periodo = (bs[-1] - bs[0]) / max(1, len(bs) - 1)
                s["_dur"] = float(s["beats"]) * periodo
        t += s.get("_dur", s.get("dur", 0)) if "rampa" not in s else sum(d / v for d, v in s["rampa"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("timeline")
    ap.add_argument("--preview", action="store_true")
    a = ap.parse_args()
    base = os.path.dirname(os.path.abspath(a.timeline))
    tl = json.load(open(a.timeline))
    os.chdir(base)

    W, H = RES[tl.get("formato", "9:16")]
    if a.preview:
        W, H = W // 2, H // 2
    fps = tl.get("fps", 30)
    enc = (["-c:v", "libx264", "-preset", "ultrafast", "-crf", "26"] if a.preview
           else ["-c:v", "libx264", "-preset", "medium", "-crf", "16"])
    segs = tl["segmentos"]
    avisos = []

    if tl.get("beats"):
        bj = json.load(open(tl["beats"]))
        duraciones_al_beat(segs, bj["beats"], tl.get("musica_inicio", 0))

    tmp = tempfile.mkdtemp(prefix="reel_")
    piezas, t, zonas_audio = [], 0.0, []
    try:
        for i, s in enumerate(segs):
            info = probe(s["clip"])
            plan = []  # (src_in, src_dur, vel)
            if "rampa" in s:
                pos = s.get("in", 0)
                for d, v in s["rampa"]:
                    plan.append((pos, d, v)); pos += d
            else:
                vel = s.get("vel", 1.0)
                out_d = s.get("_dur", s.get("dur"))
                if out_d is None:
                    sys.exit(f"Segmento {i+1}: falta 'dur', 'beats' o 'rampa'")
                plan.append((s.get("in", 0), out_d * vel, vel))
            for (si, sd, v) in plan:
                if si + sd > info["dur"] + 0.05:
                    avisos.append(f"Seg {i+1}: pide hasta {si+sd:.1f}s pero {s['clip']} dura {info['dur']:.1f}s")
                    sd = max(0.1, info["dur"] - si)
                if v < 1 and info["fps"] * v < 23.9 and not s.get("interpolar"):
                    avisos.append(f"Seg {i+1}: cámara lenta {v}x sobre {info['fps']:.0f} fps -> se verá entrecortada (graba a 60/120 fps o usa 'interpolar')")
                if info["w"] < W * 0.9 and info["h"] < H * 0.9:
                    avisos.append(f"Seg {i+1}: {s['clip']} es {info['w']}x{info['h']}, menor que la salida")
                out = os.path.join(tmp, f"p{len(piezas):03d}.mov")
                d = render_pieza(s, info, si, sd, v, W, H, fps, out, enc)
                if s.get("audio_real"):
                    zonas_audio.append((t, t + d))
                piezas.append(out); t += d
            print(f"  [{i+1}/{len(segs)}] {os.path.basename(s['clip'])} -> {t:6.2f}s")

        lista = os.path.join(tmp, "lista.txt")
        open(lista, "w").write("".join(f"file '{p}'\n" for p in piezas))
        montaje = os.path.join(tmp, "montaje.mov")
        run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lista,
             "-c", "copy", montaje])
        total = t

        # ---- video final: título, crédito, fundidos
        vf = []
        fuente = next((f for f in FUENTES if os.path.exists(f)), None)
        esc = lambda x: x.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\u2019")
        fs = int(H * (0.045 if H > W else 0.06))
        if tl.get("titulo") and fuente:
            ti = tl["titulo"]
            ini, fin = ti.get("inicio", 1), ti.get("inicio", 1) + ti.get("dur", 2.5)
            # que el título quepa en el 80 % del ancho (serif ≈ 0.55 em por carácter)
            fst = min(fs, int(W * 0.8 / (0.55 * max(1, len(ti["texto"])))))
            vf.append(
                f"drawtext=fontfile={fuente}:text='{esc(ti['texto'])}':fontsize={fst}:fontcolor=white:"
                f"x=(w-text_w)/2:y=(h-text_h)/2:shadowcolor=black@0.4:shadowx=2:shadowy=2:"
                f"alpha='if(lt(t,{ini}),0,if(lt(t,{ini}+0.5),(t-{ini})/0.5,if(lt(t,{fin}-0.5),1,if(lt(t,{fin}),({fin}-t)/0.5,0))))'")
        ff = tl.get("fundido_final", 1.5)
        if tl.get("credito") and fuente:
            # crédito espaciado sobre negro al final
            # cola negra de 2.5 s después del contenido
            cr = " ".join(tl["credito"].upper())
            ci = total
            vf.insert(0, "tpad=stop_mode=add:stop_duration=2.5:color=black")
            vf.append(f"fade=t=out:st={max(0, ci-0.6):.2f}:d=0.6")
            total += 2.5
            vf.append(
                f"drawtext=fontfile={fuente}:text='{esc(cr)}':fontsize={int(fs*0.55)}:fontcolor=white:"
                f"x=(w-text_w)/2:y=(h-text_h)/2:enable='gte(t,{ci:.2f})':"
                f"alpha='min(1,(t-{ci:.2f})/0.6)'")
        elif ff:
            vf.append(f"fade=t=out:st={max(0,total-ff):.2f}:d={ff}")
        if tl.get("grade"):
            vf.insert(0, tl["grade"])
        vf.append("fade=t=in:st=0:d=0.3")

        # ---- audio: música con ducking bajo audio real + normalización
        salida = tl.get("salida", "reel.mp4")
        cmd = ["ffmpeg", "-v", "error", "-y", "-i", montaje]
        if tl.get("musica"):
            cmd += ["-ss", str(tl.get("musica_inicio", 0)), "-i", tl["musica"]]
            duck = tl.get("ducking", 0.2)
            cond = "+".join(f"between(t,{a0-0.3:.2f},{b0+0.3:.2f})" for a0, b0 in zonas_audio) or "0"
            fa = (f"[1:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,aresample=48000,"
                  f"volume='if({cond},{duck},1)':eval=frame,"
                  f"afade=t=out:st={max(0,total-ff):.2f}:d={ff}[m];"
                  f"[0:a]apad,volume=1.4[r];[m][r]amix=inputs=2:normalize=0:duration=first,"
                  f"loudnorm=I={tl.get('lufs',-14)}:TP=-1.5:LRA=11[a]")
        else:
            fa = f"[0:a]apad,loudnorm=I={tl.get('lufs',-14)}:TP=-1.5:LRA=11[a]"
        cmd += ["-filter_complex", f"[0:v]{','.join(vf)}[v];{fa}",
                "-map", "[v]", "-map", "[a]", "-t", f"{total:.3f}"] + enc + \
               ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", salida]
        run(cmd)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print(f"Listo: {os.path.join(base, salida)}  ({total:.1f}s, {W}x{H}{', PREVIEW' if a.preview else ''})")
    for w in avisos:
        print("AVISO:", w)


if __name__ == "__main__":
    main()
