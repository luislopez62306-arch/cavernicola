# Beta privada: 10–20 personas adultas, 4 semanas

Objetivo: saber si la app es segura, no pierde datos y se entiende. **No** mide si las rutinas hacen ganar músculo: cuatro semanas y
veinte personas no alcanzan para eso, y no debe anunciarse así.

## Antes de invitar a nadie (todo obligatorio)
- [ ] Instalada con `INSTALACION-HOSTINGER.md` y `requisitos.php` sin «FALTA».
- [ ] Copia **y restauración** hechas en el hosting, con una foto.
- [ ] Las dos claves guardadas fuera del servidor.
- [ ] Lista «Teléfonos» de abajo hecha en un Android y un iPhone reales.
- [ ] `CHECKLIST-REVISION.md`: entrenador, nutricionista y abogado han respondido lo marcado como «antes de la beta».
- [ ] Repositorio en privado.
- [ ] `'registro' => 'invitacion'`, `'solo_adultos' => true`, sin cobros. IA apagada las dos primeras semanas.

## Quiénes
* 10 a 20 personas de 18 años o más: unas 5 que empiezan, 8 intermedias, 4 con años de práctica; mitad Android, mitad iPhone.
* No invites a quien esté embarazada o en lactancia, tenga una lesión, una enfermedad que limite el ejercicio o un trastorno de la
  alimentación. Díselo así en la invitación para que cada quien decida; **no recojas esos datos**.
* Participar es voluntario y pueden irse sin dar motivos.

### Texto de invitación (revísalo con el abogado)
> Te invito a probar una app de entrenamiento durante 4 semanas. Es una versión de prueba y puede fallar. Es solo para mayores de 18
> años y no sustituye a un profesional de la salud. No participes si tienes una lesión, una enfermedad que limite el ejercicio, un
> trastorno de la alimentación, o estás en embarazo o lactancia. Si algo te duele, para. Guarda lo que registres; puedes descargarlo o
> borrarlo cuando quieras. Es gratis. Tu código: ______. Para avisar de un problema: ______.

## Calendario
| Semana | Quiénes | Qué se prueba | Al terminar |
|---|---|---|---|
| 1 | 3–5 personas cercanas | Instalar, crear rutina, anotar, sin conexión | Sin pérdidas de datos → entra el resto |
| 2 | Todas | Uso normal, alimentación y descanso opcionales | Formulario 1. Corregir fallos |
| 3 | Todas | Fotos y, si todo va bien, coach con IA para 3–5 personas | Leer a mano una muestra con permiso de cada persona |
| 4 | Todas | Uso normal y descarga de datos | Formulario 2 y decisión |

Una versión nueva por semana como mucho, siempre probada antes en el ensayo.

## Métricas
| Qué | De dónde | Referencia propuesta |
|---|---|---|
| Crean su rutina el primer día | Pregunta 1 del formulario | 8 de cada 10 |
| Activas cada semana y cuántas vuelven | Panel → Resumen | 6 de cada 10 en la semana 4 |
| Errores y alertas | Panel → Sistema | Tendencia a la baja; ninguna crítica abierta |
| Pérdidas de datos | Incidencias | **0** |
| La propuesta de carga les pareció razonable | Formulario | 7 de cada 10 |
| Minutos reales frente a los estimados | Formulario | Diferencia menor de 15 min |

Son metas elegidas por nosotros, no valores de un estudio. No añadas herramientas de seguimiento externas.

## Soporte
* **Canal:** un correo (`soporte_correo`). Horario anunciado y una persona suplente.
* **Nunca** pidas contraseñas, fotos de progreso ni datos de salud.

| Gravedad | Ejemplos | Respuesta | Qué se hace |
|---|---|---|---|
| Crítica | Se ven datos de otra persona, se pierde lo anotado, propuesta peligrosa, alguien se lesiona | El mismo día | Para la beta y sigue `RECUPERACION.md` |
| Alta | No se puede entrar o anotar | 24 h | Corregir en la semana |
| Media | Algo confunde o falla a veces | 3 días | Lista de la semana |
| Baja | Ideas, textos | En el formulario | Después de la beta |

Si alguien cuenta dolor o malestar: que pare y consulte a un profesional; urgencias si es grave. No diagnostiques ni ajustes su rutina.

## Registro de incidencias
Panel → Incidencias, una por problema. Sin nombres, correos ni datos de salud en el texto. Plantilla:

> **Título** · **Gravedad** · **Cuándo** (fecha y hora) · **Dónde** (pantalla, móvil, navegador, versión) · **Qué hacía** ·
> **Qué esperaba** · **Qué pasó** · **¿Se perdió algo?** · **Causa** · **Solución y versión** · **¿Prueba automática añadida?** · **Cerrada**

## Cuándo parar la beta
**Al momento**, con el registro cerrado y la app fuera de servicio si hace falta:
1. Alguien ve datos o fotos de otra persona, o hay un acceso no autorizado.
2. Se pierde un entrenamiento guardado y no se recupera de la copia.
3. Una lesión o susto que pueda venir de una propuesta de la app.
4. La app propone entrenar con dolor, da consejos médicos o dietas extremas.
5. La copia de seguridad falla dos días seguidos o no se puede restaurar.
6. El entrenador, el nutricionista o el abogado lo pide.

**Pausar y corregir**: más de 3 incidencias altas abiertas, o gasto de IA por encima de lo previsto.
Se reanuda cuando se conoce la causa, está corregida y probada, y se ha avisado a quienes participan.

## Al terminar
Seguir a producción solo si no hubo incidencias críticas sin resolver, las listas de revisión están firmadas y se cumplen las pruebas
en teléfonos. Avisa a las personas, ofréceles descargar sus datos y borra lo de quien lo pida.

## Teléfonos: pruebas a mano (pendientes)
Ninguna se ha hecho en un aparato real; solo se simuló el tamaño de pantalla con Chromium.

| Prueba | Android / Chrome | iPhone / Safari |
|---|---|---|
| Instalar en la pantalla de inicio y abrir | ☐ | ☐ |
| Crear cuenta con código, confirmar correo, crear rutina | ☐ | ☐ |
| Anotar una sesión entera; el descanso avisa con la pantalla encendida y apagada | ☐ | ☐ |
| Quitar la conexión con la app abierta, anotar 3 series, recuperarla y verlas en otro aparato | ☐ | ☐ |
| Cerrar la app sin conexión con algo pendiente, abrirla con conexión y comprobar que llega | ☐ | ☐ |
| El teclado numérico acepta coma y punto y no tapa los campos | ☐ | ☐ |
| Subir foto de la cámara: sale derecha. En iPhone, en HEIC | ☐ | ☐ |
| Abrir la dirección de una foto sin sesión y con otra cuenta: no se ve | ☐ | ☐ |
| Modo claro y oscuro, letra grande, lector de pantalla (TalkBack / VoiceOver) | ☐ | ☐ |
| Dejarla una semana sin abrir: sigue la sesión y no falta nada | ☐ | ☐ |
| Descargar datos, retirar una autorización, borrar la cuenta | ☐ | ☐ |
