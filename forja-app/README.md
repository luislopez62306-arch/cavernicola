# RIR Hipertrofia · app web

App en PHP + MySQL para Hostinger. Tiene:
- registro e inicio de sesión;
- plan de 6 semanas con registro de cada serie y progreso guardado por usuario;
- generador de rutinas por reglas y coach IA opcional con Claude;
- límite de rutinas al mes para el plan gratis y plan Pro.

## Estructura

| Carpeta / archivo | Qué es |
|---|---|
| `public/` | Lo único que se ve en el navegador: páginas, `api/`, `assets/` |
| `src/` | Lógica: conexión, sesiones, generador, coach IA, plantillas |
| `data/plan.json` | El plan de 6 semanas (mismo formato que la plantilla del skill) |
| `schema.sql` | Tablas de la base de datos (instalación nueva) |
| `bin/` | Migración, copias, restauración y recuperación (solo consola) |
| `var/` | Registros y sesiones (se crea sola; no se publica) |
| `config.example.php` | Plantilla de configuración; la real (`config.php`) no se sube a git |
| `.htaccess` | Envía todo a `public/`, fuerza HTTPS y bloquea el resto |

## Publicar en Hostinger

**La guía completa y al día es `docs/fase-8/INSTALACION-HOSTINGER.md`** (con ensayo, tareas programadas y copias). Lo que sigue es el resumen.

1. **Base de datos.** En hPanel → *Bases de datos → Bases de datos MySQL*, crea una base y un usuario. Abre **phpMyAdmin**, entra a la base, pestaña **SQL**, pega el contenido de `schema.sql` y ejecútalo.
2. **Código desde GitHub.** En hPanel → *Avanzado → Git*:
   - Repositorio: el tuyo en GitHub (si es privado, como se recomienda, agrega la *clave SSH de despliegue* que muestra Hostinger en GitHub → Settings → Deploy keys y usa la URL `git@github.com:...`).
   - Rama: la que tenga la app (por ahora `claude/awesome-mayer-rurr9a`).
   - Directorio: vacío (se instala en `public_html`).
   - La app queda en `https://tudominio.com/forja-app/`. Activa **Auto deployment** para que cada push se publique solo.
3. **Configuración.** En el *Administrador de archivos*, dentro de `public_html/forja-app/`, copia `config.example.php` como `config.php` y llena los datos de la base, tu dominio y el límite gratis.
4. **SSL.** En hPanel → *Seguridad → SSL*, activa el certificado gratis del dominio. El `.htaccess` ya redirige a HTTPS.
5. Abre `https://tudominio.com/forja-app/`, crea una cuenta y prueba.

### Coach IA (opcional)

1. Crea una clave en https://platform.claude.com → API Keys y ponla en `anthropic_api_key` de `config.php`.
2. Instala el SDK oficial: entra por **SSH** (hPanel → *Avanzado → Acceso SSH*) y ejecuta:
   ```bash
   cd public_html/forja-app && composer install --no-dev
   ```
   Vuelve a correrlo si actualizas `composer.json`.
3. El botón **Pedir al coach IA** aparece solo cuando hay clave y SDK instalado. Si la IA falla, la app genera la rutina por reglas y lo avisa.

La misma clave activa el chat del coach (cada persona lo autoriza aparte). Los límites de consumo son las opciones `ia_*`
de `config.php`; `php bin/ia.php apagar` corta la IA al momento. Pon además un límite de gasto en la consola de Anthropic.

El modelo se elige en `config.php` (`anthropic_model`). Mira el precio vigente en la página del proveedor y ponlo en `ia_tarifas`.

## Hacer Pro a un usuario (mientras no hay pagos en línea)

En phpMyAdmin → SQL:
```sql
UPDATE usuarios SET plan = 'pro', pro_hasta = '2027-12-31 23:59:59' WHERE email = 'correo@ejemplo.com';
```

## Seguridad, datos y copias

Actualizar desde una versión anterior: `docs/fase-3/INSTALACION-Y-REVERSION.md`.
Ver `docs/ARQUITECTURA.md` (cómo funciona) y `docs/fase-1/` (auditoría, instalación, reversión).
El historial por ejercicio y las recomendaciones se explican en `docs/fase-2a/MOTOR.md`.

Comandos: `php bin/migrar.php`, `php bin/backup.php [carpeta]`, `php bin/restore.php archivo --reemplazar`, `php bin/recuperar.php correo`.

## Administración y planes
`php bin/admin.php conceder correo` abre el panel (`admin.php`) a esa cuenta. Precio y moneda: `plan_pro_precio`
y `moneda` en `config.php`. Manual: `docs/fase-4-5/MANUAL-ADMINISTRACION.md`; para actualizar desde una versión
anterior, `docs/fase-4-5/INSTALACION-Y-REVERSION.md` (hay que migrar la base antes de subir el código) y después
`docs/fase-6b/INSTALACION-Y-REVERSION.md` (sin migraciones). Reglas de entrenamiento: `docs/fase-6b/REGLAS-DEPORTIVAS.md`.

## App instalable (PWA)
`public/manifest.webmanifest`, `public/sw.js` y `public/assets/icons/` hacen la web instalable (Android: "Instalar app"; iPhone: Compartir → "Añadir a pantalla de inicio"). Requiere HTTPS (Hostinger lo da con SSL gratuito). El service worker nunca guarda `/api/`. Al cambiar estáticos, sube `V` (`forja-vN`) en `sw.js`.
