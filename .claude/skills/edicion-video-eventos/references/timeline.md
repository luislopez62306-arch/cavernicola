# Timeline JSON para `scripts/render.py`

Flujo: `beats.py` (música) → escribir timeline → `render.py --preview` (revisar) → `render.py` (máster).

```bash
python3 scripts/beats.py cancion.mp3 -o beats.json
python3 scripts/render.py timeline.json --preview   # 540p rápido
python3 scripts/render.py timeline.json             # máster 1080p
```

## beats.json (lo genera beats.py)
- `tempo_bpm`, `beat_period`, `beats[]`, `downbeats[]` (cada 4 beats: el "1" del compás, ideal para cortes fuertes)
- `energia[]` por segundo (0–1), `secciones[]` (baja/media/alta)
- `drop`: segundo del mayor salto de energía → aquí va el **beat drop** (fórmula C) o el arranque del montaje rápido (fórmula A)
- `climax`: segundo de mayor energía sostenida → aquí va el **clímax** en cámara lenta (confeti, chispas)
- Elige `musica_inicio` para que el drop/clímax caiga donde lo pide la fórmula.

## Campos globales
| Campo | Default | Nota |
|---|---|---|
| `salida` | reel.mp4 | |
| `formato` | 9:16 | `9:16` 1080×1920, `16:9` 1920×1080 (también para "rotado"), `4:5`, `1:1` |
| `fps` | 30 | |
| `musica`, `musica_inicio` | — | inicio en segundos dentro de la canción |
| `beats` | — | ruta a beats.json; activa segmentos con `beats` |
| `ducking` | 0.2 | volumen de la música bajo segmentos con audio real |
| `lufs` | -14 | -14 redes; -16 entregas largas |
| `titulo` | — | `{"texto":"Juliana + Jonathan","inicio":2,"dur":2.5}` serif fina, centrado, con fundido |
| `credito` | — | se agrega una cola negra de 2.5 s con el texto espaciado |
| `grade` | — | filtro ffmpeg global de color, ej. `"eq=contrast=1.08:saturation=1.12,colorbalance=rs=0.03:bs=-0.03"` (cálido) |
| `fundido_final` | 1.5 | fundido de música al final |

## Campos por segmento
| Campo | Uso |
|---|---|
| `clip`, `in` | archivo y segundo de entrada |
| `dur` **o** `beats` **o** `rampa` | duración en segundos, en beats (admite 0.5, 1, 1.5…; corta exacto a la rejilla de medios beats) o speed ramp |
| `vel` | 0.4 = cámara lenta, 2 = rápido. Avisa si el clip no tiene fps suficientes |
| `interpolar` | true = crea fotogramas intermedios para la cámara lenta (lento de procesar, puede deformar) |
| `rampa` | `[[seg_fuente, vel], ...]`, ej. `[[0.8,3],[1.2,0.4]]` = acelera y luego frena en el detalle |
| `bn` | blanco y negro con contraste editorial |
| `color` | filtro ffmpeg libre, ej. `"eq=saturation=1.1:gamma=0.97"` |
| `encuadre_x`, `encuadre_y` | 0–1, posición del recorte al pasar de 16:9 a 9:16 (0 = izquierda). Pon la cara en el centro |
| `zoom` | 1.1 = acercar 10 % (también disimula bordes de estabilización) |
| `empuje` | 0.12 = push-in suave (+12 % de zoom durante el plano). Da vida a planos estáticos y a los macros |
| `flash` | true = destello blanco de 0.12 s al entrar. Úsalo en el golpe fuerte (drop, cambio de bloque), no en todos |
| `audio_real` | conserva el audio del clip (votos, aplausos) y baja la música |

## Ejemplo: fórmula B (XV showcase, ~20 s, 9:16)
```json
{"salida":"rebe_reel.mp4","formato":"9:16","musica":"cuerdas.mp3","musica_inicio":12,"beats":"beats.json",
 "titulo":{"texto":"REBE","inicio":0.6,"dur":2},"credito":"@yoyos.eventos",
 "segmentos":[
  {"clip":"techo.mp4","in":2,"rampa":[[1.5,3],[1,0.5]]},
  {"clip":"plato_macro.mp4","in":0,"beats":2},
  {"clip":"tarjeta_nombre.mp4","in":1,"beats":2},
  {"clip":"letras_rebe.mp4","in":0,"beats":2,"encuadre_x":0.4},
  {"clip":"mano_copa.mp4","in":3,"beats":2},
  {"clip":"reaccion.mp4","in":4,"beats":8,"vel":0.5,"audio_real":true},
  {"clip":"salon_general.mp4","in":0,"rampa":[[2,4],[0.8,0.6]]}
 ]}
```

## Límites (dilo al usuario)
- Las rampas son escalonadas por tramos, no curvas suaves; para rampas finas usa el timeline en CapCut/DaVinci.
- No hay transiciones decorativas; a propósito: los reels de referencia usan cortes secos y cortes en movimiento.
- Humo, chispas o efectos de partículas deben venir grabados; no se generan.
