# Requisitos del hosting

No se ha probado en Hostinger. Los nombres de los menús pueden variar. **Compruébalo con `php bin/requisitos.php`**: no cambia datos.

| Qué | Mínimo | Dónde |
|---|---|---|
| PHP | 8.1 (probado con 8.3) | hPanel → Configuración de PHP |
| Extensiones | `pdo_mysql`, `mbstring`, `openssl`, `curl`, `zlib` | Igual, pestaña de extensiones |
| Para fotografías | `gd` con JPEG, PNG y WebP; `exif` | Igual. Sin `gd` la app funciona, pero no admite fotos |
| `upload_max_filesize`, `post_max_size` | 16M | Opciones de PHP |
| `memory_limit` | 256M | Una foto de 40 MP necesita unos 200 MB; si no caben, se rechaza con un aviso |
| Base de datos | MariaDB 10.4+ o MySQL 8 (probado con MariaDB 10.11) | Bases de datos |
| Espacio | Hasta 60 MB por persona con fotos, y otro tanto para sus copias | — |
| Tareas programadas | `backup.php` diaria, `vigilar.php` cada hora, `reconciliar.php` cada 6 h | Cron jobs |
| HTTPS | Obligatorio | SSL |

Carpetas que la app crea **junto a** `public_html`: `claves-rir/`, `fotos-rir/` y la que indiques para las copias.

La consola (SSH) puede usar una versión de PHP distinta a la de la web. Mira también el panel de administración → Sistema.

# Entorno de ensayo
1. Crea un **subdominio** (por ejemplo `ensayo.`) con su propia carpeta y su propia base de datos. No reutilices la de producción.
2. Protégelo con contraseña de directorio desde el hosting para que no lo indexe nadie.
3. Sube `forja-app/`, ejecuta `schema.sql` y crea un `config.php` nuevo con otro `app_url`, y con `fotos_dir` y `backup_key_file` propios.
4. Deja vacías las claves de Stripe e IA, o usa las de **modo prueba** (`sk_test_…`).
5. `php bin/requisitos.php` y después la lista de `CHECKLIST-LANZAMIENTO.md`.
6. Usa cuentas inventadas. No copies datos reales al ensayo.

En tu ordenador, con datos ficticios: `composer install -d forja-app && npm install && bash tests/todas.sh /ruta/registros`.
