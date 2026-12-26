# Prompt para continuar

> Continúa FORJA desde el último commit de `claude/awesome-mayer-rurr9a`.
> Lee `docs/fase-4-5/INFORME-TECNICO.md` y `PENDIENTES.md`. No reconstruyas lo que existe.
> Fuente única de la interfaz: `tools/`; genera con `python3 tools/build.py` y no edites los archivos generados.
> Ejecuta `npm test` (incluye `tests/run-fase4.sh`) antes y después.
> Siguiente bloque propuesto: validación con servicios reales en modo de prueba (Stripe, correo, IA) en un
> hosting de ensayo, con las claves puestas por mí en `config.php`; segundo factor para el panel; revisión en
> dispositivos físicos. No despliegues en producción ni cobres.

Para reproducir el checkpoint: `git checkout claude/awesome-mayer-rurr9a && composer install -d forja-app && npm install && npm test`
(necesita PHP 8.1+, Node con Playwright y Chromium, y Python 3).

## Checkpoints (commits de la rama)
| Punto | Commit |
|---|---|
| Antes de la fase 4 (fase 3 final) | `b94ef19` |
| 3C | `9dc733c` |
| 4A | `a7749ef` |
| 4B | `66b5843` |
| 4C | `cf81fed` |
| 5A, 5B y 6A (juntos) | `f82250e` |
