# CLAUDE.md

## Idioma
Responde siempre en español latinoamericano, claro y directo, sin tecnicismos innecesarios.

## Negocio: Invitto
- Invitaciones digitales interactivas (página web) para **bodas y XV años**. Instagram/Facebook: `invitto.creastudio`. WhatsApp: Invitto.mx.
- Paquetes: **$1,000 · $1,500 (recomendar como "la más elegida") · $2,000 MXN**.
- Vende en México, cierra por **WhatsApp**. Costo por invitación: $300 [supuesto, sin confirmar].
- Funciones reales: confirmación de asistencia por WhatsApp, pases con código QR, ubicación con Google Maps, galería de fotos y música, cuenta regresiva.
- Perfil completo en `campanas/perfil-marca.md`. Léelo antes de cualquier tarea de marketing.

## Campañas de Meta Ads
Para cualquier tarea de anuncios en Facebook, Instagram o WhatsApp usa el skill `meta-ads-campaigns`.

- Todo creativo, copy o guion pasa por el juez del skill antes de entregarse, y se le muestra el veredicto al usuario.
- Calcula los números con `scripts/calculadora.py` del skill antes de proponer presupuesto.
- Configuración actual: objetivo Interacción → WhatsApp, maximizar conversaciones, $70 MXN/día, 1 conjunto Advantage+ en todo México, 2 anuncios (boda y XV). Detalle en `campanas/configuracion-invitto-70-diarios.md`.
- Referencias de costo: máximo por conversación $73 (paquete $1,000) a $126 (paquete $1,500). Primer dato real: $46.55 por conversación.
- Claude no tiene acceso a la cuenta de Meta: guía paso a paso y revisa las capturas que mande el usuario.
- Al terminar, registra lo aprendido en `.claude/skills/meta-ads-campaigns/references/aprendizajes.md` y pide métricas a los 7 días.
- Cumple las políticas de Meta: nunca preguntes atributos personales ("¿Te vas a casar?", "¿Tu hija cumple 15?") y no inventes datos de competidores.

## Errores que ya pasaron (no repetir)
- Texto de anuncio pegado con formato de IA visible (`**Título:**`). Entrega siempre texto limpio, listo para pegar.
- Un solo anuncio para bodas, XV, cumpleaños, bautizos y wedding planners a la vez. Un anuncio = un público.
- Videos de 45 s. Máximo 15-20 s, con gancho en los primeros 2 s.
- "Generación de imágenes" de Advantage+ activada. Mantenerla apagada.
- La gente deja de contestar en WhatsApp: el problema es el chat, no el anuncio. Preguntar primero, mostrar ejemplo, dar precio al final con pregunta, responder en < 5 min.

## Entregables
- Guarda las campañas en `campanas/` (`campana-<producto>-<fecha>.md`).
- Usa tablas y listas: el usuario trabaja con Ads Manager abierto al lado.
- Al terminar cambios, súbelos a la rama de trabajo del repositorio para que no se pierdan.
