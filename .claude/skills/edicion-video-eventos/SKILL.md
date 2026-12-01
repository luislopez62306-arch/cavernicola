---
name: edicion-video-eventos
description: Edita video profesional de eventos (bodas, XV años, bautizos, graduaciones, cumpleaños, eventos corporativos) como reel/highlight o como edición completa. Úsalo siempre que el usuario mencione editar video de boda, XV, evento, reel, highlight, teaser, cortometraje de evento, revisar o estabilizar tomas, tomas tambaleantes, montaje, corte de clips, música/ritmo o entregables para Instagram/TikTok, aunque no diga "skill". Pregunta primero tipo de evento y formato, y revisa que cada toma sirva (enfoque, tambaleo, exposición, audio) antes de editar.
---

# Edición de video profesional para eventos

Objetivo: entregar un video que emocione y se vea de estudio, sin tomas inservibles. Un reel con una sola toma temblorosa o desenfocada se nota y arruina el conjunto, por eso la revisión de tomas va ANTES de montar.

## Paso 1 — Preguntar (siempre, antes de tocar nada)

Haz estas preguntas en un solo mensaje, cortas y en español:

1. **¿Qué evento es?** (boda, XV, bautizo, graduación, corporativo, otro) y nombres de festejados.
2. **¿Qué quieres?**
   - **Reel / highlight** (30–90 s, vertical 9:16, ritmo rápido con música), o
   - **Teaser** (1–3 min, horizontal, para compartir), o
   - **Edición completa** (por momentos: ceremonia, recepción, baile… 10–60+ min).
3. **Material:** ¿dónde están los clips? ¿Hay audio de discursos/votos que deba conservarse? ¿Música elegida o la sugiero?
4. **Estilo:** romántico/cinematográfico, divertido/dinámico, elegante/clásico. Duración deseada y dónde se publicará.
5. **Referencias:** ¿tienes reels o videos de ejemplo de cómo lo quieres? Si no, propongo el estilo según el evento (ver `references/estilo-profesional.md`).
6. **Imprescindibles:** momentos que sí o sí deben salir (entrada, primer baile, vals, brindis, pastel).

Si el usuario ya respondió algo, no lo repitas. Si falta algo no crítico, propón un valor por defecto y avanza.

## Paso 2 — Revisar TODAS las tomas

Nunca montes material sin revisarlo. Corre:

```bash
python3 scripts/analizar_tomas.py <carpeta_de_clips> -o <carpeta_salida>
```

Genera por clip: resolución/fps/duración, hoja de contacto, tambaleo (separado del paneo intencional), segundo con más tambaleo, nitidez y exposición. Umbrales calibrados: tambaleo < 0.15 estable, 0.15–0.35 estabilizar, > 0.35 dudoso. Tomas de iPhone en trípode o gimbal dan ~0.00–0.07. Si un clip ya viene editado (con texto o cortes), detecta sus cortes con `ffmpeg -vf "select=gt(scene\,0.25),showinfo"` y usa solo los tramos limpios. Mira las hojas de contacto con Read (son imágenes) y clasifica cada clip:

| Estado | Criterio | Acción |
|---|---|---|
| ✅ Bueno | Estable, enfocado, bien expuesto | Usar |
| 🟡 Recuperable | Tambaleo leve/moderado, momento importante | Estabilizar (Paso 3) |
| 🔴 Descartar | Desenfocado, muy oscuro/quemado, tambaleo extremo, ojos cerrados/mala cara | No usar; avisar |
| ❓ Dudoso | No estás seguro | **Preguntar al usuario** mostrando el fotograma |

Reglas de criterio:
- Un momento irrepetible (beso, entrada, votos) vale la pena rescatarlo aunque esté imperfecto; dilo al usuario y deja que decida.
- Una toma de relleno con problemas se descarta sin preguntar; hay alternativas.
- Revisa también audio: viento, clipeo, ruido. Ver `references/revision-tomas.md`.
- Entrega un resumen corto: cuántas buenas / recuperables / descartadas, y lista de dudosas con tu recomendación.

## Paso 3 — Estabilizar lo recuperable

```bash
bash scripts/estabilizar.sh entrada.mp4 salida_estab.mp4 [suave|medio|fuerte]
```

Usa vidstab (dos pasadas) y cae a `deshake` si no está disponible. Estabilizar recorta y amplía ~5–12 %; avisa si baja de la resolución de entrega. Compara antes/después con un fotograma o clip corto y confirma que no haya "efecto gelatina" ni deformación; si la hay, baja la fuerza o descarta. Tomas con tambaleo extremo no se arreglan: no prometas lo contrario.

## Paso 4 — Diseñar el timeline y montar

El estándar de calidad son los reels de `references/referencias-reels.md`. Léelo siempre antes de montar.

