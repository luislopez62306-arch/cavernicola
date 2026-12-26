# Para continuar

> Continúa FORJA desde el último commit de `claude/awesome-mayer-rurr9a` (1.0.0-rc1). Lee `docs/fase-8/INFORME-AUDITORIA.md` y `PENDIENTES.md`.
> Fuentes en `tools/`; genera con `python3 tools/build.py` y no edites los generados. `coach.js` y `sw.js` sí se editan a mano: al cambiar
> archivos del navegador, sube `V` en los dos `sw.js` y `?v=` en `layout.php`, `app.php` y `sw.js`.
> Reglas que van a la par: `tools/generador.js` y `src/motor_rutinas.php` (`tests/fase6b/paridad.js`); `tools/seguridad.js` y
> `src/texto_seguro.php`; `NUT.resumen` y `src/coach_modulos.php`.
> No añadas funciones: corrige solo lo que salga del ensayo y de la beta, cada fallo con su prueba. No despliegues ni cobres sin autorización.

* Todo: `composer install -d forja-app && npm install && bash tests/todas.sh /ruta/registros`
* Un bloque: `SOLO='^RF' bash tests/run-fase8.sh` · Apache: `bash tests/apache.sh` y `bash tests/apache-rutas.sh`
* ZIP para el hosting: `bash tools/empaquetar.sh /ruta/forja-app.zip` (exige todo confirmado en git)
* Recorrido de todos los botones: `CON=datos IA_PORT=8583 MAIN=$PWD/tests/fase8/recorrido.js bash tests/run-fase1b.sh`
