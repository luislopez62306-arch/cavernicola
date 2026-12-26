# Fase 2A · Actualizar y revertir

Nada de esto se ha ejecutado en un hosting real. No se ha desplegado nada.

## Actualizar desde la fase 1B
(Desde una versión anterior, haz antes los pasos de `../fase-1b/INSTALACION-Y-REVERSION.md`.)
1. **Copia antes:** exporta la base (phpMyAdmin → Exportar), ejecuta `php bin/backup.php /home/USUARIO/backups-rir`
   y descarga la carpeta actual de la app.
2. **Migra la base antes de subir el código.** Por SSH, desde los archivos nuevos en una carpeta aparte con tu
   `config.php`: `php bin/migrar.php` (se puede repetir). Crea la tabla `entrenos` y termina de borrar los textos que la
   1B dejó en rutinas cuyos datos de salud se habían pedido borrar.
   Sin SSH: `migracion-fase2a.sql` en phpMyAdmin (crea la tabla, pero **no** hace esa limpieza).
3. Sube el código, incluida la carpeta `data/`. No sobrescribas `config.php` ni borres `var/` ni `claves-rir/`.
4. No hay opciones nuevas en `config.php` ni tareas programadas nuevas.
5. Comprueba: entra, marca una serie y mira «Progreso → Historial por ejercicio».

## Compatibilidad
- El registro anterior se ve igual. Sus series pasan al historial (sin fecha) al empezar un bloque o cambiar de rutina.
- Al actualizarse la app, los móviles descargan la versión nueva (caché `forja-v16`, `?v=19`).

## Reversión
- **Código:** `git checkout 65d26dc -- forja-app vercel-site tools tests package.json` o sube la copia previa (sin pisar
  `config.php`). Después sube `V` en `public/sw.js` para que los móviles descarguen los archivos restaurados.
- **Base:** no hace falta tocarla. La tabla `entrenos` puede quedarse; el código 1B la ignora y sus pruebas pasan sobre
  este esquema (`evidencias/09-reversion.txt`).
- **Se pierde o cambia al volver atrás:**
  - El código 1B **no puede restaurar copias hechas con la 2A** (la rechaza sin tocar la base;
    `evidencias/10-copias-entre-versiones.txt`). Conserva un export de phpMyAdmin o restaura con el código 2A.
  - Las copias hechas con el código 1B no incluyen `entrenos`.
  - El historial y las sugerencias dejan de verse (no se borran).
  - Vuelve el defecto de borrado de textos de salud que la 2A corrige.

## Copias
La 2A restaura las copias de la 1B (probado). Una restauración sustituye **todas** las tablas: al restaurar una copia
anterior a la 2A, `entrenos` queda vacía.