1. **Elige la fórmula** según el evento y el objetivo:
   - **A, narrativa clásica:** boda o XV con historia, 50–70 s.
   - **B, showcase:** decoración, salón o XV de producción, 15–40 s, 9:16.
   - **C, bipartita:** emoción + fiesta con beat drop, 50–65 s.

   Dile al usuario cuál propones y por qué.
2. **Entrega el timeline segundo a segundo antes de renderizar.** Para cada bloque indica tiempo, clips elegidos (de los que pasaron la revisión), velocidad, B/N o color, y audio (música o audio real). Si faltan tomas clave para la fórmula (clímax con confeti o chispas, reacción, detalles macro), avísalo y adapta la fórmula.
3. **Primero decide la intensidad con el usuario/referencias: delicado o enérgico.** Las referencias de este usuario (yoyos, Gaby Ramos, Photoray) son **elegantes y delicadas**: cortes limpios de 1–2 s (1–2 beats a ~72 bpm), push-in suave (`empuje` ≤ 0.06), una rampa suave (≈0.85–1.4x, no 4x), B/N editorial, grade suave, música tranquila o balada, sin flashes. El modo enérgico (cortes de medio beat, `flash`, rampas fuertes) es solo para fiesta o beat drop (fórmula C) y solo si el usuario lo pide. Ante la duda, delicado.
4. **No pegues clips enteros uno tras otro: eso es un slideshow, no un reel.** Antes de escribir el timeline, verifica:
   - Los planos duran 0.5–2 beats (`"beats": 0.5` es medio beat), salvo el hero shot y el cierre.
   - Alterna la energía: ráfagas de medios beats → rampa → respiro (B/N o hero de 1.5–2 beats) → otra ráfaga → cierre. Nunca dos bloques seguidos con el mismo ritmo.
   - El título va sobre el último plano antes del fundido, no encima del fundido.
   - Hay al menos 3 macro detalles en los primeros 5 s. Si no hay tomas de detalle y el material es 4K, sácalas con acercamientos de `zoom` 2–3 y `encuadre_x/y` sobre el objeto (pastel, flores, papelería, argollas).
   - Hay al menos una rampa fuerte (3x o más que frena en el detalle).
   - Hay un plano en B/N intencional.
   - El gancho está en el segundo 0.
   - Hay un hero shot con persona.

   Si un clip es largo, úsalo varias veces con distintos `in`, `zoom` y encuadre.
5. **Aplica las reglas de oficio:**
   - B/N solo con intención.
   - Detalles táctiles en los primeros 10 s.
   - 2–4 s de audio real.
   - Speed ramps en los recorridos.
   - Clímax en cámara lenta.
   - Tipografía mínima y logo solo al final.
6. **Si el usuario manda otras referencias,** analízalas con el mismo método: tabla, desglose por segundos y rasgo distintivo. Añádelas a ese archivo.
7. **Color y audio:**
   - Un solo look de color para todo el video, con piel natural.
   - Voces audibles bajo la música (ducking).
   - Audio normalizado: alrededor de -14 LUFS para redes, -16 a -18 LUFS para entregas largas.
8. **Edición completa:** usa bloques cronológicos según `references/formatos.md`, aplicando las mismas reglas de calidad.

**Render (ver `references/timeline.md`):**
1. `python3 scripts/beats.py cancion.mp3 -o beats.json` da el tempo, los beats, el `drop` y el `climax`. Elige `musica_inicio` para que el drop o el clímax caiga donde lo pide la fórmula.
2. Escribe `timeline.json` a partir del timeline aprobado. Usa `beats` en lugar de `dur` para que cada corte caiga exacto en el beat, y `downbeats` para los cortes fuertes.
3. `python3 scripts/render.py timeline.json --preview` genera un preview rápido en 540p. Revísalo con una hoja de contacto (fotogramas) y atiende los AVISOS: cámara lenta entrecortada, clip corto o baja resolución.
4. Con la aprobación del usuario, renderiza sin `--preview` para el máster en 1080p.

El script hace cortes, velocidad, speed ramps por tramos, blanco y negro, reencuadre a vertical, audio real con ducking, título, crédito y normalización a -14 LUFS. Lo que no hace bien (rampas en curva suave, efectos), entrégalo como timeline para CapCut, DaVinci o Premiere, y dilo claramente.

## Paso 5 — Entregar y pulir

Antes de entregar, pasa el checklist de `references/estilo-profesional.md` y la sección "Qué evitar" de `references/referencias-reels.md`.

Muestra un resumen: qué tomas usaste, cuáles descartaste y por qué, qué se estabilizó, duración final y archivos. Pregunta qué ajustar (ritmo, música, momentos). Itera sin rehacer todo.

## Principios

- Sé honesto sobre límites del material; no maquilles un clip malo diciendo que quedó bien.
- Respeta privacidad: no compartas fotos/videos del evento fuera de la sesión.
- Mantén el idioma del usuario (español) y un tono cálido pero breve.
