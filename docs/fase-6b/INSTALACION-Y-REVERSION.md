# Fase 6B · Actualizar y revertir

Nada de esto se ha ejecutado en un hosting real. No se ha desplegado nada.

## Migraciones
**No hay.** `schema.sql` y las tablas son las de la fase 4-5. Lo nuevo (perfil, programa, bloque de hasta 12 semanas) se
guarda en las columnas que ya existían. `php bin/migrar.php` no cambia nada si ya estabas en la fase 4-5; si vienes de una
versión anterior, sigue primero `docs/fase-4-5/INSTALACION-Y-REVERSION.md`.

## Actualizar desde la fase 4-5
1. **Copia antes**: exporta la base, `php bin/backup.php /home/USUARIO/backups-rir` y descarga la carpeta de la app.
2. Sube el código, **incluida la carpeta `data/`** (hay archivos nuevos: `reglas.json`, y `ejercicios.json` cambia). No
   sobrescribas `config.php` ni borres `var/` ni `claves-rir/`. Las librerías no cambian.
3. Comprueba: entra, abre «Más → Programas», abre uno y ciérralo; en el servidor, `generador.php` crea una rutina.

Caché `forja-v20`, archivos `?v=23`: los móviles descargan la versión nueva solos.

## Qué verá quien ya usa la app
* Su plan, su semana y sus registros siguen igual. Nada cambia hasta que elija un programa y lo confirme.
* Al adoptar otro programa empieza un bloque nuevo; el historial por ejercicio se conserva.
* Las rutinas que genere desde ahora serán distintas: menos series, sin finalizadores automáticos y con avisos.

## Reversión a la fase 4-5
1. Código: `git checkout 20543e8 -- forja-app vercel-site tools tests package.json`, borra los archivos nuevos (los marcados
   `A` en `ARCHIVOS-MODIFICADOS.md`) o sube tu copia previa sin pisar `config.php`. Sube `V` en `public/sw.js` a `forja-v21`.
2. Base: no hay que tocarla.
3. Efectos, comprobados con una cuenta ficticia (`evidencias/reversion.txt`): la 4-5 abre el programa nuevo y no borra nada,
   pero lo trata como un plan de seis semanas; lo de las semanas 7 a 12 queda guardado sin verse.
4. Las copias de seguridad se restauran en los dos sentidos (`evidencias/copias-entre-versiones.txt`).

Punto de partida exacto: etiqueta local `respaldo-antes-fase-6b` = commit `20543e8`.
