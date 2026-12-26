# Fase 2A · Archivos modificados respecto a la fase 1B (65d26dc)

```
 DEPLOY.md                                 |   2 +-
 docs/ARQUITECTURA.md                      |   9 +-
 forja-app/README.md                       |   2 +
 forja-app/bin/migrar.php                  |  12 +
 forja-app/data/indicaciones-molestia.json |  11 +
 forja-app/migracion-fase2a.sql            |  12 +
 forja-app/public/api/progreso.php         |   9 +
 forja-app/public/app.php                  |   4 +-
 forja-app/public/assets/app.js            | 737 ++++++++++++++++++++++++++++++++++++++++++++++++++++--------
 forja-app/public/assets/style.css         |  39 +++-
 forja-app/public/cuenta.php               |  28 ++-
 forja-app/public/exportar.php             |   1 +
 forja-app/public/sw.js                    |   4 +-
 forja-app/schema.sql                      |  10 +
 forja-app/src/app_body.html               |   1 +
 forja-app/src/consentimiento.php          | 176 ++++++++++++---
 forja-app/src/copias.php                  |   2 +-
 forja-app/src/historial.php               |  70 ++++++
 forja-app/src/layout.php                  |   2 +-
 forja-app/src/progreso.php                |  26 ++-
 package.json                              |   2 +-
 tests/README.md                           |   2 +
 tests/fase1/cliente.js                    |   2 +-
 tests/fase2a/app.js                       | 190 ++++++++++++++++
 tests/fase2a/estatico.js                  |  24 ++
 tests/fase2a/historial.js                 | 107 +++++++++
 tests/fase2a/main.js                      |   5 +
 tests/fase2a/motor.js                     | 193 ++++++++++++++++
 tests/fase2a/salud.js                     | 106 +++++++++
 tests/run-fase1b.sh                       |   2 +-
 tests/run-fase2a.sh                       |   8 +
 tools/build.py                            |  16 ++
 tools/dist/forja.html                     | 730 ++++++++++++++++++++++++++++++++++++++++++++++++++++-------
 tools/ejercicios.json                     | 101 +++++++++
 tools/forja.tpl.html                      | 284 ++++++++++++++++-------
 tools/motor-ui.js                         | 174 ++++++++++++++
 tools/motor.js                            | 274 ++++++++++++++++++++++
 tools/php-sync.js                         |  64 +++++-
 vercel-site/index.html                    | 730 ++++++++++++++++++++++++++++++++++++++++++++++++++++-------
 vercel-site/sw.js                         |   2 +-
 40 files changed, 3758 insertions(+), 415 deletions(-)
```

`app.js`, `app_body.html`, `tools/dist/forja.html`, `vercel-site/index.html` y `data/indicaciones-molestia.json` los genera `tools/build.py`.
