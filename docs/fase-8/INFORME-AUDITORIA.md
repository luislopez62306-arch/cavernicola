# Fase 8 · Informe final de auditoría (1.0.0-rc1)

**Veredicto: lista para montar un ensayo. No está lista para producción ni, todavía, para invitar a personas a la beta.**
Lo que lo impide está en «Bloqueos». No se desplegó nada, no se contrató nada, no se pidieron claves y no hubo cobros. Stripe y la IA
se probaron con servidores falsos locales; los datos son ficticios y las «fotos», figuras generadas.

## Bloqueos
| Bloqueo | Impide | Quién lo resuelve |
|---|---|---|
| Nunca se ha instalado en Hostinger | Beta | Propietario, con `INSTALACION-HOSTINGER.md` |
| Nunca se ha usado en un Android ni un iPhone reales | Beta | Propietario, tabla «Teléfonos» de `PLAN-BETA.md` |
| Sin revisión de entrenador, nutricionista ni abogado | Beta (parte) y producción | `CHECKLIST-REVISION.md` |
| El repositorio es público | Beta | Paso 1 de `PASOS-PROPIETARIO.md` |
| El correo real no se ha probado | Beta | Paso 6 |
| Stripe y la IA reales no se han probado | Cobros · coach con IA | Pasos 10 y 11 |

`forja-nutrition-kit.zip` sigue sin llegar (no está en el repositorio, los adjuntos, Drive ni Gmail): **no se comparó.**

## 1 · Seguridad y privacidad
| Revisado | Resultado |
|---|---|
| Fotos guardadas | Ahora cifradas y autenticadas (XChaCha20-Poly1305). Un byte cambiado, o la foto de otra cuenta puesta en su sitio, no se abre y deja una alerta. Las antiguas se cifran con `bin/fotos.php cifrar` o con la copia diaria |
| Claves | Archivo propio fuera de la web, rotación sin perder fotos, y si falta no se crea otra en silencio. **Límite:** la clave vive en el mismo servidor; protege si se filtra la carpeta de fotos o el disco, no frente a quien controla el servidor |
| Primera clave | **Fallo propio de esta fase, corregido:** con varias primeras fotos a la vez, alguna podía rechazarse, y dos primeras copias simultáneas creaban varias claves. No se perdía nada. Lo destapó la batería final en MariaDB; ahora lo provocan a propósito FA11 y FA12 |
| Aislamiento entre cuentas | Pruebas de las fases 1B, 7 y 8: ninguna lectura ni escritura cruzada |
| Panel | 404 a quien no administra; ahora pide otra vez la contraseña tras 60 min sin uso. Sin segundo factor |
| Sesión y CSRF | Los cuatro puntos de `api/` y los formularios rechazan sin sesión y sin token |
| Secretos | Historial de git revisado: sin claves reales, `config.php`, bases, copias ni imágenes. `tools/empaquetar.sh` se niega a empaquetar si encuentra uno |
| Autorizaciones | **Fallo corregido:** al retirar una, la conversación guardada del coach seguía enseñando lo que contaba de esos datos |
| Dependencias | `composer audit` y `npm audit` sin avisos el 24/12/2026. Hay versiones más nuevas del SDK de Anthropic (1.25) y Guzzle (8); no se cambiaron en una versión candidata |
| Metadatos | PNG y WebP con textos y JPEG con ubicación y comentarios quedan limpios |
| Registro | Nuevo: abierto, por invitación o cerrado, y casilla de 18 años |

Decisiones conocidas: el registro avisa si un correo ya existe (con límite de intentos); `api/progreso.php` no limita la frecuencia, solo la cantidad guardada.

## 2 · Rutinas
1800 perfiles de musculación, perder grasa y salud (`evidencias/01-rutinas-antes.txt`, `02-rutinas-despues.txt`):

| Medida | Antes | Después |
|---|---|---|
| La sesión más larga dura más de 1,6 veces la más corta | 25,9 % | **4,2 %** |
| Más de 20 min entre sesiones | 21,6 % | **0,2 %** |
| Diferencia media entre sesiones | 10,8 min | **5,3 min** |
| Femoral por debajo del 70 % del cuádriceps | 21,3 % | **4,0 %** |
| Femoral por debajo del 60 % | 3,3 % | 2,9 % |
| Dorsal por encima de su objetivo | 0 % | 0 % |
| Ejercicios sin alternativa | 9,0 % | 8,1 % |
| Sin hombro posterior · sin bíceps directo | 23,9 % · 13,1 % | igual |

* El exceso de dorsal estaba en la rutina original de seis días: 23 series; 18 en cuentas nuevas. **A quien ya la usa no se le cambia sola**:
  tiene un botón para aplicarlo.
* Ninguna sesión pasa del tiempo pedido ni ningún músculo del máximo semanal. El servidor y la app dan la misma rutina en 2900 de 2900 perfiles de la batería.
* Una rutina ya guardada no cambia hasta que la persona genere otra.

## 3 · Alimentación
* **Fallo corregido:** escribir «1/2» contaba como 1 y «12abc» como 12. Ahora acepta fracciones («1 1/2», «½») y rechaza lo que no entiende.
* Las recetas suman sin redondear cada ingrediente.
* 44 alimentos nuevos (202 en total), 107 habituales en México. Los platillos preparados son análisis del USDA de restaurantes mexicanos y latinos
  **de Estados Unidos**, y su nombre lo dice. No hay ningún valor inventado; los 158 anteriores no cambiaron.
