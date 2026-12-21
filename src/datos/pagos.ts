import type { Perfil } from '../auth/tipos'
import { cliente, exigir } from './cliente'

const n = (v: unknown) => Number(v)

/** Ve deudas y pagos: el administrador y el operador con permiso de ver deudas o de registrar pagos (7.1). */
export function puedeVerPagos(u: Perfil | null): boolean {
  return Boolean(u?.activo && (u.rol === 'administrador' || u.puede_ver_deudas || u.puede_registrar_pagos))
}
export function puedeRegistrarPagos(u: Perfil | null): boolean {
  return Boolean(u?.activo && (u.rol === 'administrador' || u.puede_registrar_pagos))
}

export interface PagoDeVenta {
  aplicacion_id: string
  cobro_id: string
  numero_cobro: number
  fecha: string
  monto: number
  medio_pago_id: string
  referencia: string | null
  es_contado: boolean
  estado: 'confirmado' | 'anulado' | 'borrador'
  anulado_en: string | null
  motivo_anulacion: string | null
  numero_pago: number | null
}

export async function pagosDeVenta(ventaId: string): Promise<PagoDeVenta[]> {
  const filas = exigir(await cliente().from('pagos_venta').select('*').eq('venta_id', ventaId).order('fecha')) as PagoDeVenta[]
  return filas.map((f) => ({ ...f, monto: n(f.monto), numero_pago: f.numero_pago === null ? null : n(f.numero_pago) }))
}

export interface Cobro {
  id: string
  numero: number
  tienda_id: string
  fecha: string
  monto: number
  referencia: string | null
  venta_contado_id: string | null
  estado: 'confirmado' | 'anulado' | 'borrador'
  motivo_anulacion: string | null
  tiendas: { nombre: string } | null
  medios_pago: { nombre: string } | null
  aplicacion_cobro: { venta_id: string; anulado_en: string | null }[]
}

export async function listarCobros(tiendaId?: string): Promise<Cobro[]> {
  let q = cliente()
    .from('cobros')
    .select(
      'id, numero, tienda_id, fecha, monto, referencia, venta_contado_id, estado, motivo_anulacion, tiendas(nombre), medios_pago(nombre), aplicacion_cobro(venta_id, anulado_en)',
    )
    .order('fecha', { ascending: false })
    .limit(200)
  if (tiendaId) q = q.eq('tienda_id', tiendaId)
  return (exigir(await q) as unknown as Cobro[]).map((c) => ({ ...c, monto: n(c.monto) }))
}

export interface DeudaTienda {
  tienda_id: string
  deuda: number
  ventas_pendientes: number
  ventas_pago_parcial: number
  venta_pendiente_mas_antigua: string | null
}

export async function deudasTiendas(): Promise<DeudaTienda[]> {
  const filas = exigir(await cliente().from('deudas_tiendas').select('*')) as DeudaTienda[]
  return filas.map((f) => ({
    ...f,
    deuda: n(f.deuda),
    ventas_pendientes: n(f.ventas_pendientes),
    ventas_pago_parcial: n(f.ventas_pago_parcial),
  }))
}

export async function registrarPago(e: {
  clave: string
  ventaId: string
  monto: number
  medioPagoId: string
  referencia: string
}): Promise<string> {
  return exigir(
    await cliente().rpc('registrar_pago', {
      p_clave: e.clave,
      p_venta_id: e.ventaId,
      p_monto: e.monto,
      p_medio_pago_id: e.medioPagoId,
      p_referencia: e.referencia,
    }),
  ) as string
}

export async function anularPago(cobroId: string, motivo: string): Promise<void> {
  exigir(await cliente().rpc('anular_pago', { p_cobro_id: cobroId, p_motivo: motivo }))
}

export async function maxPagosPorVenta(): Promise<number | null> {
  const v = exigir(await cliente().rpc('max_pagos_por_venta'))
  return v === null ? null : n(v)
}

export async function guardarMaxPagos(max: number | null): Promise<void> {
  exigir(await cliente().rpc('guardar_max_pagos', { p_max: max }))
}

/** Devoluciones opcionales (D-08): el administrador las activa o desactiva. */
export async function devolucionesActivas(): Promise<boolean> {
  return Boolean(exigir(await cliente().rpc('devoluciones_activas')))
}

export async function activarDevoluciones(activas: boolean): Promise<void> {
  exigir(await cliente().rpc('activar_devoluciones', { p_activas: activas }))
}

export async function leerNumeroCobro(id: string): Promise<number> {
  const fila = exigir(await cliente().from('cobros').select('numero').eq('id', id).single()) as { numero: number }
  return n(fila.numero)
}
