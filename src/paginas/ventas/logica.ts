import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import type { CondicionPago } from '../../datos/ventas'
import { leerImporte } from '../../lib/formato'

/** Cantidad válida: mayor a cero y con 3 decimales como máximo. */
export function cantidadValida(texto: string): number | null {
  const n = leerImporte(texto)
  if (!Number.isFinite(n) || n <= 0) return null
  if (Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6) return null
  return n
}

/** Vacío o cero ("0", "0,", "0,00"): el producto no se lleva y no cuenta como error. */
export function sinCantidad(texto: string): boolean {
  return texto.trim() === '' || leerImporte(texto) === 0
}

/** "A", "A y B" o "A, B y 3 más", para nombrar productos en un aviso corto. */
export function nombrar(nombres: string[]): string {
  if (nombres.length <= 2) return nombres.join(' y ')
  return `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más`
}

/**
 * Barra con el total y el botón principal, siempre a la vista. Si queda muy poca altura (teclado abierto en
 * algunos celulares), pasa al final de la lista para no tapar los productos.
 */
export const CLASE_BARRA =
  'sticky bottom-20 z-10 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-lg lg:bottom-4 [@media(max-height:480px)]:static'

export interface ValorPago {
  condicion: CondicionPago | null
  medioPagoId: string
  referencia: string
}
export const PAGO_VACIO: ValorPago = { condicion: null, medioPagoId: '', referencia: '' }

/** Puede vender al crédito: el administrador, o el operador con permiso (RF-48, RF-56). */
export function usePuedeVenderCredito(): boolean {
  const { usuario } = useAuth()
  return esAdministrador(usuario) || Boolean(usuario?.activo && usuario.puede_vender_credito)
}

/** Motivo por el que no se puede confirmar el pago, o null si está completo. */
export function faltaEnPago(v: ValorPago): string | null {
  if (!v.condicion) return 'Elige si es al contado o al crédito.'
  if (v.condicion === 'contado' && !v.medioPagoId) return 'Elige el medio de pago.'
  return null
}
