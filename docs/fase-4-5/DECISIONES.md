# Decisiones de las fases 4 y 5

| Decisión | Motivo | Coste |
|---|---|---|
| Sin cambio automático de modelo ante un rechazo, sin reintentos | Cada intento puede cobrarse; lo pediste | Un fallo pasajero obliga a reenviar a mano |
| Ningún precio ni modelo nuevo en el código; `ia_tarifas` la rellenas tú | No inventar tarifas | Sin tarifa no hay coste; con presupuesto y sin tarifa no se llama |
| Consumo «desconocido» contado por el peor caso | El proveedor pudo cobrar | El presupuesto puede agotarse antes hasta que concilies |
| Mediciones en tabla propia, con tope explícito (3660) | El límite anterior descartaba sin avisar | Revertir exige `bin/mediciones.php a-plan` |
| Vistas con barra inferior y «ver todo en una página» | Quitar el desplazamiento largo sin eliminar funciones | Las pruebas antiguas usan la vista completa |
| Fuente Archivo alojada en el sitio | Sin peticiones a terceros | ~180 KB la primera vez |
| Rachas por semanas; una vacía no las rompe; se sugiere descansar | No premiar el sobreentrenamiento | Una racha no implica cumplir todas las semanas |
| Recordatorios como archivo de calendario `.ics` | Sin servicios externos ni permisos de notificación | No son notificaciones push; cambiar la hora exige volver a importar |
| Administración concedida solo por consola | Nadie puede escalar privilegios desde la web | Hace falta SSH o phpMyAdmin |
| 404 a quien no administra | No revelar el panel | — |
| Días de uso: solo cuenta y fecha, 400 días | Métricas de actividad con el mínimo dato | No hay detalle por pantalla |
| Ingresos solo de avisos firmados | Es lo único confirmado sin consultar a Stripe | No hay historial anterior a la instalación |
| Cancelación desde la app al final del periodo | No perder días pagados; no hace falta salir al portal | La baja inmediata se hace en Stripe o borrando la cuenta |
| Precio sin fijar | Lo pediste | Se muestra «Precio por confirmar» hasta que lo pongas |
