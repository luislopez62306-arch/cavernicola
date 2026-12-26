# Recuperación: claves, copias, versiones y reversión

Antes de tocar nada: anota la hora y el síntoma, abre una incidencia y haz una copia del estado actual, aunque esté mal.

## Las dos claves
| Archivo (junto a `public_html`, nunca dentro) | Abre | Si se pierde |
|---|---|---|
| `claves-rir/backup.key` | Las copias de seguridad y las fotos que contienen | Las copias hechas con ella no se pueden leer. **No hay otra forma** |
| `claves-rir/fotos.key` | Las fotos guardadas en el servidor | Se recuperan desde una copia, si conservas `backup.key` |

* Guarda ambas en un gestor de contraseñas, en un sitio distinto al de las copias. Quien tenga copia y clave lo lee todo.
* Guárdalas otra vez después de cada `rotar`. No las mandes por correo ni chat.
* Cambiarlas: `php bin/clave.php rotar` (copias) y `php bin/fotos.php rotar`; una hora después, `php bin/fotos.php retirar`.
  Hazlo si alguien pudo verlas y al dejar de trabajar con quien administraba.
* La app **no crea otra clave en silencio** si falta la de las fotos: deja de admitir fotos y avisa.

## Falta la clave de las fotos
1. ¿La tienes guardada? Ponla en su sitio y ejecuta `php bin/fotos.php estado`. Todo vuelve a verse.
2. ¿Perdida para siempre? `php bin/fotos.php perdida --confirmo` y `php bin/restore.php COPIA --solo-fotos`. No toca la base.
   Las fotos subidas después de esa copia se pierden.

## Datos dañados o perdidos
1. `php bin/restore.php COPIA --solo-comprobar`.
2. `php bin/restore.php COPIA --reemplazar`. Todo o nada: si algo falla, la base queda como estaba.
3. Lo posterior a la copia se pierde. Si hay Stripe, `php bin/reconciliar.php`.

Los entrenamientos de una sola persona: `php bin/recuperar.php correo@…`.

## Servidor nuevo
1. Instala la app con la base vacía (`schema.sql`).
2. Trae la carpeta de copias **entera** (con `fotos/`) y `backup.key`.
3. `php bin/restore.php COPIA --reemplazar`. Las fotos se cifran con una clave nueva: guárdala.
4. `php bin/fotos.php estado` y entra con una cuenta.

## Copias entre versiones
| Copia de → restaurada en | Resultado |
|---|---|
| Fase 1 a 7 → RC1 | Sí |
| RC1 → RC1 | Sí |
| RC1 → fase 7 | Sí, con fotos: en la fase 7 quedan sin cifrar, como allí era normal |
| RC1 o fase 7 → 6B o 4-5 | No directamente. `php bin/convertir-copia.php COPIA --para 6b` crea **otro** archivo sin alimentación, descanso ni fotos y dice cuántos registros deja fuera |
| Copia de una versión futura → RC1 | Se rechaza y explica por qué. No la fuerces: actualiza la app |

Conserva siempre el original: el convertido no contiene todo.

## Volver a la fase 7
1. Copia de seguridad.
2. `php bin/fotos.php descifrar --confirmo`: la fase 7 no sabe leer fotos cifradas.
3. Sube el código de la fase 7 (`git checkout 2f80bf5 -- forja-app`) sin tocar `config.php`, `var/`, `claves-rir/` ni `fotos-rir/`.
   En `public/sw.js` pon `V` en `forja-v23` para que los móviles lo descarguen.
4. La base no se toca: las tablas son las mismas. **No se pierde ningún dato.**
5. Se pierden las opciones de esta versión: registro por invitación, contraseña repetida en el panel y filtros nuevos del coach.

## La web falla
| Síntoma | Qué hacer |
|---|---|
| 503 «El servicio no está disponible» | La base no responde: `db_*` en `config.php` y estado del hosting. Lo anotado queda en cada móvil y se envía al volver |
| 500 | `php bin/vigilar.php`, `var/log/app-AAAA-MM.log` y `php-AAAA-MM.log`. Si empezó al actualizar, vuelve a la versión anterior |
| La copia diaria falla | La alerta lo dice. Suele ser espacio en disco. La copia de ayer sigue intacta |
| No se pueden subir fotos | `php bin/fotos.php estado` y `php bin/requisitos.php` |
| El correo no sale | Las cuentas se crean igual; la persona puede pedir otro enlace. `php bin/probar-servicios.php correo …` |
| Stripe no responde | No se cobra ni se da Pro. Al volver, `php bin/reconciliar.php` |
| Gasto de IA inesperado | `php bin/ia.php apagar`; el coach sigue con reglas |

## Alguien entró donde no debía
1. `php bin/admin.php revocar correo` y cierra el registro (`'registro' => 'cerrado'`).
2. Cambia las contraseñas de la base, del hosting y de las cuentas de administración, y las claves de Stripe, Resend y Anthropic en su panel.
3. Rota las dos claves de cifrado.
4. Guarda `var/log/` y el registro del panel antes de limpiar nada.
5. Consulta a un abogado enseguida: puede haber plazos legales para avisar a las personas y a la autoridad.
