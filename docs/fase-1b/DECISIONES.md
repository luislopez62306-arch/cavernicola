# Fase 1B · Decisiones de diseño

| Tema | Decisión | Por qué |
|---|---|---|
| Cifrado de copias | XChaCha20-Poly1305 (libsodium). La cabecera (versión e id de clave) va autenticada | Detecta cualquier cambio en el archivo |
| Clave | Archivo fuera de la web y fuera de la carpeta de copias. Se crea sola la primera vez y avisa hasta que se confirme que hay copia externa. Si desaparece, no se crea otra | No dejar de hacer copias al actualizar, sin generar claves en silencio |
| Verificación de correo | Sin confirmar se puede usar el plan gratis; no se puede pagar ni usar el coach IA. Cuentas anteriores: estado `previo` (no se dan por verificadas) | Un fallo de envío no deja a nadie fuera |
| Consentimiento de salud | Para medidas corporales y para la molestia del generador del servidor. Sin él, lo guardado se conserva pero no se muestra ni se amplía | No borrar datos sin que la persona lo pida |
| Acceso Pro | Con suscripción de Stripe, siempre tiene fecha de fin | Sin eventos, el acceso caduca solo |
| Cobro atrasado | Gracia de 7 días (configurable), en vez del periodo entero | Cierra el riesgo anotado en la fase 1 |
| Reembolso total / disputa | Suspenden Pro. El reembolso se levanta con un pago posterior; la disputa solo si se gana. Disputa perdida: se cancela la suscripción | Evitar seguir cobrando o dando acceso |
| Suscripción duplicada | Se consulta a Stripe y, si las dos cobran, se cancela la nueva. El reembolso es manual | No mover dinero automáticamente |
| Bloqueo malicioso | Cookie de dispositivo: quien ya entró desde ese navegador no comparte contador con los atacantes | El límite para equipos desconocidos se mantiene |
