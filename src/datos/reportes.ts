import { cliente, exigir } from './cliente'

/** Convierte a número los campos numéricos que la base de datos devuelve como texto. */
function numeros<T extends Record<string, unknown>>(filas: T[], campos: (keyof T)[]): T[] {
  return filas.map((f) => {
    const r = { ...f }
    for (const c of campos) if (r[c] !== null && r[c] !== undefined) (r as Record<keyof T, unknown>)[c] = Number(r[c])
    return r
  })
}

async function llamar<T extends Record<string, unknown>>(
  funcion: string,
  params: Record<string, unknown>,
  campos: (keyof T)[],
): Promise<T[]> {
  return numeros(exigir(await cliente().rpc(funcion, params)) as T[], campos)
}

const periodo = (desde: string, hasta: string) => ({ p_desde: desde, p_hasta: hasta })

export interface General extends Record<string, unknown> {
  entregado: number
  vendido_contado: number
  vendido_credito: number
  vendido_total: number
  ventas: number
  devuelto: number
  cobrado: number | null
  cobrado_contado: number | null
  cobrado_cuotas: number | null
  pendiente_cobro: number | null
  tiendas_con_deuda: number | null
}
export const reporteGeneral = async (desde: string, hasta: string): Promise<General> =>
  (
    await llamar<General>('reporte_general', periodo(desde, hasta), [
      'entregado',
      'vendido_contado',
      'vendido_credito',
      'vendido_total',
      'devuelto',
      'cobrado',
      'cobrado_contado',
      'cobrado_cuotas',
      'pendiente_cobro',
    ])
  )[0]

export interface PorTienda extends Record<string, unknown> {
  tienda_id: string
  tienda: string
  entregado: number
  vendido_contado: number
  vendido_credito: number
  devuelto: number
  cobrado: number | null
  deuda: number | null
}
export const reportePorTienda = (desde: string, hasta: string) =>
  llamar<PorTienda>('reporte_por_tienda', periodo(desde, hasta), [
    'entregado',
    'vendido_contado',
    'vendido_credito',
    'devuelto',
    'cobrado',
    'deuda',
  ])

export interface PorProducto extends Record<string, unknown> {
  producto_id: string
  codigo: string
  nombre: string
  unidad: string
  cantidad_entregada: number
  monto_entregado: number
  cantidad_vendida: number
  monto_vendido: number
  cantidad_devuelta: number
  monto_devuelto: number
}
export const reportePorProducto = (desde: string, hasta: string) =>
  llamar<PorProducto>('reporte_por_producto', periodo(desde, hasta), [
    'cantidad_entregada',
    'monto_entregado',
    'cantidad_vendida',
    'monto_vendido',
    'cantidad_devuelta',
    'monto_devuelto',
  ])

export interface DeudaAntiguedad extends Record<string, unknown> {
  tienda_id: string
  tienda: string
  deuda: number
  hasta_30: number
  de_31_a_60: number
  de_61_a_90: number
  mas_de_90: number
  ventas_pendientes: number
  ventas_pago_parcial: number
  dias_venta_mas_antigua: number
}
export const reporteDeudas = () =>
  llamar<DeudaAntiguedad>('reporte_deudas_antiguedad', {}, ['deuda', 'hasta_30', 'de_31_a_60', 'de_61_a_90', 'mas_de_90'])

export interface EstadoCliente extends Record<string, unknown> {
  tienda_id: string
  tienda: string
  estado: 'pago_parcial' | 'pendiente' | 'al_dia'
  deuda: number
  ventas_credito: number
  ventas_pago_parcial: number
  ventas_pendientes: number
  ultimo_pago: string | null
}
export const reporteEstadoClientes = () => llamar<EstadoCliente>('reporte_estado_clientes', {}, ['deuda'])

export interface PagoReporte extends Record<string, unknown> {
  cobro_id: string
  numero: number
  fecha: string
  tienda_id: string
  tienda: string
  venta_id: string
  numero_venta: number
  numero_pago: number | null
  es_contado: boolean
  medio: string
  referencia: string | null
  monto: number
}
export const reportePagos = (desde: string, hasta: string) => llamar<PagoReporte>('reporte_pagos', periodo(desde, hasta), ['monto'])

