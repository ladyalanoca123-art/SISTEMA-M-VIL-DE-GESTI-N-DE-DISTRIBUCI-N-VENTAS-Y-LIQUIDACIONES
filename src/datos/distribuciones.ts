import { cliente, exigir } from './cliente'

export type EstadoDocumento = 'borrador' | 'confirmada' | 'anulada'

export interface Distribucion {
  id: string
  numero: number
  tienda_id: string
  total: number
  observacion: string | null
  estado: EstadoDocumento
  clave_operacion: string
  creado_por: string | null
  creado_en: string
  confirmado_en: string | null
  anulado_en: string | null
  motivo_anulacion: string | null
  version: number
  tiendas: { nombre: string } | null
}

export interface LineaDistribucion {
  id: string
  producto_id: string
  cantidad: number
  precio_unitario: number
  precio_lista?: number | null
  subtotal: number
  productos: { codigo: string; nombre: string; unidad: string } | null
}

export interface DistribucionConLineas extends Distribucion {
  detalle_distribucion: LineaDistribucion[]
}

export interface MercaderiaEnPoder {
  producto_id: string
  entregado: number
  vendido: number
  devuelto: number
  en_poder: number
  ultimo_movimiento: string
  productos: { codigo: string; nombre: string; unidad: string } | null
}

const COLUMNAS =
  'id, numero, tienda_id, total, observacion, estado, clave_operacion, creado_por, creado_en, confirmado_en, anulado_en, motivo_anulacion, version, tiendas(nombre)'

/** PostgREST devuelve los numeric como texto o número según el tamaño: se normalizan a número. */
function aNumero<T extends object>(fila: T, campos: (keyof T)[]): T {
  const copia = { ...fila }
  for (const c of campos) copia[c] = Number(copia[c]) as T[keyof T]
  return copia
}

export async function listarDistribuciones(tiendaId?: string): Promise<Distribucion[]> {
  let consulta = cliente().from('distribuciones').select(COLUMNAS).order('creado_en', { ascending: false }).limit(200)
  if (tiendaId) consulta = consulta.eq('tienda_id', tiendaId)
  const filas = exigir(await consulta) as unknown as Distribucion[]
  return filas.map((f) => aNumero(f, ['total']))
}

export async function obtenerDistribucion(id: string): Promise<DistribucionConLineas> {
  const fila = exigir(
    await cliente()
      .from('distribuciones')
      .select(
        `${COLUMNAS}, detalle_distribucion(id, producto_id, cantidad, precio_unitario, precio_lista, subtotal, productos(codigo, nombre, unidad))`,
      )
      .eq('id', id)
      .single(),
  ) as unknown as DistribucionConLineas
  return {
    ...aNumero(fila, ['total']),
    detalle_distribucion: fila.detalle_distribucion
      .map((l) => aNumero(l, ['cantidad', 'precio_unitario', 'subtotal', 'precio_lista']))
      .sort((a, b) => (a.productos?.nombre ?? '').localeCompare(b.productos?.nombre ?? '')),
  }
}

export async function mercaderiaEnPoder(tiendaId: string): Promise<MercaderiaEnPoder[]> {
  const filas = exigir(
    await cliente()
      .from('mercaderia_en_poder')
      .select('producto_id, entregado, vendido, devuelto, en_poder, ultimo_movimiento')
      .eq('tienda_id', tiendaId),
  ) as Omit<MercaderiaEnPoder, 'productos'>[]
  if (filas.length === 0) return []
  const productos = exigir(
    await cliente()
      .from('productos')
      .select('id, codigo, nombre, unidad')
      .in(
        'id',
        filas.map((f) => f.producto_id),
      ),
  ) as { id: string; codigo: string; nombre: string; unidad: string }[]
  const porId = new Map(productos.map((p) => [p.id, p]))
  return filas
    .map((f) => ({ ...aNumero(f, ['entregado', 'vendido', 'devuelto', 'en_poder']), productos: porId.get(f.producto_id) ?? null }))
    .filter((f) => f.entregado !== 0 || f.en_poder !== 0)
    .sort((a, b) => (a.productos?.nombre ?? '').localeCompare(b.productos?.nombre ?? ''))
}

export interface EnvioDistribucion {
  clave: string
  tiendaId: string
  lineas: { producto_id: string; cantidad: number; descuento?: { tipo: 'monto' | 'porcentaje'; valor: number } }[]
  observacion: string
  confirmar: boolean
  totalEsperado: number
  id?: string
  version?: number
  /** Solo en tiendas que deben todo lo entregado (venta en firme). */
  condicion?: 'contado' | 'credito' | null
  medioPagoId?: string | null
  referencia?: string
}

export async function guardarDistribucion(e: EnvioDistribucion): Promise<string> {
  return exigir(
    await cliente().rpc('guardar_distribucion', {
      p_clave: e.clave,
      p_tienda_id: e.tiendaId,
      p_lineas: e.lineas,
      p_observacion: e.observacion,
      p_confirmar: e.confirmar,
      p_total_esperado: e.confirmar ? e.totalEsperado : null,
      p_id: e.id ?? null,
      p_version: e.version ?? null,
      p_condicion_pago: e.confirmar ? (e.condicion ?? null) : null,
      p_medio_pago_id: e.confirmar && e.condicion === 'contado' ? (e.medioPagoId ?? null) : null,
      p_referencia: e.referencia ?? null,
    }),
  ) as string
}

export async function descartarBorrador(id: string): Promise<void> {
  exigir(await cliente().rpc('descartar_borrador_distribucion', { p_id: id }))
}

export async function anularDistribucion(id: string, motivo: string): Promise<void> {
  exigir(await cliente().rpc('anular_distribucion', { p_id: id, p_motivo: motivo }))
}
