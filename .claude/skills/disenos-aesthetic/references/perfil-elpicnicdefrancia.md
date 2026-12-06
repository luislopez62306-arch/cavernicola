# Perfil @elpicnicdefrancia: análisis visual para replicarlo

Negocio de renta de picnics, spots para sesiones (Save the Date de XV) y decoración de mesas en Los Mochis, Sinaloa. Estética rosa/coquette con base neutra (blanco, crema, nude).
Hoja de contacto: `perfil-elpicnicdefrancia-feed.jpg` (12 posts, recorte 4:5, 1 = el más reciente).

**Fuente y límites.** Se analizaron los 12 posts más recientes del grid (descarga HD + captions de nov 2026). El script `ig_perfil.js` volvió vacío en este intento (Instagram bloquea sin sesión). Los embeds `/p/<code>/embed/captioned/` solo enlazan al mismo post, así que no hubo forma de llegar a posts más viejos ni a los slides internos de carruseles. 7 de los 12 son **portadas de Reel** (9:16 recortado a 4:5 en el grid). Los HEX se midieron con PIL sobre cada imagen normalizada a 1080×1350 (mediana o percentil de los píxeles del texto o elemento). Llevan ±5 % de error por compresión JPG y fotos que no son planas.

---

## 1. Post por post (lienzo 1080×1350, coordenadas x,y en px)

| # | Formato | Foto | Texto exacto | Posición / tamaño | Letra (equivalente Google Fonts) | Colores HEX | Decoración / emojis |
|---|---|---|---|---|---|---|---|
| 1 | Portada de Reel: **foto + título script centrado** | Plano general: toldo blanco con flecos sobre pasto, mesitas, canasta, teléfono rosa, conejo de peluche | "Save the Date" / "SPOT DESIGN" | Script: x 150–1000, y 600–760 (cap ~150 px, 2 líneas solapadas). Subtítulo en versales: x 300–860, y 780–860, ~60 px, tracking +2 | Script caligráfica tipo *Pinyon Script*/*Great Vibes* + serif de versales tipo *Cormorant SC* / *Cinzel* (light) | Texto #FDFEFC (blanco). Subtítulo #FAEAE1 (blanco rosado). Sin sombra | Ninguna. El texto queda sobre la foto |
| 2 | Portada de Reel: **collage sticker/scrapbook** | Persona (chica con ramo rosa) recortada como sticker con borde blanco irregular | "a princess?" / "Shut up" / ventanas iOS falsas: "Review", "Reminder · Stay curious! · Done", "Accept" | Etiqueta rosa inclinada −6°: x 220–860, y 20–200, texto ~110 px. "Shut up": x 550–900, y 220–330, ~100 px | Etiqueta: sans redondeada gruesa tipo *Fredoka*/*Baloo 2* bold. "Shut up": script fina blanca (*Great Vibes*). UI: *Inter* (SF Pro) | Etiqueta fondo #EECFDC, texto #CA5382. "Shut up" #FDFDFE. Borde sticker #FEFEFE | Estrella con brillo, garabato (doodle) rosa, borde de sticker ~25 px, notificaciones iOS blancas con sombra suave |
| 3 | **Foto sola** (carrusel, sin caption) | Plano medio: mesa de restaurante al anochecer, tulipanes, velas | Ninguno | — | — | Ambiente: madera, rosa palo, ámbar | — |
| 4 | Portada de Reel: **foto + script** | Persona (quinceañera con teléfono rosa y taza, guantes de encaje) | "Save the Date" | x 450–1050, y 880–1020, ~140 px, abajo a la derecha sobre el vestido | Script (*Pinyon Script*) | #FEFEFC | Ninguna |
| 5 | Portada de Reel: **pills tipo chat/iOS** | Grupo de amigas de rosa bajo toldo en la playa, cajas rosas con moño | "El Picnic de Francia" (con logo circular) / "Be My Bridesmaid?" | Pill 1: x 150–900, y 230–330 (alto ~95, radio ~48). Pill 2: x 150–900, y 1020–1110. Texto ~48 px | Sans semibold redondeada (*Nunito* 700 / SF Pro Rounded) | Pills #FFFFFF con opacidad ~90 % y sombra suave. Texto 1 #F77BA5. Texto 2 #B38F6E (café latte) | 🩷💍 arriba a la izquierda (~70 px) |
| 6 | **Polaroids + pills de mensaje** sobre foto de mar al atardecer | Detalle de montaje en la playa (2 fotos) | "Be My Girlfriend" / "She said yes" / "🥂🦋💗" | Script: x 60–1000, y 60–240, ~130 px. Polaroid 1: x 70–590, y 300–890 (borde 25 px, 0°). Polaroid 2: x 380–1000, y 520–1130 (−8°). Pills: x 620–940, y 315–365 y 400–450 | Script con mucho swash (*Pinyon Script*) + sans para pills (*Nunito*) | Script #FCF7C9 (crema amarillo). Polaroid #E8E8E8–#FFFFFF. Pill #FFF3BD, texto #E996AE | 🤍🤍🤍 abajo a la izquierda (~70 px), sombra de polaroid |
| 7 | **Foto + título mixto script+condensada** | Detalle: mesa redonda, rosas rojas, letrero "HOY CELEBRAMOS A LA MUJER QUE AMO" | "Haz especial su cumpleaños" | x 220–800, y 60–330. La "H" en script gigante (~250 px) + resto en serif condensada versales ~90 px, 2 líneas | *Pinyon Script* (inicial) + *Oswald* Light / *Bodoni Moda* condensada | #FEFBF3 | Doodles de línea blanca: corazones (izquierda) y pastel con moño (derecha, ~150 px) |
| 8 | **Foto sola** | Plano general: mesa larga, alcatraces, velas amarillas, vajilla dorada | Ninguno | — | — | Nude, blanco, ámbar | — |
| 9 | **Estampillas (bordes dentados) sobre fondo de rayas** | Detalle de mesa de cumpleaños (2 fotos) | "Birthday" / "TEABLE" (sic, debería decir TABLE) | Estampilla 1: x 50–520, y 80–760 (+3°). Estampilla 2: x 400–1060, y 600–1220 (−5°). "Birthday": x 550–1050, y 260–420, ~150 px. Barra "TEABLE": x 600–1000, y 460–510, texto 30 px, tracking +8 | "B" script gigante + "irthday" en script fina (*Great Vibes*). TEABLE en sans/serif versales espaciada (*Montserrat* 600) | Rayas verticales #EDE6DB / #FCF7F1 (~95 px cada una). Script #F594C1. Barra #BCB0A4, texto #FCF7F1. Borde de estampilla #FFFFFF. Doodle del pastel #F693C1 | Estrellitas rosas #D89CB0 (~30 px), doodle de pastel con moño en línea rosa (x 70–380, y 880–1200) |
| 10 | **Foto sola** | Plano general: toldo con flecos en un jardín con alberca, foquitos | Ninguno | — | — | Blanco, verde, rosa fucsia en los cojines | — |
| 11 | **Foto sola** | Plano general: toldo en la playa al atardecer, mesa baja | Ninguno | — | — | Dorado atardecer, blanco, arena | — |
| 12 | Portada de Reel: **foto + serif editorial** | Detalle: mano sostiene invitación ondulada "Es mi cumple DANYA 15·08·2026" | "styled to celebrate" | x 150–1000, y 0–140, ~110 px, interlineado apretado, cortado arriba (cover 9:16) | Serif alta de contraste, minúsculas (*Playfair Display* / *DM Serif Display*) | #FEFEFE. Tarjeta impresa: texto #AD5E5B / #AC6364, borde rosa, fondo de rayas amarillas | Moño, flor de hibisco, naranja y copa (son de la papelería impresa, no del diseño digital) |

