# Lo que tienes que hacer tú, en orden

Necesita tus cuentas, tu dinero o a otras personas; la app no puede hacerlo.

1. **Poner el repositorio en privado.** Hoy es público. GitHub → repositorio `cavernicola` → Settings → abajo, *Danger Zone* →
   *Change repository visibility* → *Change to private* → escribir el nombre.
   * No tiene copias (*forks*) de otras personas. Se pierden estrellas y seguidores, si los hay.
   * Lo que alguien haya descargado mientras era público no se puede retirar. Se revisó el historial y no aparecieron claves ni datos reales.
   * Comprueba después que las pruebas automáticas siguen: en privado pueden consumir los minutos de tu plan.
   * Si Hostinger lo descargaba por Git, añade su clave en Settings → Deploy keys, **sin** permiso de escritura.
   * En tu cuenta de GitHub activa la verificación en dos pasos y revisa Settings → Collaborators.
2. **Montar el ensayo** con `INSTALACION-HOSTINGER.md`, parte A, pasos 1 a 10.
3. **Guardar `backup.key` y `fotos.key`** en un gestor de contraseñas y ejecutar `php bin/clave.php confirmar`.
4. **Restaurar una copia** en una base vacía y comprobar que entras y ves la foto.
5. **Probar en un Android y un iPhone** la tabla «Teléfonos» de `PLAN-BETA.md`.
6. **Correo**: SPF, DKIM y los tres mensajes (confirmación, recuperación y alerta).
7. **Contratar las revisiones** de `CHECKLIST-REVISION.md` y rellenar tu nombre legal y contacto en `terminos.php` y `privacidad.php`.
8. **Decidir**: nombre definitivo, país o países, precio, moneda y quién atiende el soporte.
9. **Beta** de 4 semanas con `PLAN-BETA.md`, sin cobros.
10. **IA**, desde la semana 3: clave propia, límite de gasto, tarifas en `config.php` y lectura de una muestra de respuestas.
11. **Stripe en modo prueba**: todos los casos de `docs/fase-1b/PRUEBAS-SERVICIOS-REALES.md`.
12. **Producción**, solo con 1–9 cerrados. Los cobros reales, al final y con un pago pequeño tuyo primero.

Opcional: envía `forja-nutrition-kit.zip`. Nunca llegó; sin él no se puede comparar con el módulo actual.
