# Pruebas

```bash
npm i && npm i --no-save playwright && npx playwright install chromium
npm test                 # estático (+ accesibilidad axe) y PHP con SQLite temporal
python3 tools/build.py   # regenera vercel-site/index.html y forja-app/public/assets/app.js
```
- `e2e-static.js`: plan fijo, ejercicios, persistencia, temporizador, PWA, 390 px, axe WCAG AA.
- `run-php.sh` + `e2e-php.js`: registro, sesión, guardado en servidor, exportar datos, backup, borrar cuenta.
  Crea y borra su propio `forja-app/config.php`; si ya tienes uno, muévelo antes.
- `run-fase1.sh` (`tests/fase1/`): seguridad, integridad y sincronización entre dispositivos.
- `run-fase2a.sh` (`tests/fase2a/`): motor (Node), borrado de datos de salud, historial en el servidor, interfaz y
  versión estática. `SOLO='A|M1' bash tests/run-fase2a.sh` filtra por prefijo.
- `run-fase1b.sh` (`tests/fase1b/`): copias cifradas, verificación, consentimiento, pagos, recuperación, alertas, bloqueos,
  aislamiento, salida y probador de servicios. Usa un Stripe falso local y correo capturado en un archivo.
  `SOLO='S|R1' bash tests/run-fase1b.sh` filtra por prefijo.