---

## 2. Sistema de diseño deducido

### Paleta real (proporción aproximada sobre el feed)
| Rol | HEX | % del feed |
|---|---|---|
| Blancos de texto y montaje | #FFFFFF / #FEFBF3 / #FDFEFC | 25 % |
| Crema / rayas | #FCF7F1, #EDE6DB, #FCF7C9 | 15 % |
| Nude / taupe (barras, latte) | #BCB0A4, #B38F6E, #D2C5BD | 10 % |
| Rosa palo (fondos de etiqueta) | #EECFDC, #F7CCB4 | 10 % |
| Rosa chicle (texto de acento) | #F77BA5, #F594C1, #E996AE | 8 % |
| Rosa frambuesa (acento fuerte) | #CA5382, #AD5E5B | 4 % |
| Amarillo mantequilla (pill o rayas) | #FFF3BD | 3 % |
| Foto: verdes, arena y atardecer dorado | — | ~25 % |
El negro no aparece nunca como color de diseño, y el rojo solo cuando viene en la foto (rosas).

### Jerarquía tipográfica
1. **Título script** (Pinyon Script / Great Vibes): 110–150 px, blanco o crema, 1 o 2 líneas centradas. Es su firma.
2. **Subtítulo en versales** (Cormorant SC / Cinzel / Oswald light): 50–90 px, tracking +2 a +8, bajo o junto al script.
3. **Pill sans redondeada** (Nunito 700): 40–50 px dentro de una pill blanca o amarilla, al estilo de un chat de iPhone.
4. **Etiqueta sticker** (Fredoka bold): ~110 px, rosa frambuesa sobre rosa palo, girada.
Combinación típica: una script con una versal (o una sans). Nunca más de 2 familias por pieza.

