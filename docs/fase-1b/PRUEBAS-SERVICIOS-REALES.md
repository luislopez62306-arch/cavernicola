# Pruebas con servicios reales (pendientes)

Nada de esto se ha ejecutado contra los servicios reales: en la fase 1B solo se probó contra dobles.
Hazlo en un entorno de pruebas, con datos ficticios y antes de abrir el registro al público.

## Antes
1. Base migrada (`php bin/migrar.php`) y `app_url` con la dirección https definitiva.
2. `alerta_correo` puesto, para recibir los avisos durante las pruebas.

## Stripe (modo prueba, sin dinero real)
1. En el panel de Stripe, en **modo de prueba**: crea el producto de suscripción y copia `price_...`.
2. Crea el webhook hacia `https://TUDOMINIO/stripe-webhook.php` con estos eventos:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `charge.refunded`,
   `charge.dispute.created`, `charge.dispute.closed`.
3. Pon en `config.php` la clave `sk_test_...`, el precio y el `whsec_...`.
4. `php bin/probar-servicios.php stripe` (rechaza cualquier clave que no sea `sk_test_`).
5. A mano, con las tarjetas de prueba de Stripe, y anota el resultado de cada caso:

| Caso | Cómo | Esperado |
|---|---|---|
| Pago normal | tarjeta `4242 4242 4242 4242` | la cuenta pasa a Pro con fecha de fin |
| Doble pulsación / dos pestañas | pulsar pagar dos veces antes de completar | una sola sesión y un solo cobro |
| Cancelación | portal de cliente | sigue Pro hasta fin de periodo y luego gratis |
| Cobro fallido | tarjeta `4000 0000 0000 0341` en la renovación (reloj de prueba) | 7 días de gracia |
| Reembolso total | desde el panel | Pro suspendido y alerta |
| Disputa | tarjeta `4000 0000 0000 0259` | Pro suspendido y alerta; al ganarla vuelve |
| Aviso perdido | desactiva el webhook, paga, `php bin/reconciliar.php` | la cuenta queda al día |

Comprueba en el panel que los números de tarjeta de prueba siguen siendo esos antes de usarlos.

## Correo
1. `mail_from` de tu dominio (con SPF/DKIM). Si usas Resend, `resend_api_key`.
2. `php bin/probar-servicios.php correo tu@correo.com` y revisa que llegue (también en spam).
3. Regístrate con un correo ficticio tuyo: abre el enlace de confirmación. Prueba también la recuperación de contraseña.

## Coach IA (tiene coste)
1. `composer install`, `anthropic_api_key` y un límite de gasto en tu cuenta.
2. `php bin/probar-servicios.php ia --confirmo-coste` (una sola llamada).
3. Genera una rutina desde la web con una cuenta Pro confirmada.

## Móviles
Instala la PWA en un Android y un iPhone reales: registro de series sin conexión, reconexión, el panel de
cambios sin sincronizar y el cierre de sesión.
