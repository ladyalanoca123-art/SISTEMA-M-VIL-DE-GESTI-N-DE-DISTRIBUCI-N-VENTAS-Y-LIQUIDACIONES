import { cliente, exigir } from './cliente'
import type { EstadoDocumento } from './distribuciones'

export type CondicionPago = 'contado' | 'credito'
export type EstadoPago = 'pendiente' | 'pago_parcial' | 'pagado'

interface ProductoResumido {
  codigo: string
  nombre: string
  unidad: string
}

export interface Venta {
  id: string
  numero: number
  tienda_id: string
  condicion_pago: CondicionPago
  distribucion_id: string | null
  total: number
  observacion: string | null
  estado: EstadoDocumento
  creado_por: string | null
  creado_en: string
  confirmado_en: string | null
  anulado_en: string | null
  motivo_anulacion: string | null
  tiendas: { nombre: string } | null
  ventas_estado_pago: { pagado: number; saldo: number; estado_pago: EstadoPago } | null
}

export interface VentaConLineas extends Venta {
  detalle_venta: {
    id: string
    producto_id: string
    cantidad: number
    precio_unitario: number
    precio_lista?: number | null
    subtotal: number
    productos: ProductoResumido | null
  }[]
  cobros: { numero: number; monto: number; estado: string; referencia: string | null; medios_pago: { nombre: string } | null }[]
}

export interface Devolucion {
  id: string
  numero: number
  tienda_id: string
  total: number
  observacion: string | null
  estado: EstadoDocumento
  creado_en: string
  confirmado_en: string | null
  anulado_en: string | null
  motivo_anulacion: string | null
  tiendas: { nombre: string } | null
}

export interface DevolucionConLineas extends Devolucion {
  detalle_devolucion: {
    id: string
    producto_id: string
    cantidad: number
    precio_unitario: number
    subtotal: number
    productos: ProductoResumido | null
    motivos_devolucion: { nombre: string } | null
  }[]
}

const n = (v: unknown) => Number(v)

const COLUMNAS_VENTA =
  'id, numero, tienda_id, condicion_pago, distribucion_id, total, observacion, estado, creado_por, creado_en, confirmado_en, anulado_en, motivo_anulacion, tiendas(nombre)'

/** Agrega a cada venta su pagado, saldo y estado de pago, calculados en la base de datos. */
async function conEstadoPago<T extends Venta>(ventas: T[]): Promise<T[]> {
  if (ventas.length === 0) return ventas
  const filas = exigir(
    await cliente()
      .from('ventas_estado_pago')
      .select('venta_id, pagado, saldo, estado_pago')
      .in(
        'venta_id',
        ventas.map((v) => v.id),
      ),
  ) as { venta_id: string; pagado: unknown; saldo: unknown; estado_pago: EstadoPago }[]
  const porId = new Map(filas.map((f) => [f.venta_id, { pagado: n(f.pagado), saldo: n(f.saldo), estado_pago: f.estado_pago }]))
  return ventas.map((v) => ({ ...v, total: n(v.total), ventas_estado_pago: porId.get(v.id) ?? null }))
}

export async function listarVentas(tiendaId?: string): Promise<Venta[]> {
  let q = cliente().from('ventas').select(COLUMNAS_VENTA).order('creado_en', { ascending: false }).limit(200)
  if (tiendaId) q = q.eq('tienda_id', tiendaId)
  return conEstadoPago(exigir(await q) as unknown as Venta[])
}

