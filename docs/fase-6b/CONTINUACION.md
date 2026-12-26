# Prompt para continuar

> Continúa FORJA desde el último commit de `claude/awesome-mayer-rurr9a`. Lee `docs/fase-6b/INFORME-TECNICO.md` y `PENDIENTES.md`.
> Reglas en `tools/reglas.json`, catálogo en `tools/ejercicios.json`, programas en `tools/programas.json`. Genera con
> `python3 tools/build.py` y no edites los archivos generados. Si cambias `generador.js`, cambia igual
> `forja-app/src/motor_rutinas.php`: `tests/fase6b/paridad.js` compara los dos. Después, `node tools/documentar.js`.
> Siguiente paso propuesto: revisión de las reglas por un entrenador titulado y prueba en un hosting de ensayo y en móviles reales.
> No despliegues en producción ni cobres.

Reproducir: `composer install -d forja-app && npm install && npm test`, o más rápido `bash tests/todas.sh /ruta/registros`
(necesita PHP 8.1+, Node con Playwright y Chromium, Python 3).
