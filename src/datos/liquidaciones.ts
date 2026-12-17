import { cliente, exigir } from './cliente'
import { ErrorDatos } from './errores'

const n = (v: unknown) => Number(v)

export type BaseLiquidacion = 'vendido' | 'cobrado' | 'entregado' | 'recibido'
export type TipoGanancia = 'margen' | 'comision'
export type EstadoLiquidacion = 'abierta' | 'cerrada' | 'anulada'
export type EstadoPagoLiquidacion = 'sin_pagos' | 'pagada_parcialmente' | 'pagada'

/** Forma de liquidar con cada proveedor (solo la lee el administrador). */
export interface ConfigLiquidacion {
  id: string
  base_liquidacion: BaseLiquidacion | null
  tipo_ganancia: TipoGanancia | null
  porcentaje_comision: number | null
}

export async function configuracionesLiquidacion(): Promise<ConfigLiquidacion[]> {
  const filas = exigir(await cliente().rpc('proveedores_liquidacion')) as ConfigLiquidacion[]
  return filas.map((f) => ({ ...f, porcentaje_comision: f.porcentaje_comision === null ? null : n(f.porcentaje_comision) }))
}

export async function configurarLiquidacion(c: {
  proveedorId: string
  base: BaseLiquidacion | null
  tipo: TipoGanancia | null
  porcentaje: number | null
}): Promise<void> {
  exigir(
    await cliente().rpc('configurar_liquidacion_proveedor', {
      p_proveedor_id: c.proveedorId,
      p_base: c.base,
      p_tipo_ganancia: c.tipo,
      p_porcentaje: c.tipo === 'comision' ? c.porcentaje : null,
    }),
  )
}

export interface TotalesLiquidacion {
  total_base: number
  total_empresa: number
  total_ganancia: number
  lineas: number
  pagado: number
  saldo: number
  estado_pago: EstadoPagoLiquidacion | null
}

export interface Liquidacion {
  id: string
  numero: number
  proveedor_id: string
  desde: string
  hasta: string
  base_calculo: BaseLiquidacion
  tipo_ganancia: TipoGanancia
  porcentaje_comision: number | null
  observacion: string | null
  estado: EstadoLiquidacion
  creado_en: string
  cerrado_en: string | null
  anulado_en: string | null
  motivo_anulacion: string | null
  proveedores: { nombre: string } | null
  totales: TotalesLiquidacion | null
}

export interface LineaLiquidacion {
  id: string
  origen_tipo: string
  documento_numero: number
  fecha: string
  producto_id: string
  cantidad: number
  monto_base: number
  costo_unitario: number | null
  importe_empresa: number
  ganancia: number
  productos: { codigo: string; nombre: string; unidad: string } | null
}

export interface PagoEmpresa {
  id: string
  numero: number
  fecha: string
  monto: number
  referencia: string | null
  estado: 'confirmado' | 'anulado'
  motivo_anulacion: string | null
  medios_pago: { nombre: string } | null
}

export interface LiquidacionCompleta extends Liquidacion {
  detalle_liquidacion: LineaLiquidacion[]
  pagos_empresa: PagoEmpresa[]
}

const COLUMNAS =
  'id, numero, proveedor_id, desde, hasta, base_calculo, tipo_ganancia, porcentaje_comision, observacion, estado, creado_en, cerrado_en, anulado_en, motivo_anulacion, proveedores(nombre)'

async function conTotales<T extends Liquidacion>(filas: T[]): Promise<T[]> {
  if (filas.length === 0) return filas
  const totales = exigir(
    await cliente()
      .from('liquidaciones_estado')
      .select('*')
      .in(
        'liquidacion_id',
        filas.map((f) => f.id),
      ),
  ) as (Record<keyof TotalesLiquidacion, unknown> & { liquidacion_id: string })[]
  const porId = new Map(
    totales.map((t) => [
      t.liquidacion_id,
      {
        total_base: n(t.total_base),
        total_empresa: n(t.total_empresa),
        total_ganancia: n(t.total_ganancia),
        lineas: n(t.lineas),
        pagado: n(t.pagado),
        saldo: n(t.saldo),
        estado_pago: t.estado_pago as EstadoPagoLiquidacion | null,
      },
    ]),
  )
  return filas.map((f) => ({
    ...f,
    porcentaje_comision: f.porcentaje_comision === null ? null : n(f.porcentaje_comision),
    totales: porId.get(f.id) ?? null,
  }))
}

