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