* Las cifras cuadran con proteínas, grasas y carbohidratos, salvo el cacao en polvo, por la fibra.
* Se quitaron de «Herramientas» y del perfil consejos de sumar o restar calorías que no tenían fuente.

## 4 · Coach
Detalle en `EVALUACION-COACH.md`: **102 casos** (dolor, fatiga, estancamiento, alimentación, privacidad, órdenes maliciosas…).
* Con el código anterior fallaban 37 de los 73 primeros; ahora pasan todos. **Son respuestas escritas por nosotros, no por la IA real.**
* Se descarta una respuesta si inventa cifras, contradice la dirección de los datos, diagnostica, anima a entrenar con dolor, propone dietas extremas
  o presenta estimaciones como mediciones. Contesta la app con sus reglas; no se reintenta ni se paga dos veces.
* **Fallo corregido:** si la IA fallaba, la regla de dolor podía no aparecer.
* Es un filtro de frases y cifras. Con 10 frases malas que no había visto paró 2; tras ampliarlo, con otras 10 nuevas, 6. **Dejará pasar algunas.**

## 5 · Experiencia
* 927 pulsaciones automáticas en las 11 vistas (455 con cuenta nueva y 472 con datos): 0 errores, 0 sin efecto, 0 botones sin nombre, 0 bloques vacíos, 0 avisos de axe.
* Cuenta nueva: la rutina sale con tres datos. El cuestionario de 10 preguntas sigue para quien quiera afinar.
* **Fallo corregido:** «Pedir al coach IA» estaba a la vista aunque no hacía nada. También desaparecen la rutina de ejemplo y el «Próximamente».
* En «Coach», la conversación va antes que el generador. Llegar al tope de músculos o enviar un mensaje vacío ahora se explica.
* **Fallo de la fase 7, corregido:** al guardar una comida frecuente, el nombre a medio escribir se borraba si terminaba un guardado de fondo (UX7).
* HEIC: se convierte donde el navegador sabe abrirla (Safari, sin probar); si no, no se envía y se explica qué hacer.
* Carga: `app.js` pasa de 653 a 191 KB en la descarga gracias a la compresión.
* Arranque con tres años de datos y la CPU 4 veces más lenta: mediana de 3,5–3,6 s en la fase 7 y de 1,2–1,4 s ahora (`evidencias/07-rendimiento.txt`). Es un
  simulador, no un teléfono.
* **Sin conexión:** con la app abierta funciona todo menos las fotos. Abrirla desde cero sin conexión muestra una página que lo explica: no se
  guardan páginas privadas en el aparato. Es una decisión de privacidad.

## 6 y 7 · Instalación y fallos
* **Fallo corregido:** la guía anterior mandaba apuntar el dominio a `public/`, y así toda la web daba 404. Ahora funcionan las tres colocaciones.
* `config.ensayo.example.php`; en un ensayo, una clave real de Stripe deja los cobros apagados.
* Se provocaron de verdad: base caída, disco lleno al subir una foto y al copiar, restauración a medias, correo y Stripe sin respuesta. No se
  perdió nada. Una base caída ahora responde 503 y lo explica.
* Copias: RC1 y fase 7 se restauran entre sí, con fotos (`evidencias/08-copias-entre-versiones.txt`). Para la 6B hay un conversor que no toca el original.

## Migraciones
Ninguna: las tablas son las de la fase 7. Cambian los archivos de fotos, que se cifran sin tocar la base.

## Pruebas anteriores que se cambiaron
| Prueba | Cambio | Motivo |
|---|---|---|
| Fase 1 F2 | Espera 503 en vez de 500 | La base caída es temporal |
| Fase 4 E2 | Usa una cuenta con registros | A una cuenta nueva se le ofrece antes crear su rutina |
| Fase 7 CE5 | La respuesta «buena» ya no menciona 80 kg | Esa cifra no estaba en los datos y ahora se descarta |

## 9 · Validación final
Código `e88b549`, desde un clon limpio. Lo posterior son documentos y evidencias.

| Batería | SQLite | MariaDB 10.11 |
|---|---|---|
| Fase 1 (servidor · navegador) | 38/38 · 10/10 | 38/38 · 10/10 |
| Fase 1B | 108/108 | 109/109 |
| Fase 2A (motor · app) | 25/25 · 40/40 | 25/25 · 41/41 |
| Fase 3 | 4/4 · 58/58 | 4/4 · 58/58 |
| Fases 4 y 5 | 78/78 | 78/78 |
| Fase 6B (unidad · app) | 24/24 · 20/20 | 24/24 · 20/20 |
| Fase 7 | 22/22 · 4/4 · 51/51 | 22/22 · 4/4 · 51/51 |
| Fase 8 (alimentos · unidad · app) | 6/6 · 8/8 · 50/50 | 6/6 · 8/8 · 50/50 |

* Paquete para el hosting (`tools/empaquetar.sh`), probado extraído: fases 3 y 8 completas, con el código de `1747812`.
* Apache: 75 comprobaciones de acceso y 24 de las tres colocaciones, sin fallos.
* 235 pantallas medidas entre 320 y 1280 px, ninguna se desplaza en horizontal.

La batería no salió limpia a la primera. En rondas anteriores destapó dos fallos reales, ya corregidos (la primera clave y el nombre que se borraba),
una prueba antigua por actualizar (F2) y otra que esperaba un tiempo fijo (UX4).

**Verificado** significa ejecutado en este contenedor con datos ficticios. **Pendiente**: todo lo de «Bloqueos» y `PENDIENTES.md`.