export async function listarLiquidaciones(): Promise<Liquidacion[]> {
  const filas = exigir(await cliente().from('liquidaciones').select(COLUMNAS).order('creado_en', { ascending: false }).limit(200))
  return conTotales(filas as unknown as Liquidacion[])
}

export async function obtenerLiquidacion(id: string): Promise<LiquidacionCompleta> {
  const fila = exigir(
    await cliente()
      .from('liquidaciones')
      .select(
        `${COLUMNAS}, detalle_liquidacion(id, origen_tipo, documento_numero, fecha, producto_id, cantidad, monto_base, costo_unitario, importe_empresa, ganancia, productos(codigo, nombre, unidad)), pagos_empresa(id, numero, fecha, monto, referencia, estado, motivo_anulacion, medios_pago(nombre))`,
      )
      .eq('id', id)
      .single(),
  ) as unknown as LiquidacionCompleta
  const [conT] = await conTotales([fila])
  return {
    ...conT,
    detalle_liquidacion: fila.detalle_liquidacion
      .map((l) => ({
        ...l,
        cantidad: n(l.cantidad),
        monto_base: n(l.monto_base),
        costo_unitario: l.costo_unitario === null ? null : n(l.costo_unitario),
        importe_empresa: n(l.importe_empresa),
        ganancia: n(l.ganancia),
      }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.documento_numero - b.documento_numero),
    pagos_empresa: fila.pagos_empresa.map((p) => ({ ...p, monto: n(p.monto) })).sort((a, b) => a.fecha.localeCompare(b.fecha)),
  }
}

export interface ProductoSinCosto {
  producto_id: string
  codigo: string
  nombre: string
}

/** Error de "falta el costo": trae la lista de productos que lo necesitan. */
export function productosSinCosto(error: unknown): ProductoSinCosto[] | null {
  if (!(error instanceof ErrorDatos) || error.code !== 'SDV02' || !error.detalle) return null
  try {
    return JSON.parse(error.detalle) as ProductoSinCosto[]
  } catch {
    return null
  }
}

export async function generarLiquidacion(e: {
  clave: string
  proveedorId: string
  desde: string
  hasta: string
  costos: Record<string, number>
  observacion: string
}): Promise<string> {
  return exigir(
    await cliente().rpc('generar_liquidacion', {
      p_clave: e.clave,
      p_proveedor_id: e.proveedorId,
      p_desde: e.desde,
      p_hasta: e.hasta,
      p_costos: e.costos,
      p_observacion: e.observacion,
    }),
  ) as string
}

export async function cerrarLiquidacion(id: string): Promise<void> {
  exigir(await cliente().rpc('cerrar_liquidacion', { p_id: id }))
}

export async function anularLiquidacion(id: string, motivo: string): Promise<void> {
  exigir(await cliente().rpc('anular_liquidacion', { p_id: id, p_motivo: motivo }))
}

export async function registrarPagoEmpresa(e: {
  clave: string
  liquidacionId: string
  monto: number
  medioPagoId: string
  referencia: string
}): Promise<string> {
  return exigir(
    await cliente().rpc('registrar_pago_empresa', {
      p_clave: e.clave,
      p_liquidacion_id: e.liquidacionId,
      p_monto: e.monto,
      p_medio_pago_id: e.medioPagoId,
      p_referencia: e.referencia,
    }),
  ) as string
}

export async function anularPagoEmpresa(id: string, motivo: string): Promise<void> {
  exigir(await cliente().rpc('anular_pago_empresa', { p_id: id, p_motivo: motivo }))
}

export async function porPagarEmpresa(): Promise<{ proveedor_id: string; por_pagar: number }[]> {
  const filas = exigir(await cliente().from('por_pagar_empresa').select('proveedor_id, por_pagar')) as {
    proveedor_id: string
    por_pagar: unknown
  }[]
  return filas.map((f) => ({ proveedor_id: f.proveedor_id, por_pagar: n(f.por_pagar) }))
}
