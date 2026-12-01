# Criterios de revisión de tomas

- **Tambaleo:** `analizar_tomas.py` da % del ancho por fotograma. < 0.15 estable; 0.15–0.35 estabilizable; > 0.35 descartar salvo momento clave. `peor_seg` y `detalle.json` dicen qué segundo recortar.
- **Enfoque:** en la hoja de contacto, caras/ojos nítidos en al menos el 80 % del clip. Si el enfoque "respira" o se va al fondo, descarta.
- **Exposición:** rostros ni negros ni quemados. Cielo quemado leve es aceptable; piel quemada no.
- **Composición:** sin dedos en lente, sin cabezas cortadas, horizonte recto (se puede corregir con rotación leve).
- **Audio:** viento fuerte, clipeo o ruido sobre voz = usar música encima o descartar. Discursos/votos: conservar el mejor audio aunque la imagen sea mediocre y cubrir con otras tomas.
- **Duplicados:** de varias tomas del mismo momento, elige la mejor y archiva el resto.
- **Dudas:** muestra el fotograma al usuario y pregunta "¿esta sirve?".
