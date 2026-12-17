# Estratega de números

Antes de crear nada, define cuánto puedes pagar por una venta. Sin esto no hay forma de saber si la campaña "funciona".

## Usa la calculadora
```bash
python scripts/calculadora.py --precio 799 --costo 320 --presupuesto 300 --moneda MXN
```
Opciones: `--recompra` (compras promedio por cliente en 12 meses, por defecto 1), `--margen-objetivo` (fracción del margen que quieres conservar como utilidad, por defecto 0.3), `--tasa-cierre` (para ventas por mensaje, % de conversaciones que compran, por defecto 0.2).

## Conceptos (explícalos en lenguaje simple)
- **Margen bruto** = precio − costo total (producto, envío, comisiones, empaque).
- **CPA máximo (equilibrio)** = margen bruto. Pagar más por venta = perder dinero.
- **CPA objetivo** = margen × (1 − margen objetivo). Lo que puedes pagar dejando utilidad.
- **ROAS de equilibrio** = precio / margen. ROAS objetivo = precio / CPA objetivo.
- **Costo máximo por conversación** (WhatsApp) = CPA objetivo × tasa de cierre.
- **Presupuesto para salir de aprendizaje** ≈ 50 conversiones/semana por conjunto → CPA objetivo × 50 / 7 por día. Si no alcanza, usa menos conjuntos (1-2), Advantage+ o un evento más arriba del embudo (AddToCart o mensajes) como primer paso.

## Cuando los números no dan
Propón, en este orden:
1. Subir el ticket: paquetes (2x, kit), envío gratis sobre un mínimo, upsell.
2. Valor de vida: si hay recompra, el CPA puede ser mayor al margen de la primera compra (justifícalo).
3. Bajar costos: proveedor, envío.
4. Optimizar a mensajes y cerrar por WhatsApp (tasa de cierre alta compensa).
5. Ser honesto: si con el presupuesto no se puede probar bien, decirlo.
