# Fase 3 · Actualizar y revertir

Nada de esto se ha ejecutado en un hosting real. No se ha desplegado nada.

## Actualizar desde la fase 2A
1. **Copia antes**, con la app actual: exporta la base (phpMyAdmin → Exportar), `php bin/backup.php /home/USUARIO/backups-rir`
   y descarga la carpeta de la app.
2. **Migra antes de subir el código.** Por SSH, desde los archivos nuevos en una carpeta aparte con tu `config.php`:
   `php bin/migrar.php` (se puede repetir). Sin SSH: `migracion-fase3.sql` en phpMyAdmin. Crea `ia_consumo` y las
   tablas `coach_*`.
3. Sube el código, incluidas `data/` y `composer.json`/`composer.lock`. No sobrescribas `config.php` ni borres `var/` ni `claves-rir/`.
4. **Ejecuta `composer install --no-dev`** en la carpeta de la app (hay una dependencia nueva). Sin esto la IA no responde.
5. `config.php` (opcional): opciones `ia_*` y `entrenos_*` de `config.example.php`; sin ellas rigen esos mismos valores.
6. Comprueba: entra, marca una serie, escribe «¿cómo va mi semana?» en el chat y ejecuta `php bin/ia.php estado`.

Hasta que migres, la IA queda apagada (no gasta) y el chat fallará.

## Versiones
Caché `forja-v17`, archivos `?v=20`: los móviles descargan la versión nueva solos.

## Apagar solo la IA
`php bin/ia.php apagar`. El coach sigue con reglas.

## Reversión a la 2A
- **Código:** `git checkout 09c37d3 -- forja-app vercel-site tools tests package.json .github` o sube la copia previa (sin
  pisar `config.php`). Sube `V` en `public/sw.js` (p. ej. `forja-v18`) para que los móviles cambien.
- **Base:** no hace falta tocarla; la 2A ignora las tablas nuevas (`evidencias/reversion.txt`).
- **Al volver atrás:** vuelven los defectos de la auditoría; la 2A no conoce las tablas nuevas, así que sus copias no
  las incluyen y **no puede restaurar copias hechas con la fase 3** (las rechaza sin tocar la base;
  `evidencias/copias-entre-versiones.txt`). La fase 3 sí restaura copias de la 2A. Conserva un export de phpMyAdmin.