export interface DevolucionReporte extends Record<string, unknown> {
  devolucion_id: string
  numero: number
  fecha: string
  tienda: string
  codigo: string
  producto: string
  unidad: string
  cantidad: number
  monto: number
  motivo: string
}
export const reporteDevoluciones = (desde: string, hasta: string) =>
  llamar<DevolucionReporte>('reporte_devoluciones', periodo(desde, hasta), ['cantidad', 'monto'])

export interface GananciaProveedor extends Record<string, unknown> {
  proveedor_id: string
  proveedor: string
  base_liquidacion: string | null
  tipo_ganancia: string | null
  porcentaje_comision: number | null
  base_liquidada: number
  ganancia_liquidada: number
  base_pendiente: number
  ganancia_estimada: number
  base_sin_dato: number
}
export const reporteGanancias = (desde: string, hasta: string) =>
  llamar<GananciaProveedor>('reporte_ganancias', periodo(desde, hasta), [
    'porcentaje_comision',
    'base_liquidada',
    'ganancia_liquidada',
    'base_pendiente',
    'ganancia_estimada',
    'base_sin_dato',
  ])

export interface DescuentoCliente extends Record<string, unknown> {
  tienda_id: string
  tienda: string
  codigo: string
  producto: string
  cantidad: number
  monto_lista: number
  monto_cobrado: number
  descuento: number
}
export const reporteDescuentos = (desde: string, hasta: string) =>
  llamar<DescuentoCliente>('reporte_descuentos', periodo(desde, hasta), ['cantidad', 'monto_lista', 'monto_cobrado', 'descuento'])

export interface Alerta extends Record<string, unknown> {
  tipo: 'borradores' | 'liquidaciones_abiertas' | 'deuda_antigua'
  cantidad: number
  detalle: string | null
}
export const alertasInicio = () => llamar<Alerta>('alertas_inicio', {}, ['cantidad'])

export interface Movimiento extends Record<string, unknown> {
  tipo: 'distribucion' | 'venta' | 'devolucion' | 'pago'
  documento_id: string
  numero: number
  fecha: string
  tienda: string
  monto: number
  detalle: string | null
}
export const ultimosMovimientos = () => llamar<Movimiento>('ultimos_movimientos', { p_limite: 10 }, ['monto'])

export interface VentaReporte extends Record<string, unknown> {
  id: string
  numero: number
  fecha: string
  tienda: string
  condicion: string
  total: number
  pagado: number | null
  saldo: number | null
  estado_pago: string | null
}
/** Ventas del período al contado y al crédito, con lo cobrado y lo pendiente de cada una (si hay permiso). */
export async function reporteVentas(desde: string, hasta: string): Promise<VentaReporte[]> {
  const ventas = exigir(
    await cliente()
      .from('ventas')
      .select('id, numero, confirmado_en, condicion_pago, total, tiendas(nombre)')
      .eq('estado', 'confirmada')
      .gte('confirmado_en', desde)
      .lt('confirmado_en', hasta)
      .order('confirmado_en'),
  ) as unknown as {
    id: string
    numero: number
    confirmado_en: string
    condicion_pago: string
    total: unknown
    tiendas: { nombre: string } | null
  }[]
  const estados = new Map<string, { pagado: number; saldo: number; estado_pago: string }>()
  for (let i = 0; i < ventas.length; i += 150) {
    const ids = ventas.slice(i, i + 150).map((v) => v.id)
    const filas = exigir(await cliente().from('ventas_estado_pago').select('venta_id, pagado, saldo, estado_pago').in('venta_id', ids)) as {
      venta_id: string
      pagado: unknown
      saldo: unknown
      estado_pago: string
    }[]
    for (const f of filas) estados.set(f.venta_id, { pagado: Number(f.pagado), saldo: Number(f.saldo), estado_pago: f.estado_pago })
  }
  return ventas.map((v) => {
    const e = estados.get(v.id)
    return {
      id: v.id,
      numero: v.numero,
      fecha: v.confirmado_en,
      tienda: v.tiendas?.nombre ?? '',
      condicion: v.condicion_pago,
      total: Number(v.total),
      pagado: e?.pagado ?? null,
      saldo: e?.saldo ?? null,
      estado_pago: e?.estado_pago ?? null,
    }
  })
}
