#!/usr/bin/env python3
"""Detecta beats, tempo y secciones de energía de una canción (solo numpy + ffmpeg).

Uso: python3 beats.py cancion.mp3 [-o beats.json] [--bpm-min 60 --bpm-max 180]

Salida JSON:
  tempo_bpm, beat_period, beats[] (s), downbeats[] (cada 4 beats),
  energia[] (RMS 0-1 por segundo), drop (s del mayor salto de energía),
  climax (s del pico sostenido), secciones[] (inicio, fin, nivel: baja/media/alta)
"""
import argparse, json, subprocess, sys
import numpy as np

SR = 22050
HOP = 512


def cargar_audio(path):
    cmd = ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def flujo_espectral(y):
    n_fft = 2048
    win = np.hanning(n_fft).astype(np.float32)
    n = 1 + max(0, (len(y) - n_fft) // HOP)
    frames = np.lib.stride_tricks.as_strided(
        y, shape=(n, n_fft), strides=(y.strides[0] * HOP, y.strides[0]))
    mag = np.abs(np.fft.rfft(frames * win, axis=1))
    mag = np.log1p(100 * mag)
    flux = np.maximum(0, np.diff(mag, axis=0)).sum(axis=1)
    flux = np.concatenate([[0], flux])
    # quitar tendencia local y normalizar
    k = int(SR / HOP * 0.5)
    media = np.convolve(flux, np.ones(k) / k, mode="same")
    env = np.maximum(0, flux - media)
    return env / (env.max() + 1e-9)


def estimar_tempo(env, bpm_min, bpm_max):
    fps = SR / HOP
    ac = np.correlate(env, env, mode="full")[len(env) - 1:]
    lags = np.arange(len(ac))
    bpm = np.where(lags > 0, 60 * fps / np.maximum(lags, 1), 0)
    mask = (bpm >= bpm_min) & (bpm <= bpm_max)
    # preferencia suave alrededor de 120 bpm
    peso = np.exp(-0.5 * (np.log2(np.maximum(bpm, 1) / 120) / 1.0) ** 2)
    score = np.where(mask, ac * peso, 0)
    lag = int(np.argmax(score))
    # interpolación parabólica para tempo fraccional
    if 1 <= lag < len(score) - 1:
        a, b, c = score[lag - 1], score[lag], score[lag + 1]
        den = a - 2 * b + c
        frac = lag + (0.5 * (a - c) / den if den != 0 else 0)
    else:
        frac = lag
    return 60 * fps / frac, lag


def seguir_beats(env, period, tightness=100):
    """Programación dinámica (Ellis 2007)."""
    n = len(env)
    score = env.copy()
    back = np.full(n, -1)
    rango = np.arange(-2 * period, -period // 2 + 1)
    pen = -tightness * (np.log(-rango / period) ** 2)
    for i in range(n):
        prev = i + rango
        ok = prev >= 0
        if not ok.any():
            continue
        cand = score[prev[ok]] + pen[ok]
        j = int(np.argmax(cand))
        score[i] = env[i] + cand[j]
        back[i] = prev[ok][j]
    # último beat: máximo en el último periodo
    i = int(np.argmax(score[-period:])) + n - period
    beats = []
    while i >= 0:
        beats.append(i)
        i = back[i]
    return np.array(beats[::-1])


def afinar_ataque(y, beats, periodo):
    """Ajusta cada beat al ataque real (mayor subida de energía en ventanas de ~6 ms)
    dentro de ±30 % del periodo. Corrige el sesgo del flujo espectral con graves y build-ups."""
    h = 128
    n = len(y) // h
    rms = np.sqrt((y[:n * h].reshape(n, h) ** 2).mean(axis=1))
    rms = np.convolve(rms, np.ones(3) / 3, mode="same")
    subida = np.maximum(0, np.diff(rms, prepend=rms[0]))
    r = int(periodo * 0.3 * SR / h)
    out = []
    for t in beats:
        c = int(t * SR / h)
        a, b = max(0, c - r), min(n, c + r + 1)
        if b - a < 3 or subida[a:b].max() < 1e-4:
            out.append(t)
            continue
        out.append((a + int(np.argmax(subida[a:b]))) * h / SR)
    return out


def energia_por_segundo(y):
    s = len(y) // SR
    rms = np.array([np.sqrt(np.mean(y[i * SR:(i + 1) * SR] ** 2)) for i in range(s)])
    return rms / (rms.max() + 1e-9)


def secciones(e):
    if len(e) < 4:
        return []
    suave = np.convolve(e, np.ones(4) / 4, mode="same")
    t1, t2 = np.quantile(suave, [0.33, 0.66])
    nivel = np.where(suave < t1, "baja", np.where(suave < t2, "media", "alta"))
    out, ini = [], 0
    for i in range(1, len(nivel) + 1):
        if i == len(nivel) or nivel[i] != nivel[ini]:
            if i - ini >= 3 or not out:
                out.append({"inicio": ini, "fin": i, "nivel": str(nivel[ini])})
            else:
                out[-1]["fin"] = i
            ini = i
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("-o", "--out")
    ap.add_argument("--bpm-min", type=float, default=60)
    ap.add_argument("--bpm-max", type=float, default=180)
    a = ap.parse_args()

    y = cargar_audio(a.audio)
    if len(y) < SR * 2:
        sys.exit("Audio demasiado corto")
    env = flujo_espectral(y)
    bpm, period = estimar_tempo(env, a.bpm_min, a.bpm_max)
    bf = seguir_beats(env, period)
    # afinar cada beat al pico de onset más cercano (±1/4 de periodo)
    r = max(1, period // 4)
    bf = np.array([max(0, b - r) + int(np.argmax(env[max(0, b - r):b + r + 1])) for b in bf])
    # el centro de la ventana FFT marca el instante real del golpe
    beats = [float((b * HOP + 1024) / SR) for b in bf]
    beats = [round(t, 3) for t in afinar_ataque(y, beats, period * HOP / SR)]
    # downbeat: fase de 4 con más energía de onset
    fuerza = [env[bf[k::4]].sum() for k in range(4)] if len(bf) >= 8 else [1, 0, 0, 0]
    fase = int(np.argmax(fuerza))
    e = energia_por_segundo(y)
    salto = np.diff(np.convolve(e, np.ones(2) / 2, mode="same")) if len(e) > 2 else np.array([0])
    drop = int(np.argmax(salto)) + 1
    ventana = np.convolve(e, np.ones(4) / 4, mode="same")
    climax = int(np.argmax(ventana))

    res = {
        "archivo": a.audio,
        "duracion": round(len(y) / SR, 2),
        "tempo_bpm": round(bpm, 1),
        "beat_period": round(60 / bpm, 3),
        "beats": beats,
        "downbeats": beats[fase::4],
        "energia": [round(float(x), 2) for x in e],
        "drop": drop,
        "climax": climax,
        "secciones": secciones(e),
    }
    txt = json.dumps(res, ensure_ascii=False, indent=1)
    if a.out:
        open(a.out, "w").write(txt)
        print(f"Tempo {res['tempo_bpm']} bpm | {len(beats)} beats | drop ~{drop}s | clímax ~{climax}s -> {a.out}")
    else:
        print(txt)


if __name__ == "__main__":
    main()
