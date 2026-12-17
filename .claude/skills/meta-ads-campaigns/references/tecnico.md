# Revisión técnica previa

Meta optimiza con las señales que recibe. Si la medición está rota, el algoritmo busca a la gente equivocada y ningún creativo lo salva. Entrega este checklist marcando ✅ / ❌ / ❓ (no sabe) y explica en una línea cómo arreglar cada ❌.

## Medición (crítico para objetivo Ventas)
- [ ] Píxel de Meta instalado en todas las páginas
- [ ] API de Conversiones activa (Shopify, WooCommerce, Tiendanube y similares la traen con integración nativa)
- [ ] Eventos: ViewContent, AddToCart, InitiateCheckout, Purchase (con valor y moneda)
- [ ] Calidad de coincidencia de eventos aceptable (Administrador de eventos; objetivo ≥6/10)
- [ ] Sin eventos duplicados (píxel + API deduplicados con event_id)
- [ ] Dominio verificado en el Administrador comercial
- [ ] Eventos priorizados configurados si hay tráfico iOS relevante

## Si se vende por WhatsApp/DM
- [ ] WhatsApp Business (o API) conectado a la página/cuenta de Instagram
- [ ] Respuesta automática y mensajes rápidos configurados (ver `whatsapp-ventas.md`)
- [ ] Forma de marcar ventas cerradas (etiquetas; idealmente evento de compra vía API de Conversiones para mensajes)
- [ ] Alguien disponible para responder en <5 min en horario de anuncios

## Página de destino
- [ ] Carga en <3 s en celular (probar en PageSpeed Insights)
- [ ] El mensaje del anuncio coincide con lo primero que se ve en la página
- [ ] Precio, envío y garantía visibles sin buscar
- [ ] Botón de compra arriba y repetido
- [ ] Reseñas/prueba social visibles
- [ ] Checkout corto con métodos de pago locales (tarjeta, OXXO/efectivo, transferencia, meses sin intereses según país)

## Cuenta
- [ ] Método de pago con saldo/límite suficiente
- [ ] Página e Instagram con contenido reciente (la gente revisa el perfil antes de comprar)
- [ ] Sin restricciones de cuenta o anuncios rechazados previos

## Regla
Sin píxel/compra medidos → no recomiendes objetivo Ventas optimizado a compra; usa Mensajes o Tráfico mientras se arregla, y dilo.
