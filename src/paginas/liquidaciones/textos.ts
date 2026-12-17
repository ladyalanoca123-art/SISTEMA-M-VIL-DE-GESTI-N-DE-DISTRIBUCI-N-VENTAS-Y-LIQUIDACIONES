import type { BaseLiquidacion, EstadoLiquidacion, EstadoPagoLiquidacion, TipoGanancia } from '../../datos/liquidaciones'

export const TEXTO_BASE: Record<BaseLiquidacion, string> = {
  vendido: 'Por lo vendido',
  entregado: 'Por lo entregado',
  cobrado: 'Por lo cobrado',
  recibido: 'Por lo recibido',
}

export const AYUDA_BASE: Record<BaseLiquidacion, string> = {
  vendido: 'Se le debe a la empresa cuando la tienda vende, aunque todavía no haya pagado.',
  entregado: 'Se le debe a la empresa todo lo que se deja en las tiendas, se venda o no.',
  cobrado: 'Se le debe solo cuando la tienda paga. Todavía no se puede liquidar así: falta decidir cómo se reparte un pago parcial (D-22).',
  recibido: 'No aplica: la mercadería va directo a las tiendas.',
}

export function textoGanancia(tipo: TipoGanancia, porcentaje: number | null): string {
  if (tipo === 'margen') return 'Margen: precio de venta menos costo de la empresa'
  return `Comisión del ${String(porcentaje ?? '').replace('.', ',')} %`
}

export const TEXTO_ESTADO: Record<EstadoLiquidacion, string> = { abierta: 'Abierta', cerrada: 'Cerrada', anulada: 'Anulada' }
export const TEXTO_PAGO: Record<EstadoPagoLiquidacion, string> = {
  sin_pagos: 'Sin pagos',
  pagada_parcialmente: 'Pagada en parte',
  pagada: 'Pagada',
}

/** Período legible: "1 dic 2026 al 15 dic 2026" (hasta es exclusivo: se muestra el día anterior). */
export function textoPeriodo(desde: string, hasta: string): string {
  const fin = new Date(new Date(hasta).getTime() - 1)
  const dia = (d: Date) => d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })
  return `${dia(new Date(desde))} al ${dia(fin)}`
}
