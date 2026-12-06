#!/usr/bin/env python3
"""Recorta un sujeto como STICKER (borde blanco + sombra) para diseños estilo scrapbook/IG.

Modos:
  outline  El post original ya trae un sticker con borde blanco: se rellena lo que hay dentro del borde.
           python3 sticker.py outline post.jpg salida.png --zona x0,y0,x1,y1
  color    Fondo de color parejo (pared, cielo, papel): se quita por distancia al color del borde de la zona.
           python3 sticker.py color foto.jpg salida.png --zona x0,y0,x1,y1 [--tol 38]
Opciones: --borde 12 (px de borde blanco)  --sombra (agrega sombra suave)  --check (guarda *_check.jpg sobre verde)
Para recortes difíciles (personas sobre fondos cargados) usa Adobe `image_remove_background` o Canva y luego
pasa el PNG por este script con --solo-borde para ponerle el borde de sticker.
"""
import argparse, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

ap = argparse.ArgumentParser()
ap.add_argument('modo', choices=['outline', 'color', 'solo-borde'])
ap.add_argument('entrada'); ap.add_argument('salida')
ap.add_argument('--zona', default=None); ap.add_argument('--tol', type=float, default=38)
ap.add_argument('--borde', type=int, default=12); ap.add_argument('--sombra', action='store_true')
ap.add_argument('--check', action='store_true')
a = ap.parse_args()

img = Image.open(a.entrada).convert('RGBA'); im = np.array(img).astype(int); H, W = im.shape[:2]
x0, y0, x1, y1 = map(int, a.zona.split(',')) if a.zona else (0, 0, W, H)
zona = np.zeros((H, W), bool); zona[y0:y1, x0:x1] = True

if a.modo == 'outline':
    rgb = im[..., :3]
    blanco = (rgb.min(2) > 215) & (rgb.max(2) - rgb.min(2) < 25)
    muro = nd.binary_dilation(blanco & zona, iterations=2)
    lab, _ = nd.label(~muro)
    dentro = (lab != lab[0, 0]) & ~muro & zona
    lab2, n = nd.label(dentro)
    if n == 0: raise SystemExit('No encontré un contorno blanco cerrado en la zona.')
    m = lab2 == (np.argmax(nd.sum(dentro, lab2, range(1, n + 1))) + 1)
elif a.modo == 'color':
    rgb = im[..., :3]; z = rgb[y0:y1, x0:x1]
    bordes = np.concatenate([z[0], z[-1], z[:, 0], z[:, -1]]); ref = np.median(bordes, 0)
    m = (np.sqrt(((rgb - ref) ** 2).sum(2)) > a.tol) & zona
    m = nd.binary_opening(m, iterations=2)
    lab, n = nd.label(m); m = lab == (np.argmax(nd.sum(m, lab, range(1, n + 1))) + 1)
else:
    m = im[..., 3] > 128
m = nd.binary_fill_holes(m)
alpha = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
suj = img.copy(); suj.putalpha(alpha)
# borde blanco irregular (como sticker cortado a mano)
grueso = nd.binary_dilation(m, iterations=a.borde)
ruido = nd.gaussian_filter(np.random.rand(H, W), 3) > 0.5
grueso = grueso | (nd.binary_dilation(m, iterations=a.borde + 3) & ruido)
pad = a.borde + 30
lienzo = Image.new('RGBA', (W + 2 * pad, H + 2 * pad), (0, 0, 0, 0))
if a.sombra:
    sh = Image.new('RGBA', lienzo.size, (60, 25, 35, 0)); s = np.zeros((H + 2 * pad, W + 2 * pad), np.uint8)
    s[pad + 10:pad + 10 + H, pad + 4:pad + 4 + W] = grueso * 90
    sh.putalpha(Image.fromarray(s).filter(ImageFilter.GaussianBlur(10))); lienzo.alpha_composite(sh)
blanco = Image.new('RGBA', (W, H), (255, 255, 255, 255)); blanco.putalpha(Image.fromarray((grueso * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)))
lienzo.alpha_composite(blanco, (pad, pad)); lienzo.alpha_composite(suj, (pad, pad))
lienzo = lienzo.crop(lienzo.getbbox()); lienzo.save(a.salida)
print('ok', a.salida, lienzo.size)
if a.check:
    g = Image.new('RGBA', lienzo.size, (0, 255, 0, 255)); g.alpha_composite(lienzo)
    g.convert('RGB').save(a.salida.rsplit('.', 1)[0] + '_check.jpg')
