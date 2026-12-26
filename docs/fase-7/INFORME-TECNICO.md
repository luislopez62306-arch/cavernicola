# Fase 7 · Informe técnico (FORJA Integral)

No se desplegó nada, no se contrató ningún servicio, no se pidieron claves y no hubo cobros. La API de Anthropic y Stripe
se probaron con servidores falsos locales; todos los datos son ficticios y las «fotografías», figuras geométricas generadas.

> **Falta el módulo indicado en el encargo.** `forja-nutrition-kit.zip` no llegó: no estaba adjunto ni en el repositorio,
> ni apareció en Drive o Gmail. No se auditó ni se aprovechó su código. El módulo de alimentación es propio. Si el paquete
> aparece, hay que comparar sus cálculos con `tools/nutricion.js` antes de mezclar nada.

## Qué se hizo
| Bloque | Resultado | Pruebas |
|---|---|---|
| 7A · Motor 2.1 | Aductores y antebrazos en catálogo y volumen; más trabajo de hombro posterior; tiempo calculado por repeticiones; rutina original sin atribuciones; porcentajes opcionales sin probar el máximo; equipo de gimnasio y de casa; editor ejercicio por ejercicio; mejores sesiones cortas y semanas reorganizadas | T1–T6, E1–E3, L1, L2, paridad de 2900 perfiles, `tests/fase6b` |
| 7B · Alimentación | Diario, macronutrientes, gramos y unidades, favoritos, comidas frecuentes, recetas, agua, objetivos opcionales, historial, mantenimiento como intervalo; 158 alimentos con su número del USDA; crudo y cocido separados | N1–N10, NS1–NS8, NA1–NA8 |
| 7C · Descanso | Sueño, calidad, fatiga, estrés y músculos cargados; tendencias; propuesta de aflojar o descansar que siempre se confirma | R1–R5, DA1–DA4 |
| 7D · Evolución | Fotografías privadas, comparación, medidas con gráfica, resumen mensual. Los récords y la fuerza por ejercicio ya existían y se enlazan | P1, NF1–NF10, EA1–EA4 |
| 7E · Coach | Explica rendimiento, constancia, descanso, alimentación y propuestas con cuentas de la app, con o sin IA | CE1–CE6, EC1 |
| 7F · Inicio | Resumen de hoy, semana con medias, accesos rápidos, orden y módulos a elegir. La barra inferior sigue con cinco botones | I1–I3 |
| 7G · Calidad | Requisitos del hosting, ensayo, lista de lanzamiento, migración, reversión, rendimiento; guardado del artifact con almacén simulado | NG1, CL1–CL4 y `evidencias/` |

## Fotografías: cómo se protegen
* Se guardan en `fotos-rir/`, junto a `public_html` y nunca dentro. Si la carpeta quedara pública, la app se niega a guardar.
* El móvil las reduce antes de enviarlas y el servidor **vuelve a dibujarlas** con GD: desaparecen ubicación, textos y cualquier
  código añadido al archivo. Solo entran JPEG, PNG y WebP de verdad; máximo 40 megapíxeles.
* Cada lectura comprueba sesión, autorización y dueño. Una foto ajena y una inexistente responden lo mismo (404).
* Límites por cuenta: 120 fotos y 60 MB (configurables), también con subidas simultáneas.
* Las copias de seguridad las guardan cifradas. En el servidor **no** están cifradas: quien administra el hosting podría abrirlas,
  y así lo dice la página de privacidad.
* No hay reconocimiento, estimación de grasa ni análisis automático, y no se envían a la IA.

## Coach: qué sale hacia la IA
* Hacen falta tres permisos distintos: usar el coach IA, usar el módulo y compartir ese módulo.
* Solo salen promedios de 7 y 28 días y objetivos. Nunca la lista de alimentos, las medidas ni las fotos.
* Lo que el coach ya contestó sobre un módulo no se reenvía si ese módulo no se comparte.
* Si la respuesta de la IA trae calorías, gramos de nutrientes u horas de sueño que no están en los datos, se descarta y
  responde la app. El filtro no entiende el texto: solo compara cifras con esas unidades.
* Presupuesto, cuotas, reservas e interruptor de la fase 3C siguen igual y sus pruebas pasan.

## Errores propios encontrados y corregidos
* El aviso de calorías incoherentes movía el botón «Guardar» justo al pulsarlo (NA2).
* Un estrés alto no contaba si no se habían contestado las otras preguntas (R5).
* La comparación de fotos se abría con la misma imagen en los dos lados tras subir varias (EA1).
* Al ocultar un módulo, «Más» lo seguía mostrando al volver a entrar (I2).
* El rechazo por tamaño no decía el límite, y el del servidor puede ser menor que el de la app (NF3b).
* La primera comprobación de la migración se hizo con tablas vacías por un error en la semilla; se repitió con datos.

## Equilibrio muscular: antes y después de 7A (1800 perfiles)
| Medida | Antes | Después |
|---|---|---|
| Rutinas sin hombro posterior | 64,4 % | 23,9 % |
| Sin bíceps directo | 14,7 % | 13,1 % |
| Sin abdomen | 6,9 % | 4,9 % |
| Dorsal, sobre su objetivo | 69 % | 70 % |
| Sesiones de duración desigual | 25,2 % | **25,9 %** (algo peor) |
| Femoral por debajo del 60 % del cuádriceps | 1,9 % | **2,6 %** (algo peor) |

## Pruebas anteriores que se cambiaron
| Prueba | Cambio | Motivo |
|---|---|---|
| 1B H10 | Busca el botón «Autorizar» dentro del panel de salud | Ahora hay un panel por módulo |

## Resultados
| Qué | Resultado | Evidencia |
|---|---|---|
| Todas las pruebas, SQLite, clon limpio | Pasan | `evidencias/suite-sqlite.txt` |
| Todas las pruebas, MariaDB 10.11 | Pasan; dos conjuntos se repitieron por un ajuste del entorno, explicado en el archivo | `evidencias/suite-mariadb.txt` |
| Reglas de acceso con Apache | 63 de 63 | `evidencias/apache.txt` |
| 200 capturas a 320, 375, 390, 430 y 1280 px, claro y oscuro | Ninguna se desplaza en horizontal | `evidencias/anchos.txt`, `capturas/` (en el ZIP) |
| Migración desde la 6B, por consola y por phpMyAdmin | Datos intactos y mismas columnas que una instalación nueva | `evidencias/migracion.txt` |
| Código de la 6B sobre la base nueva | Funciona y no borra nada | `evidencias/reversion.txt` |
| Copias de seguridad | La fase 7 restaura las de la 6B; **la 6B rechaza las de la fase 7** | `evidencias/copias-entre-versiones.txt` |
| Rendimiento con tres años de datos | Páginas y API: 4–11 ms; foto de 12 MP: unos 0,3 s; abrir la app con la CPU limitada: unos 1,2 s | `evidencias/rendimiento.txt` |

Las cifras de rendimiento son de este contenedor, no de Hostinger ni de un móvil.

**Sin verificar:** IA real, Stripe, correo, Hostinger, móviles físicos, iPhone. Ver `PENDIENTES.md`.
