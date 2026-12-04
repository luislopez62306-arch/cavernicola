# Forja como app de tienda (Capacitor)

La PWA ya funciona sin esto: abre la web en el móvil y elige "Añadir a pantalla de inicio".
Usa Capacitor solo si quieres publicar en App Store / Google Play.

## Requisitos
- Node 18+. Android: Android Studio. iPhone: Mac con Xcode.
- Cuenta de Apple Developer (99 USD/año) y/o Google Play (25 USD una vez).
- Cambia `appId` en `capacitor.config.json` por el tuyo.

## Pasos
```bash
cd capacitor
npm init -y
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios @capacitor/local-notifications
npx cap add android   # y/o: npx cap add ios
npx cap sync
npx cap open android  # o: npx cap open ios -> Run / Archive
```
`webDir` apunta a `../vercel-site` (versión sin cuentas, guarda en el dispositivo).
Para la versión con cuentas (PHP) hay que servir la API por HTTPS y apuntar `server.url` a tu dominio.

## Pendiente antes de publicar
- Íconos y capturas de tienda, política de privacidad (ya hay `privacidad.php`).
- Para avisos de descanso con la pantalla apagada usa `@capacitor/local-notifications`.
- Un widget / Live Activity en pantalla de bloqueo requiere código nativo (Swift/Kotlin).
