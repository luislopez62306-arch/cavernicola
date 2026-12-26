# Fase 7 · Reglas y fuentes

## Alimentación
* **Valores:** USDA National Nutrient Database for Standard Reference, Release 28 (2015). Cada alimento conserva su número y su
  descripción original en `tools/alimentos.json`. Son promedios de productos vendidos en Estados Unidos: una marca o receta
  mexicana puede ser distinta. **No** son tablas mexicanas. Lo que no tiene dato queda sin dato, nunca en cero.
* **Crudo y cocido** son registros diferentes, con su etiqueta.
* **Mantenimiento:** ecuación de Mifflin y St Jeor (*Am J Clin Nutr* 1990; 51: 241–247) por un factor de actividad. Se da como
  intervalo de ±10 %, elegido por nosotros para no aparentar exactitud. Solo personas adultas que lo confirman.
* **Mantenimiento según lo anotado:** usa unas 7700 kcal por kilo de peso, una aproximación clásica que no se cumple igual en todas
  las personas.
* La app no propone objetivos. Rechaza menos de 1200 kcal; es un tope de prudencia, no una recomendación.
* No sirve para embarazo, lactancia, menores, enfermedades ni trastornos de la conducta alimentaria: remite a un profesional.

## Descanso
* Son valoraciones de la persona, de 1 a 5. No se combinan en una «puntuación de recuperación».
* Una tendencia necesita 3 días anotados en cada una de las dos semanas, y un cambio de 0,5 h o de 0,7 puntos.
* Aflojar se propone con un día malo; descansar, solo si hubo otro en los tres anteriores. Siempre se confirma.
* Los umbrales son decisiones de diseño prudentes, **no** valores tomados de un estudio.

## Entrenamiento
Siguen vigentes `docs/fase-6b/REGLAS-DEPORTIVAS.md` y sus fuentes. Lo nuevo:
* Aductores y antebrazos cuentan en el volumen, pero no se imponen: solo entran si se priorizan o se añaden.
* Los porcentajes parten del 1RM estimado con series ya hechas. Nunca piden probar el máximo y están apagados por defecto.

## Necesita revisión profesional
Nutricionista: biblioteca, topes y textos. Entrenador titulado: umbrales, porcentajes y propuestas. Abogado: privacidad,
autorizaciones y tratamiento de fotografías.
