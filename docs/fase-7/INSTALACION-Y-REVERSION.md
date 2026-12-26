# Fase 7 · Actualizar y revertir

Nada de esto se ha ejecutado en un hosting real.

## Actualizar desde la 6B
1. **Copia antes**: exporta la base, `php bin/backup.php /home/USUARIO/backups-rir` y descarga la carpeta de la app.
   Guarda esa copia aparte: es la única que la 6B podrá restaurar.
2. **Migra la base antes de subir el código.** Con SSH, sube primero `bin/migrar.php` y ejecuta `php bin/migrar.php`. Sin SSH, pega
   `migracion-fase7.sql` en phpMyAdmin. Solo añade las tablas `registros` y `fotos`; se puede repetir. Desde una versión anterior a
   la 6B, sigue antes las guías de cada fase.
3. Sube el código, incluida `data/`. No sobrescribas `config.php` ni borres `var/`, `claves-rir/` ni `fotos-rir/`. Las librerías no cambian.
4. `php bin/requisitos.php`. Activa `gd` y `exif` si faltan.
5. Opcional en `config.php`: `fotos_dir`, `fotos_max`, `fotos_mb`, `foto_mb`, `nutricion_max`, `descanso_max`.
6. Entra, abre «Más → Alimentación», «Descanso» y «Evolución».

Caché `forja-v21`, archivos `?v=24`: los móviles descargan la versión nueva solos.

## Qué verá quien ya usa la app
* Su plan y sus registros, igual. Los módulos nuevos están apagados hasta que cada persona los autorice.
* La rutina original de seis días tiene finalizadores más cortos y ya no menciona a ningún entrenador. Lo ya registrado no cambia.
* En «Hoy» aparece «Personalizar inicio». Sin tocarlo, el inicio queda como estaba.

## Copias de seguridad
* `backup.php` guarda también las fotos, cifradas, en `<carpeta>/fotos/`. **Descarga la carpeta entera**, no solo el archivo del día.
* Restaurar: `php bin/restore.php archivo.json.gz.enc --reemplazar`. Si las fotos están en otra carpeta, añade `--fotos carpeta`.
* Una foto borrada desaparece de las copias a los 14 días.

## Reversión a la 6B
1. Código: `git checkout 335c9f6 -- forja-app vercel-site tools tests package.json`, borra los archivos marcados `A` en
   `ARCHIVOS-MODIFICADOS.md` o sube tu copia previa sin pisar `config.php`. Sube `V` en `public/sw.js` a `forja-v22`.
2. Base: no la toques. La 6B ignora las tablas nuevas (`evidencias/reversion.txt`).
3. **La 6B no puede restaurar copias hechas con la fase 7**: las rechaza sin tocar nada.
4. Mientras uses la 6B, sus copias **no** incluyen alimentación, descanso ni fotos, y no se pueden ver ni borrar esos datos desde la
   app. Si alguien borra su cuenta, elimina a mano su carpeta de `fotos-rir/` (el número es el de su cuenta).

Punto de partida exacto: etiqueta local `respaldo-antes-fase-7` = commit `335c9f6`.
