# Pruebas

```bash
npm i && npm i --no-save playwright && npx playwright install chromium
npm test                 # estático (+ accesibilidad axe) y PHP con SQLite temporal
python3 tools/build.py   # regenera vercel-site/index.html y forja-app/public/assets/app.js
```
- `e2e-static.js`: plan fijo, ejercicios, persistencia, temporizador, PWA, 390 px, axe WCAG AA.
- `run-php.sh` + `e2e-php.js`: registro, sesión, guardado en servidor, exportar datos, backup, borrar cuenta.
  Crea y borra su propio `forja-app/config.php`; si ya tienes uno, muévelo antes.
