# Manual de administración

Los comandos se ejecutan por SSH desde la carpeta de la app (la que tiene `config.php`).

## Dar y quitar el permiso
La persona se registra como cualquiera y después:

```
php bin/admin.php conceder correo@dominio
php bin/admin.php listar
php bin/admin.php revocar correo@dominio
```

No hay ninguna forma de concederlo desde la web. El panel está en `admin.php` (enlace en «Cuenta»).
A quien no administra le responde 404. Usa para esa cuenta una contraseña larga que no uses en otro sitio:
el panel no tiene segundo factor. Sin SSH: inserta en phpMyAdmin una fila en `admins` con el `id` de la cuenta
y la fecha actual.

## Secciones
| Sección | Qué muestra | Qué se puede hacer |
|---|---|---|
| Resumen | Cuentas, activas en 7 y 30 días, con entrenamientos, quién vuelve, gratis, Pro, conversión, estado de pagos | — |
| Usuarios | Correo, nombre, plan, correo confirmado, alta, último uso, consultas de IA del mes (25 por página) | Buscar por correo; fijar cuota de IA por día y por mes |
| Cobros | Cobrado, devuelto y neto por moneda; estado de pagos; movimientos | — |
| IA | Consumo del mes separado en confirmado, estimado y desconocido | Apagar y encender la IA |
| Sistema | Servicios, copias, alertas, errores de 7 días, configuración sin claves | Resolver alertas o convertirlas en incidencia |
| Incidencias | Incidencias abiertas y cerradas | Abrir, anotar y cerrar |
| Registro | Acciones administrativas (panel y consola) | — |

El panel no muestra entrenamientos, notas, conversaciones con el coach, medidas ni molestias. Quien tenga
acceso a la base de datos o al hosting sí puede leerlos: limita quién lo tiene.

## Cómo leer las cifras
* **Activa**: usó la app PHP con su sesión ese día. La versión estática (Vercel) no informa.
* **Vuelven a la semana siguiente**: de las activas hace 8–14 días, cuántas lo han sido en los últimos 7.
* **Ingresos**: suma de avisos `invoice.paid` menos `charge.refunded` firmados por Stripe, desde que se
  instaló esta versión. No incluye comisiones, impuestos ni disputas perdidas. La cifra contable es la de Stripe.
* **Coste de IA**: sale de `ia_tarifas` en `config.php`. «Desconocido» es una llamada sin respuesta a tiempo,
  contada por el peor caso hasta que la concilies.

## Cuotas de IA
El campo vacío usa el límite general (`ia_limite_dia`, `ia_limite_mes`). Un `0` corta la IA a esa cuenta.
Siguen aplicando los presupuestos en dinero, los topes de tokens y los límites globales.

## Planes y precio
En `config.php`: `plan_pro_precio` (número), `moneda`, `plan_pro_periodo` (`mes` o `año`),
`free_monthly_routines`, `ia_solo_pro`. Sin precio se muestra «Precio por confirmar». El importe que se cobra
lo decide el precio creado en Stripe (`stripe_price`): deben coincidir.

En el webhook de Stripe hay que añadir `invoice.payment_failed`; `php bin/probar-servicios.php stripe` avisa
si falta. En el portal de cliente de Stripe activa «actualizar método de pago» y «cancelar suscripción».

## Tareas programadas
| Cuándo | Comando |
|---|---|
| Cada día | `php bin/backup.php /home/USUARIO/backups-rir` |
| Cada día | `php bin/reconciliar.php` |
| Cada hora | `php bin/vigilar.php` |

## Claves
Van solo en `config.php` (fuera de `public/` y nunca en git). El panel indica si están puestas, no su valor.
Para cambiar una: crea la nueva en el proveedor, edita `config.php`, comprueba y revoca la anterior.