export async function obtenerVenta(id: string): Promise<VentaConLineas> {
  const v = exigir(
    await cliente()
      .from('ventas')
      .select(
        `${COLUMNAS_VENTA}, detalle_venta(id, producto_id, cantidad, precio_unitario, precio_lista, subtotal, productos(codigo, nombre, unidad)), cobros!cobros_venta_contado_id_fkey(numero, monto, estado, referencia, medios_pago(nombre))`,
      )
      .eq('id', id)
      .single(),
  ) as unknown as VentaConLineas
  const [conEstado] = await conEstadoPago([v])
  return {
    ...conEstado,
    detalle_venta: v.detalle_venta.map((l) => ({
      ...l,
      cantidad: n(l.cantidad),
      precio_unitario: n(l.precio_unitario),
      precio_lista: l.precio_lista === null || l.precio_lista === undefined ? null : n(l.precio_lista),
      subtotal: n(l.subtotal),
    })),
    cobros: (v.cobros ?? []).map((c) => ({ ...c, monto: n(c.monto) })),
  }
}

/** Venta generada por una distribución (tiendas que deben todo lo entregado). */
export async function ventaDeDistribucion(distribucionId: string): Promise<{ id: string; numero: number; estado: EstadoDocumento } | null> {
  return exigir(await cliente().from('ventas').select('id, numero, estado').eq('distribucion_id', distribucionId).maybeSingle())
}

export interface EnvioVenta {
  clave: string
  tiendaId: string
  condicion: CondicionPago
  lineas: { producto_id: string; cantidad: number; descuento?: { tipo: 'monto' | 'porcentaje'; valor: number } }[]
  totalEsperado: number
  medioPagoId: string | null
  referencia: string
  observacion: string
}

export async function registrarVenta(e: EnvioVenta): Promise<string> {
  return exigir(
    await cliente().rpc('registrar_venta', {
      p_clave: e.clave,
      p_tienda_id: e.tiendaId,
      p_condicion: e.condicion,
      p_lineas: e.lineas,
      p_total_esperado: e.totalEsperado,
      p_medio_pago_id: e.condicion === 'contado' ? e.medioPagoId : null,
      p_referencia: e.referencia,
      p_observacion: e.observacion,
    }),
  ) as string
}

export async function anularVenta(id: string, motivo: string): Promise<void> {
  exigir(await cliente().rpc('anular_venta', { p_id: id, p_motivo: motivo }))
}

const COLUMNAS_DEVOLUCION =
  'id, numero, tienda_id, total, observacion, estado, creado_en, confirmado_en, anulado_en, motivo_anulacion, tiendas(nombre)'

export async function listarDevoluciones(tiendaId?: string): Promise<Devolucion[]> {
  let q = cliente().from('devoluciones').select(COLUMNAS_DEVOLUCION).order('creado_en', { ascending: false }).limit(200)
  if (tiendaId) q = q.eq('tienda_id', tiendaId)
  return (exigir(await q) as unknown as Devolucion[]).map((d) => ({ ...d, total: n(d.total) }))
}

export async function obtenerDevolucion(id: string): Promise<DevolucionConLineas> {
  const d = exigir(
    await cliente()
      .from('devoluciones')
      .select(
        `${COLUMNAS_DEVOLUCION}, detalle_devolucion(id, producto_id, cantidad, precio_unitario, subtotal, productos(codigo, nombre, unidad), motivos_devolucion(nombre))`,
      )
      .eq('id', id)
      .single(),
  ) as unknown as DevolucionConLineas
  return {
    ...d,
    total: n(d.total),
    detalle_devolucion: d.detalle_devolucion.map((l) => ({
      ...l,
      cantidad: n(l.cantidad),
      precio_unitario: n(l.precio_unitario),
      subtotal: n(l.subtotal),
    })),
  }
}

export async function registrarDevolucion(e: {
  clave: string
  tiendaId: string
  lineas: { producto_id: string; cantidad: number; motivo_id: string }[]
  observacion: string
}): Promise<string> {
  return exigir(
    await cliente().rpc('registrar_devolucion', {
      p_clave: e.clave,
      p_tienda_id: e.tiendaId,
      p_lineas: e.lineas,
      p_observacion: e.observacion,
    }),
  ) as string
}

export async function anularDevolucion(id: string, motivo: string): Promise<void> {
  exigir(await cliente().rpc('anular_devolucion', { p_id: id, p_motivo: motivo }))
}
