# Fase 3 · Auditoría inicial (sobre la 2A final, commit 09c37d3)

| # | Hallazgo | Gravedad | Estado |
|---|----------|----------|--------|
| 1 | `src/ia.php` pedía al modelo tolerar dolor hasta un umbral; textos del método decían lo mismo | Alta (seguridad) | Corregido |
| 2 | El generador determinista añadía un finisher al músculo prioritario aunque la lesión indicada lo afectara | Alta (seguridad) | Corregido |
| 3 | El historial dejaba de admitir sesiones a las 5000 sin avisar; un envío de más de 500 se recortaba en silencio | Alta (pérdida de datos) | Corregido |
| 4 | En el artefacto el historial podía superar el tamaño de un documento | Media | Corregido (se reparte) |
| 5 | Cansancio y agujetas se guardaban sin la autorización de recuperación | Alta (privacidad) | Corregido |
| 6 | Dos dispositivos que editaban lo mismo se pisaban; el historial podía perder las series del otro | Alta (pérdida de datos) | Corregido |
| 7 | Un peso negativo se guardaba como positivo (`-5` → `5`) | Media (datos falsos) | Corregido |
| 8 | Faltaba un cliente HTTP PSR-18 en `composer.json`: el coach de rutinas con IA no podía funcionar y siempre caía en las reglas | Alta (función rota) | Corregido (`guzzlehttp/guzzle`) |
| 9 | No había cuotas de tokens, idempotencia, control de concurrencia ni interruptor de la IA | Alta (coste) | Corregido |

## No recibido
El archivo `forja-paquete-integracion.zip` (PROMPT-MAESTRO.md y Coach Kit) no llegó: no estaba adjunto, ni en el
repositorio, ni apareció en Drive o Gmail. **No se ha integrado ningún código de ese kit ni se ha supuesto su contenido.**
El coach de esta fase es propio; ver `COACH.md` para acoplar el kit cuando se suba. Los bloques 4A y 5A se definen en
ese prompt, así que no se han hecho.
