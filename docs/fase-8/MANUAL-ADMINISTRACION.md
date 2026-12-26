# Manual de administración

Las órdenes se ejecutan por SSH en la carpeta que contiene `config.php`.

## Rutina
| Cuándo | Qué |
|---|---|
| Cada día (2 min) | Panel → Resumen y Sistema: alertas, última copia, última revisión |
| Cada semana (15 min) | Incidencias, espacio de fotos, consumo de IA. Descarga una copia fuera del servidor |
| Cada mes | Restaura una copia en el ensayo. Mira `composer audit` antes de cada versión |

## Accesos
```
php bin/admin.php conceder correo@…   php bin/admin.php listar   php bin/admin.php revocar correo@…
```
No se puede conceder desde la web. A quien no administra, `admin.php` le responde 404. El panel vuelve a pedir la contraseña tras
`admin_sesion_min` minutos sin uso (60). No tiene segundo factor: usa una contraseña larga y única.

## Quién puede registrarse
`'registro'`: `abierto`, `invitacion` (con `codigos_invitacion`) o `cerrado`. `'solo_adultos' => true` pide confirmar 18 años; es una
declaración de la persona, no una comprobación. Para retirar un código, bórralo de la lista: las cuentas creadas siguen.

## El panel
| Sección | Muestra | Permite |
|---|---|---|
| Resumen | Cuentas, activas en 7 y 30 días, cuántas vuelven, gratis, Pro, conversión | — |
| Usuarios | Correo, nombre, plan, último uso, consultas de IA | Buscar y fijar cuota de IA |
| Cobros | Cobrado, devuelto y neto | — |
| IA | Consumo confirmado, estimado y desconocido | Apagar y encender |
| Sistema | Servicios, copias, alertas, errores, configuración sin claves | Resolver alertas |
| Incidencias | Abiertas y cerradas | Abrir, anotar y cerrar |
| Registro | Acciones administrativas | — |

No muestra entrenamientos, conversaciones, medidas, alimentación, descanso ni fotos. Quien accede al hosting sí podría leerlos,
también las fotos, porque la clave está en el servidor. Limita quién tiene ese acceso.

* **Activa**: abrió la app con su sesión ese día.
* **Vuelven**: de quienes la usaron hace 8–14 días, cuántas personas lo hicieron en los últimos 7.
* **Ingresos**: avisos firmados de Stripe, sin comisiones ni impuestos. La cifra contable es la de Stripe.

## Órdenes
| Orden | Para qué |
|---|---|
| `bin/requisitos.php` | Qué le falta al servidor o a `config.php` |
| `bin/vigilar.php` · `bin/alertas.php` | Revisar el sistema · ver y resolver alertas |
| `bin/backup.php CARPETA` · `bin/restore.php COPIA` | Copiar · restaurar (`--solo-comprobar`, `--reemplazar`, `--solo-fotos`) |
| `bin/convertir-copia.php COPIA --para 6b` | Copia legible por una versión anterior |
| `bin/clave.php` · `bin/fotos.php` | Claves de las copias · de las fotos (`estado`, `rotar`…) |
| `bin/recuperar.php correo` | Registros anteriores de una persona |
| `bin/ia.php estado\|apagar\|encender` | Consumo e interruptor de la IA |
| `bin/pro.php ver correo` · `bin/reconciliar.php` | Pagos de una cuenta · poner al día con Stripe |

## Coach IA
Si una respuesta contradice los datos, da consejos médicos o trae cifras que no existen, la app la descarta, contesta con sus reglas
y lo anota como `coach_descartada` en `var/log/` con el motivo, **sin el texto**. Muchas descartadas en una semana: apaga la IA y revísalo.
Límites: `ia_*` en `config.php`. Pon además un límite de gasto en la consola del proveedor.

## Peticiones de una persona
Ver, descargar, corregir y borrar sus datos: puede hacerlo en «Cuenta». Si te lo pide por correo, comprueba que escribe desde el
correo de la cuenta. Nunca le pidas la contraseña. En las copias, lo borrado desaparece a los 14 días.

Fallos y claves: `RECUPERACION.md`.
