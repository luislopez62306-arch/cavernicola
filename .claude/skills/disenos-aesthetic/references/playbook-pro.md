# Playbook PRO: de la foto de la clienta al post publicado

El flujo que **sí funcionó** con El Picnic de Francia, tras muchas rondas rechazadas. Síguelo en orden; cada paso tiene un "listo cuando".

## 0. Lo que la clienta rechazó (no repetir)
| Rechazado | Por qué | Lo que sí quería |
|---|---|---|
| Diseños editoriales, de revista o de "agencia" | No se parecían a su feed | Foto protagonista + 1 o 2 detalles nativos de IG |
| Carruseles de ventas con párrafos y precios | Su feed no habla así | 2–6 palabras por imagen; la venta va en el caption |
| Ilustraciones y dibujos como protagonista | "Se ve animado/falso" | Fotos reales de sus eventos |
| Las mismas 4 fotos sin personas en todo | Repetido y frío | **Sus clientas** (con permiso), emoción, momentos |
| Fotos generadas con IA o rehechas por Canva | "Falso" | Solo fotos reales; IA solo si lo pide |
| Paletas inventadas (vichy rojo/azul) | No es su marca | Sus colores: rosa, crema, beige, mantequilla |
| Canva `create-design` a ciegas | Genérico y rehace fotos | HTML con sus fotos y componentes, o Canva con brief §9 de prompt-maestro |

## 1. Material (listo cuando: tienes ≥ 5 fotos nítidas y variadas)
1. `node scripts/ig_perfil.js <usuario> <scratchpad>/ig` → posts HD + captions + logo.
2. Pide fotos y videos originales a la clienta (las portadas de reel salen a 720 px y se ven suaves).
3. Clasifica cada foto: **persona/emoción** · **detalle** (copas, tarjetas, moños) · **plano general**. Una tanda lleva de las tres.
4. Personas: solo clientas de su feed y **con permiso**; si es menor de edad, recuérdale el permiso de los papás.

## 2. Limpieza (listo cuando: ninguna foto tiene texto ajeno)
- Recorta fuera los textos del post original (títulos, pills, letreros). Mide en una rejilla de 100 px antes de recortar.
- Sticker de persona u objeto: `python3 scripts/sticker.py outline|color|solo-borde entrada salida.png --zona x0,y0,x1,y1 --sombra --check` y mira el `_check.jpg` sobre verde.
- Fondos difíciles: Adobe `image_remove_background` (si está conectado) y luego `sticker.py solo-borde` para el borde blanco.
- Fondo derivado: la misma foto con `GaussianBlur(14–18)` queda coherente sin inventar nada.

## 3. Formato (listo cuando: elegiste 1 formato de SU feed + 1 gancho)
| Formato de su feed | Cuándo usarlo | Componentes (`templates/componentes-ig.html`) |
|---|---|---|
| **Scrapbook "a princess?"** | Una persona protagonista | `.marco` + `.sticker` + `.gl` + script + `.notif` ×2 + estrella |
| **Polaroids + burbujas** ("Be My Girlfriend") | Historia de dos momentos, sí/no, propuesta | fondo blur + `.pola` ×1–2 + `.bub` ×2 + 🤍🤍🤍 |
| **Pills con logo** ("Be My Bridesmaid?") | Grupo o montaje completo | foto completa + `.pill` arriba (logo) + `.pill` abajo (pregunta) + 2 emojis |
| **Rayas + estampillas** ("Birthday Table") | Dos fotos de mesa/detalle | `.rayas` + `.stamp` ×2 + `.inicial` + `.lbl` + `#pastel` + `.star` |
| **Serif + destello** ("styled to celebrate") | Detalle elegante | foto completa + `.sombra-top/bot` + `.t-serif` con ✦ (+ `.notif` opcional) |
| **Mayúsculas altas** ("Haz especial…") | Mensaje emotivo | foto + `.t-cond` con `.ini` + corazones y pastel en blanco |
Gancho: corto, en su mezcla de inglés y español ("birthday girl? obviously", "the bridesmaids said yes", "¿Bueno?").

## 4. Composición (listo cuando: la cara y el título se leen en 1 segundo)
- La cara/objeto principal lleva `data-protect="cara"`; ningún texto encima.
- El título vive en la zona libre (cielo, pared, mantel) con sombra **solo** detrás del texto.
- Algo se sale del marco (sticker, polaroid, notificación) → se siente hecho a mano.
- Rotaciones pequeñas (±2–8°), nunca todo derecho.
- Máximo: 1 script + 1 serif/sans + 1 de interfaz (Inter/Poppins).

## 5. QA automático + revisión visual (listo cuando: 0 errores)
```
node scripts/qa.js pieza.html .s 40
node scripts/render.js pieza.html posts/nombre 1080 1350 N .s
```
`qa.js` detecta textos cortados o pegados al borde, encimados, tapando `data-protect`, fuentes que no cargaron, letra < 22 px y fotos ampliadas > 1.6×. Después **mira cada PNG** a tamaño real: los scripts decorativos encimados a propósito se revisan a ojo.

## 6. Rúbrica (prompt-maestro §6) y entrega
Promedio ≥ 8 o se rehace. Entrega por pieza:
- PNG 1080×1350 (y 1080×1920 si es reel o story).
- Caption con gancho, escena, CTA de compartir y CTA de WhatsApp o DM.
- Hashtags de nicho + ciudad y alt text.
- Qué confirmar: permisos, nombres y fechas visibles, resolución.
Enseña varias piezas juntas, numeradas, y pregunta "¿cuál y qué le cambio?".