### Márgenes y composición
- Margen lateral de 60–150 px. El texto rara vez llega al borde, salvo en las portadas de Reel cortadas arriba.
- En el grid, el título vive en el tercio superior (y 60–330) o en el centro óptico (y 600–1000). Las fotos de persona dejan la cara libre.
- Los elementos pegados (polaroid, estampilla) se rotan entre −8° y +3°, se solapan un 20–30 % y llevan sombra suave.

### Palabras por post
- Entre 0 y 5 palabras en la imagen (promedio de 2.5). 4 de 12 posts no llevan nada de texto.
- El caption sí es largo: 60–180 palabras.

### Mezcla inglés/español
- Texto en la imagen: 8 de 9 en inglés ("Save the Date", "Be My Bridesmaid?", "Be My Girlfriend", "She said yes", "Birthday", "styled to celebrate", "a princess? Shut up"). El único en español fue "Haz especial su cumpleaños".
- Captions: 100 % en español. Solo usan inglés en conceptos como "date", "Save the Date", "table styling" y en hashtags (#birthday, #birthdaydecor).

### Patrones que se repiten
- Toldo blanco con flecos como protagonista (4 de 12).
- Playa al atardecer (4 de 12) y jardín verde.
- Hora dorada en casi todas las fotos. Los rosas vienen del montaje, no de un filtro.
- Estética de UI de iPhone: pills, notificaciones, burbujas de chat.
- Papelería impresa de la marca (invitación ondulada, letrero) en primer plano.
- Doodles de línea fina: pastel con moño, corazones, estrellitas.

### Qué NO hace nunca
- Fondos de color sólido saturado, degradados, neón o negro.
- Más de 5 palabras en la imagen, listas de precios o párrafos sobre la foto.
- Tipografía bold pesada en mayúsculas sobre la foto (salvo la etiqueta sticker).
- Logo grande: la marca casi no aparece en la imagen (solo en la pill del #5).
- Sombras duras, contornos de texto o efectos 3D.
- Fotos de stock o de producto aislado: siempre es su montaje real, a menudo con persona.

---

## 3. Las 5 recetas más reconocibles (1080×1350)

### R1. "Save the Date" script sobre foto (#1, #4)
```css
.canvas{width:1080px;height:1350px;background:url(foto.jpg) center/cover;position:relative}
.script{position:absolute;left:0;right:0;top:600px;text-align:center;
  font:400 150px/0.9 'Pinyon Script',cursive;color:#FDFEFC;
  text-shadow:0 2px 18px rgba(0,0,0,.18)}
.sub{position:absolute;left:0;right:0;top:790px;text-align:center;
  font:400 60px/1 'Cormorant SC',serif;letter-spacing:4px;color:#FAEAE1}
```
La foto debe tener zona clara o media detrás del texto. Si la foto es de persona, el script va abajo a la derecha (top ~880, right 40, 140 px).

### R2. Pills tipo iPhone (#5)
```css
.pill{position:absolute;left:150px;width:750px;height:95px;border-radius:48px;
  background:rgba(255,255,255,.92);box-shadow:0 6px 20px rgba(120,80,90,.18);
  display:flex;align-items:center;justify-content:center;gap:16px;
  font:700 48px 'Nunito',sans-serif}
.p1{top:230px;color:#F77BA5}   /* con el logo circular de 60 px a la izquierda */
.p2{top:1020px;color:#B38F6E}
.emojis{position:absolute;left:60px;top:40px;font-size:70px} /* 🩷💍 */
```

### R3. Polaroids + burbujas sobre el mar (#6)
```css
.bg{background:url(mar-atardecer.jpg) center/cover}
.title{position:absolute;top:70px;left:60px;right:60px;text-align:center;
  font:400 130px 'Pinyon Script';color:#FCF7C9}
.pola{position:absolute;background:#fff;padding:25px 25px 90px;
  box-shadow:0 12px 30px rgba(0,0,0,.25)}
.pola.a{left:70px;top:300px;width:470px;transform:rotate(0deg)}
.pola.b{left:400px;top:540px;width:560px;transform:rotate(-8deg)}
.bubble{position:absolute;left:620px;height:50px;padding:0 28px;border-radius:25px;
  background:#FFF3BD;color:#E996AE;font:700 30px 'Nunito'}
.b1{top:315px}.b2{top:400px}  /* "She said yes" / "🥂🦋💗" */
.hearts{position:absolute;left:50px;bottom:180px;font-size:70px} /* 🤍🤍🤍 */
```

### R4. Estampillas sobre rayas crema (#9)
```css
.canvas{background:repeating-linear-gradient(90deg,#FCF7F1 0 95px,#EDE6DB 95px 190px)}
.stamp{position:absolute;background:#fff;padding:22px;
  /* borde dentado: mask radial de círculos de r=10 px cada 26 px */
  -webkit-mask:radial-gradient(circle 10px at 13px 13px,#0000 98%,#000) -13px -13px/26px 26px;
  filter:drop-shadow(0 8px 16px rgba(120,90,80,.22))}
.s1{left:50px;top:80px;width:470px;height:680px;transform:rotate(3deg)}
.s2{left:400px;top:600px;width:660px;height:620px;transform:rotate(-5deg)}
.big{position:absolute;left:550px;top:250px;font:400 160px 'Great Vibes';color:#F594C1}
.bar{position:absolute;left:600px;top:460px;width:400px;height:50px;background:#BCB0A4;
  color:#FCF7F1;font:600 30px 'Montserrat';letter-spacing:8px;text-align:center;line-height:50px}
/* + estrellitas #D89CB0 de 30 px y un doodle SVG de pastel con moño, stroke #F693C1 de 4 px */
```

### R5. Collage sticker "a princess? / Shut up" (#2)
```css
.persona{position:absolute;left:90px;top:330px;width:720px;
  filter:drop-shadow(0 0 0 #fff) drop-shadow(12px 0 0 #fff) drop-shadow(-12px 0 0 #fff)
         drop-shadow(0 12px 0 #fff) drop-shadow(0 -12px 0 #fff)} /* PNG sin fondo, borde blanco */
.tag{position:absolute;left:220px;top:30px;padding:10px 40px;background:#EECFDC;
  transform:rotate(-6deg);font:700 110px 'Fredoka';color:#CA5382}
.shut{position:absolute;left:560px;top:220px;font:400 100px 'Great Vibes';color:#fff}
.ios{position:absolute;background:#fff;border-radius:22px;padding:18px 26px;
  box-shadow:0 8px 24px rgba(0,0,0,.15);font:600 26px 'Inter'}
/* "Reminder / Stay curious! / Done" (Done en #3B82F6) a la derecha, top ~800 */
/* + estrella con brillo y garabato rosa a mano en las esquinas */
```

---

## 4. Captions y ganchos

- **Ganchos de apertura**: preguntas de imaginación ("¿Te imaginas celebrar tu cumpleaños con un picnic así? 🎀"), afirmaciones de valor ("Una mesa bonita cambia por completo la experiencia de tu evento", "Una celebración bonita comienza en los detalles ✨"), exclamaciones para XV ("¡El anuncio de tus XV merece un spot especial!") o una ubicación emotiva ("Una date de cumpleaños frente al mar 🌊"). Hay un gancho en inglés en mayúsculas: "✨TABLES MADE FOR MOMENTS".
- **Estructura**: gancho → 1 o 2 párrafos de qué se montó (tonos, flores, toldo) → frase emocional ("no necesitas una gran fiesta…") → lista con emojis (🎀 🌸 ✨ 🍽️ 🤍 📍) → CTA → 5 hashtags.
- **Frases fijas**: "Nosotros nos encargamos de crear el escenario, tú solo disfruta"; "Cuéntanos qué tienes en mente"; "Guarda esta idea / compártela con esa amiga…"; "Envíanos mensaje para conocer nuestros paquetes / pide nuestro catálogo / apartar tu fecha".
- **CTA**: DM o WhatsApp (📲 668 481 5690), "📍 Los Mochis, Sinaloa".
- **Tono**: cálido, aspiracional y cercano. Le habla de tú a la clienta (a veces en femenino: "Nosotras la hacemos realidad"). Usa palabras clave de la marca: "bonito", "especial", "detalles", "inolvidable", "momento".
- **Emojis frecuentes**: ✨ 🎀 💗 🤍 🌸 📩 📍 💌. Pone 1 o 2 por párrafo, nunca en racha.
- **Hashtags** (unos 5, en minúsculas): #picnic #elpicnicdefrancia #picniclosmochis #decoraciondemesalosmochis #birthday, más uno de la ocasión (#pedida, #xv, #savethedate).
- **Ocasiones que vende**: Save the Date de XV, cumpleaños, pedida o propuesta, bridesmaid proposal, dates y aniversarios, decoración de mesa (table styling).
