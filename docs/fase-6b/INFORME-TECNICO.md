# Fase 6B · Informe técnico

No se desplegó nada, no se contrató ningún servicio, no se pidieron claves y no hubo cobros. La API de Anthropic y
Stripe se probaron con servidores falsos locales y datos ficticios.

## Qué se hizo
| Bloque | Resultado | Pruebas |
|---|---|---|
| 1 · Auditoría | Cifras de antes y después y corrección de lo encontrado: `AUDITORIA.md` | G1–G8, `evidencias/auditoria` |
| 2 · Perfil | Cuestionario con los doce apartados pedidos. Molestia y recuperación, solo con autorización; todo se puede borrar | W1, W9, S5, S6 |
| 3 · Repartos | Los once pedidos. Se elige según el perfil, se explica y se puede cambiar | G7 |
| 4 · Programas | 36 programas propios con todos los apartados. El par más parecido comparte menos de la mitad de sus ejercicios | P1–P4, W2 |
| 5 · Bloques | 4, 6, 8 y 12 semanas, mismos ejercicios todo el bloque, sin descarga por calendario | S1, S2 (unidad), W4, S8 |
| 6 · Volumen | Directas e indirectas, presupuesto y máximo por nivel, fatiga por sesión, minutos, tracción frente a empuje | G1–G3b |
| 7 · Técnicas | Ocho, opcionales, con nivel mínimo y contadas en el volumen | G4, G5 |
| 8 · Catálogo | 235 ejercicios (`CATALOGO.md`); los 99 anteriores conservan identificador, nombre y músculo | C1–C4 |
| 9 · Adaptación | Menos tiempo, máquina ocupada, semana corta y cambios por estancamiento, siempre con confirmación | W5–W8b, A1–A3, S7 |
| 10 · Interfaz | Biblioteca con filtros, semana, calendario, distribución muscular, progreso y comparación | W2, W10 |
| 11 · Seguridad | `REGLAS-DEPORTIVAS.md`: reglas, fuentes con sus límites y lo que debe revisar un profesional | C3, G5, G6 |
| 12 · Pruebas | Más de 10 000 perfiles combinados y 2900 comparados entre app y servidor en cada pasada | `tests/fase6b` |

## Cómo encaja
* `reglas.json` + `ejercicios.json` + `programas.json` → `generador.js` (app) y `motor_rutinas.php` (servidor), que dan el
  mismo resultado. No usan red ni azar: el mismo perfil da la misma rutina.
* El motor de progresión de la fase 2A no se rehízo; el generador usa sus estados (progresa, estancado) para proponer.
* La IA recibe las reglas y los nombres permitidos y devuelve solo ejercicios, series, repeticiones, RIR y descansos. El
  servidor completa el resto con el catálogo y valida. Si no cumple, se usa la rutina por reglas. No corrige a medias.
* El coach solo ve cambios que el motor propuso y que cuadran con los registros del servidor. No aplica nada sin confirmación.
* Los planes de seis semanas existentes y las rutinas guardadas se abren igual que antes.

## Errores propios encontrados y corregidos
* En bloques de más de seis semanas, recargar devolvía a la semana 6 (W4).
* Un press con barra estancado no recibía propuesta (W8); al arreglarlo, podía proponer a la vez bajar el peso y cambiar el
  rango. Ahora primero va el peso (W8b).
* Al pedir un sustituto salían flexiones antes que mancuernas.
* Las sesiones cortas eliminaban músculos enteros; ahora se reduce en proporción.
* La biblioteca decía «Ningún programa» con los 36 a la vista, y un programa de mancuernas daba alternativas con barra (W2).
* Las claves de técnica se elegían por palabras: un remo para hombro llevaba las de espalda. Ahora por movimiento (W8c).
* Un programa de bandas prometía media hora y dura unos 50 minutos (P5).
* La primera medición de «después» tenía mal tres campos y habría dado cifras falsas; se corrigió antes de publicarla.

## Pruebas anteriores que se cambiaron
| Prueba | Cambio | Motivo |
|---|---|---|
| 1B T6, 3 `ia_falsa` | La rutina ficticia de la IA usa nombres del catálogo | Ahora se rechazan los que no existen |
| 2A A8 | Busca las etiquetas exactas del equipo | «Banco» y «Barra de dominadas» son nuevas |
| 2A A9 | En cuentas nuevas la descarga se acepta con un botón y se puede deshacer | Ya no hay semana de descarga fija |
| 2A M1 | Compara con una lista congelada de los 115 nombres antiguos | El catálogo creció |
| 3 P2 | Recorre el generador nuevo | El anterior se sustituyó |
| 4 E5 | «Al menos 3» claves por ficha en vez de un número fijo | Las fichas llevan más |

## Resultados
| Qué | Resultado | Evidencia |
|---|---|---|
| Todas las pruebas, SQLite, clon limpio del código final | Pasan | `evidencias/suite-sqlite.txt` |
| Todas las pruebas, MariaDB 10.11 | Pasan (después solo cambiaron textos, CSS y documentación) | `evidencias/suite-mariadb.txt` |
| Reglas de acceso con Apache | 54 de 54 | `evidencias/apache.txt` |
| 135 capturas a 320, 375, 390, 430 y 1280 px, claro y oscuro | Ninguna pantalla se desplaza en horizontal | `evidencias/anchos.txt`, `capturas/` (en el ZIP) |
| Código de la 4-5 con una cuenta usada en la 6B | Abre y no pierde datos | `evidencias/reversion.txt` |
| Copias de seguridad entre las dos versiones | Se restauran en los dos sentidos | `evidencias/copias-entre-versiones.txt` |

**Sin verificar:** IA real, Stripe, correo, Hostinger, móviles físicos, iPhone. Ver `PENDIENTES.md`.
