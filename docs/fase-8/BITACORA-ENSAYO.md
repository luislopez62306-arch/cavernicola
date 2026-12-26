# Bitácora del ensayo en Hostinger (1.0.0-rc1)

Sin contraseñas, claves, correos, nombres de usuario del servidor ni datos de personas.
**Nada se cambia en el servidor sin autorización previa. Anthropic y cobros reales: desactivados.**

## Avance
| # | Paso | Estado | Evidencia |
|---|---|---|---|
| 1 | Repositorio y privacidad | Revisado, **falta ponerlo en privado** | Consulta del 26/12/2026 |
| 2 | Requisitos del alojamiento | Falta saber el plan | |
| 3 | Subdominio de ensayo | Pendiente | |
| 4 | Instalación y MariaDB | Pendiente | |
| 5 | HTTPS, permisos, cifrado y respaldos | Pendiente | |
| 6 | Cuenta administrativa | Pendiente | |
| 7 | Registro cerrado o por invitación | Pendiente (`config.ensayo.example.php` ya trae invitación) | |
| 8 | Verificación de módulos | Pendiente | |
| 9 | Pruebas en teléfonos | Pendiente (tabla en `PLAN-BETA.md`) | |
| 10 | Incidencias | Abierta esta bitácora | |

## Paso 1 · Lo comprobado
* El repositorio es **público**, sin copias (*forks*) ni estrellas, y sin GitHub Pages.
* Guarda también otros proyectos (invitaciones digitales) en otras ramas. No se hallaron en sus archivos enlaces que dependan de que sea público.
* La RC1 está en la rama `claude/awesome-mayer-rurr9a`, no en la rama principal. La instalación usa `forja-app.zip`.
* **No se pudo consultar** desde aquí: colaboradores, claves de despliegue ni *webhooks*. Hay que mirarlos en Settings.

## Incidencias
| Nº | Fecha | Paso | Qué pasó | Gravedad | Solución | Cerrada |
|---|---|---|---|---|---|---|
| 1 | 26/12/2026 | 1 | El repositorio es público | Alta | Ponerlo en privado (lo hace el propietario) | No |
