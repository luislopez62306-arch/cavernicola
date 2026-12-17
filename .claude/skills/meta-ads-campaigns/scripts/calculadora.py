#!/usr/bin/env python3
"""Calculadora de economía de campaña para Meta Ads."""
import argparse


def main():
    p = argparse.ArgumentParser(description="Números clave de una campaña de Meta Ads")
    p.add_argument("--precio", type=float, required=True, help="Precio de venta promedio por pedido")
    p.add_argument("--costo", type=float, required=True, help="Costo total por pedido (producto, envío, comisiones)")
    p.add_argument("--presupuesto", type=float, default=0, help="Presupuesto diario disponible")
    p.add_argument("--moneda", default="", help="Moneda, p. ej. MXN, USD")
    p.add_argument("--margen-objetivo", type=float, default=0.3,
                   help="Fracción del margen a conservar como utilidad (0-1)")
    p.add_argument("--recompra", type=float, default=1.0, help="Compras promedio por cliente en 12 meses")
    p.add_argument("--tasa-cierre", type=float, default=0.2, help="Fracción de conversaciones que compran")
    a = p.parse_args()

    m = a.moneda
    margen = a.precio - a.costo
    if margen <= 0:
        print(f"⚠️  El costo ({a.costo}) es mayor o igual al precio ({a.precio}). Ninguna campaña puede ser rentable así.")
        return
    margen_vida = margen * a.recompra
    cpa_max = margen
    cpa_obj = margen * (1 - a.margen_objetivo)
    cpa_obj_vida = margen_vida * (1 - a.margen_objetivo)
    roas_eq = a.precio / cpa_max
    roas_obj = a.precio / cpa_obj
    costo_conv = cpa_obj * a.tasa_cierre
    presu_aprendizaje = cpa_obj * 50 / 7

    f = lambda x: f"{x:,.2f} {m}".strip()
    print("=== Números de la campaña ===")
    print(f"Margen bruto por pedido:        {f(margen)} ({margen / a.precio:.0%} del precio)")
    print(f"CPA máximo (equilibrio):        {f(cpa_max)}")
    print(f"CPA objetivo:                   {f(cpa_obj)}  (conservando {a.margen_objetivo:.0%} del margen)")
    if a.recompra > 1:
        print(f"CPA objetivo con recompra:      {f(cpa_obj_vida)}  ({a.recompra} compras/cliente)")
    print(f"ROAS de equilibrio:             {roas_eq:.2f}")
    print(f"ROAS objetivo:                  {roas_obj:.2f}")
    print(f"Costo máx. por conversación:    {f(costo_conv)}  (cierre {a.tasa_cierre:.0%})")
    print(f"Presupuesto diario p/aprendizaje (50 conv/semana por conjunto): {f(presu_aprendizaje)}")

    if a.presupuesto:
        ventas_dia = a.presupuesto / cpa_obj
        print(f"\nCon {f(a.presupuesto)}/día a CPA objetivo: ~{ventas_dia:.1f} ventas/día, "
              f"~{ventas_dia * 7:.0f}/semana")
        if a.presupuesto < presu_aprendizaje:
            print("⚠️  El presupuesto no alcanza para salir de aprendizaje optimizando a compra con un conjunto. "
                  "Usa 1 conjunto amplio, Advantage+, o optimiza a un evento previo (AddToCart / mensajes).")
        else:
            conjuntos = int(a.presupuesto // presu_aprendizaje)
            print(f"✅ Alcanza para ~{conjuntos} conjunto(s) optimizando a compra.")
    if margen / a.precio < 0.35:
        print("⚠️  Margen bajo (<35%). Considera subir ticket con paquetes o upsells antes de invertir fuerte.")


if __name__ == "__main__":
    main()
