import {
  reporteDescuentos,
  reporteDeudas,
  reporteDevoluciones,
  reporteEstadoClientes,
  reporteGanancias,
  reporteGeneral,
  reportePagos,
  reportePorProducto,
  reportePorTienda,
  reporteVentas,
} from '../../datos/reportes'
import { numeroDocumento } from '../../lib/formato'
import type { TonoMonto } from '../../lib/montos'
import type { Reporte } from '../../lib/reporte'

/** Quién ve cada reporte (Capa 1, 5 y 7.1). */
export type Permiso = 'todos' | 'pagos' | 'admin'

export interface DefinicionReporte {
  tipo: string
  titulo: string
  descripcion: string
  permiso: Permiso
  /** false: el reporte es una foto de hoy y no usa el filtro de fechas. */
  usaPeriodo: boolean
  /** true: se pueden elegir tiendas (cada fila lleva su tienda_id). */
  eligeTiendas?: boolean
  cargar: (desde: string, hasta: string, subtitulo: string) => Promise<Reporte>
}

const TEXTO_PAGO: Record<string, string> = { pendiente: 'Pendiente', pago_parcial: 'Pago parcial', pagado: 'Pagado', al_dia: 'Al día' }
const hoy = () => `A hoy, ${new Date().toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}`

export const REPORTES: DefinicionReporte[] = [
  {
    tipo: 'general',
    titulo: 'General',
    descripcion: 'Entregado, vendido al contado y al crédito, devuelto, cobrado y pendiente.',
    permiso: 'todos',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => {
      const g = await reporteGeneral(desde, hasta)
      const filas: [string, number | null, TonoMonto?][] = [
        ['Entregado a tiendas', g.entregado],
        ['Vendido al contado', g.vendido_contado],
        ['Vendido al crédito', g.vendido_credito],
        ['Total vendido', g.vendido_total],
        ['Devuelto por tiendas', g.devuelto],
      ]
      if (g.cobrado !== null) {
        filas.push(
          ['Cobrado de ventas al contado', g.cobrado_contado, 'cobrado'],
          ['Cobrado en pagos de crédito', g.cobrado_cuotas, 'cobrado'],
          ['Total cobrado', g.cobrado, 'cobrado'],
          ['Pendiente de cobro (a hoy)', g.pendiente_cobro, 'pendiente'],
        )
      }
      return {
        titulo: 'Reporte general',
        subtitulo,
        columnas: [
          { clave: 'concepto', titulo: 'Concepto', tipo: 'texto' },
          { clave: 'valor', titulo: 'Importe', tipo: 'importe' },
        ],
        filas: filas.map(([concepto, valor, tono]) => ({ concepto, valor, tono })),
        notas: [
          `${g.ventas} ventas en el período. Lo vendido y lo cobrado se muestran por separado.`,
          ...(g.cobrado === null ? ['Cobrado y pendiente solo los ve quien tiene permiso de ver deudas o registrar pagos.'] : []),
        ],
      }
    },
  },
  {
    tipo: 'ventas',
    titulo: 'Ventas al contado y al crédito',
    descripcion: 'Cada venta con su condición, lo cobrado y lo pendiente.',
    permiso: 'todos',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => {
      const filas = await reporteVentas(desde, hasta)
      const conPagos = filas.some((f) => f.saldo !== null)
      return {
        titulo: 'Ventas al contado y al crédito',
        subtitulo,
        columnas: [
          { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
          { clave: 'venta', titulo: 'Venta', tipo: 'texto' },
          { clave: 'fecha', titulo: 'Fecha', tipo: 'fecha' },
          { clave: 'condicion', titulo: 'Condición', tipo: 'texto' },
          { clave: 'total', titulo: 'Total', tipo: 'importe', sumar: true },
          ...(conPagos
            ? ([
                { clave: 'pagado', titulo: 'Cobrado', tipo: 'importe', sumar: true, tono: 'cobrado' },
                { clave: 'saldo', titulo: 'Pendiente', tipo: 'importe', sumar: true, tono: 'pendiente' },
                { clave: 'estado', titulo: 'Estado', tipo: 'texto' },
              ] as const)
            : []),
        ],
        filas: filas.map((f) => ({
          tienda: f.tienda,
          venta: numeroDocumento('VEN', f.numero),
          fecha: f.fecha,
          condicion: f.condicion === 'contado' ? 'Contado' : 'Crédito',
          total: f.total,
          pagado: f.pagado,
          saldo: f.saldo,
          estado: f.estado_pago ? TEXTO_PAGO[f.estado_pago] : null,
        })),
      }
    },
  },
  {
    tipo: 'tiendas',
    titulo: 'Por tienda',
    descripcion: 'Lo entregado, vendido, devuelto, cobrado y la deuda de cada tienda. Puedes elegir cuáles sumar.',
    permiso: 'todos',
    usaPeriodo: true,
    eligeTiendas: true,
    cargar: async (desde, hasta, subtitulo) => {
      const filas = await reportePorTienda(desde, hasta)
      const conPagos = filas.some((f) => f.cobrado !== null)
      return {
        titulo: 'Reporte por tienda',
        subtitulo,
        columnas: [
          { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
          { clave: 'entregado', titulo: 'Entregado', tipo: 'importe', sumar: true },
          { clave: 'vendido_contado', titulo: 'Vendido contado', tipo: 'importe', sumar: true },
          { clave: 'vendido_credito', titulo: 'Vendido crédito', tipo: 'importe', sumar: true },
          { clave: 'devuelto', titulo: 'Devuelto', tipo: 'importe', sumar: true },
          ...(conPagos
            ? ([
                { clave: 'cobrado', titulo: 'Cobrado', tipo: 'importe', sumar: true, tono: 'cobrado' },
                { clave: 'deuda', titulo: 'Deuda a hoy', tipo: 'importe', sumar: true, tono: 'pendiente' },
              ] as const)
            : []),
        ],
        filas,
      }
    },
  },
  {
    tipo: 'productos',
    titulo: 'Por producto',
    descripcion: 'Cantidades y montos entregados, vendidos y devueltos de cada producto.',
    permiso: 'todos',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => ({
      titulo: 'Reporte por producto',
      subtitulo,
      columnas: [
        { clave: 'producto', titulo: 'Producto', tipo: 'texto' },
        { clave: 'unidad', titulo: 'Unidad', tipo: 'texto' },
        { clave: 'cantidad_entregada', titulo: 'Cant. entregada', tipo: 'cantidad' },
        { clave: 'cantidad_vendida', titulo: 'Cant. vendida', tipo: 'cantidad' },
        { clave: 'monto_vendido', titulo: 'Monto vendido', tipo: 'importe', sumar: true },
        { clave: 'cantidad_devuelta', titulo: 'Cant. devuelta', tipo: 'cantidad' },
        { clave: 'monto_devuelto', titulo: 'Monto devuelto', tipo: 'importe', sumar: true },
      ],
      filas: (await reportePorProducto(desde, hasta)).map((f) => ({ ...f, producto: `${f.codigo} · ${f.nombre}` })),
    }),
  },
  {
    tipo: 'devoluciones',
    titulo: 'Devoluciones',
    descripcion: 'Qué devolvió cada tienda y por qué motivo.',
    permiso: 'todos',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => ({
      titulo: 'Devoluciones',
      subtitulo,
      columnas: [
        { clave: 'fecha', titulo: 'Fecha', tipo: 'fecha' },
        { clave: 'documento', titulo: 'Devolución', tipo: 'texto' },
        { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
        { clave: 'producto', titulo: 'Producto', tipo: 'texto' },
        { clave: 'cantidad', titulo: 'Cantidad', tipo: 'cantidad' },
        { clave: 'monto', titulo: 'Monto', tipo: 'importe', sumar: true },
        { clave: 'motivo', titulo: 'Motivo', tipo: 'texto' },
      ],
      filas: (await reporteDevoluciones(desde, hasta)).map((f) => ({
        ...f,
        documento: numeroDocumento('DEV', f.numero),
        producto: `${f.codigo} · ${f.producto}`,
      })),
    }),
  },
  {
    tipo: 'deudas',
    titulo: 'Deudas por cliente y antigüedad',
    descripcion: 'Cuánto debe cada tienda, separado por los días desde cada venta.',
    permiso: 'pagos',
    usaPeriodo: false,
    cargar: async () => ({
      titulo: 'Deudas por cliente y antigüedad',
      subtitulo: hoy(),
      columnas: [
        { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
        { clave: 'deuda', titulo: 'Deuda', tipo: 'importe', sumar: true, tono: 'pendiente' },
        { clave: 'hasta_30', titulo: 'Hasta 30 días', tipo: 'importe', sumar: true, tono: 'pendiente' },
        { clave: 'de_31_a_60', titulo: '31 a 60 días', tipo: 'importe', sumar: true, tono: 'pendiente' },
        { clave: 'de_61_a_90', titulo: '61 a 90 días', tipo: 'importe', sumar: true, tono: 'pendiente' },
        { clave: 'mas_de_90', titulo: 'Más de 90 días', tipo: 'importe', sumar: true, tono: 'pendiente' },
        { clave: 'ventas_pendientes', titulo: 'Ventas con saldo', tipo: 'entero' },
      ],
      filas: await reporteDeudas(),
      notas: ['Los días se cuentan desde que se confirmó cada venta. Son solo para leer la antigüedad: no hay fechas de vencimiento.'],
    }),
  },
  {
    tipo: 'clientes',
    titulo: 'Clientes con pago parcial y al día',
    descripcion: 'Qué tiendas pagaron en parte, cuáles no pagaron y cuáles están al día.',
    permiso: 'pagos',
    usaPeriodo: false,
    cargar: async () => ({
      titulo: 'Clientes con pago parcial y al día',
      subtitulo: hoy(),
      columnas: [
        { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
        { clave: 'estado_texto', titulo: 'Estado', tipo: 'texto' },
        { clave: 'deuda', titulo: 'Deuda', tipo: 'importe', sumar: true, tono: 'pendiente' },
        { clave: 'ventas_credito', titulo: 'Ventas al crédito', tipo: 'entero' },
        { clave: 'ventas_pago_parcial', titulo: 'Con pago parcial', tipo: 'entero' },
        { clave: 'ultimo_pago', titulo: 'Último pago', tipo: 'fecha' },
      ],
      filas: (await reporteEstadoClientes()).map((f) => ({ ...f, estado_texto: TEXTO_PAGO[f.estado] })),
    }),
  },
  {
    tipo: 'pagos',
    titulo: 'Pagos por cliente y por venta',
    descripcion: 'Cada pago recibido, con su tienda, su venta y su número de pago.',
    permiso: 'pagos',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => ({
      titulo: 'Pagos por cliente y por venta',
      subtitulo,
      columnas: [
        { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
        { clave: 'venta', titulo: 'Venta', tipo: 'texto' },
        { clave: 'pago', titulo: 'Pago', tipo: 'texto' },
        { clave: 'fecha', titulo: 'Fecha', tipo: 'fecha' },
        { clave: 'medio', titulo: 'Medio', tipo: 'texto' },
        { clave: 'monto', titulo: 'Monto', tipo: 'importe', sumar: true, tono: 'cobrado' },
      ],
      filas: (await reportePagos(desde, hasta)).map((f) => ({
        ...f,
        venta: numeroDocumento('VEN', f.numero_venta),
        pago: f.es_contado ? 'Contado' : `Pago n.º ${f.numero_pago ?? ''}`,
      })),
    }),
  },
  {
    tipo: 'ganancias',
    titulo: 'Ganancias',
    descripcion: 'Ganancia liquidada y estimada por proveedor.',
    permiso: 'admin',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => {
      const filas = await reporteGanancias(desde, hasta)
      const sinDato = filas.some((f) => f.base_sin_dato > 0)
      return {
        titulo: 'Ganancias',
        subtitulo,
        columnas: [
          { clave: 'proveedor', titulo: 'Proveedor', tipo: 'texto' },
          { clave: 'ganancia_liquidada', titulo: 'Ganancia liquidada', tipo: 'importe', sumar: true, tono: 'cobrado' },
          { clave: 'ganancia_estimada', titulo: 'Ganancia estimada', tipo: 'importe', sumar: true, tono: 'cobrado' },
          { clave: 'total', titulo: 'Total', tipo: 'importe', sumar: true, tono: 'cobrado' },
          { clave: 'base_sin_dato', titulo: 'Monto sin dato', tipo: 'importe', sumar: true },
        ],
        filas: filas.map((f) => ({ ...f, total: Math.round((f.ganancia_liquidada + f.ganancia_estimada) * 100) / 100 })),
        notas: [
          'Liquidada: la que ya está en liquidaciones vigentes. Estimada: la de documentos del período que aún no se liquidaron, con la regla que hoy tiene cada proveedor.',
          ...(sinDato
            ? [
                'Monto sin dato: lo que no se puede estimar porque falta el costo del producto, el proveedor no tiene forma de liquidar definida o se liquida por lo cobrado (D-22).',
              ]
            : []),
        ],
      }
    },
  },
  {
    tipo: 'descuentos',
    titulo: 'Descuentos por cliente',
    descripcion: 'Cuánto se dejó de cobrar a cada tienda por precios especiales y descuentos.',
    permiso: 'admin',
    usaPeriodo: true,
    cargar: async (desde, hasta, subtitulo) => ({
      titulo: 'Descuentos por cliente',
      subtitulo,
      columnas: [
        { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
        { clave: 'producto', titulo: 'Producto', tipo: 'texto' },
        { clave: 'cantidad', titulo: 'Cantidad', tipo: 'cantidad' },
        { clave: 'monto_lista', titulo: 'A precio de lista', tipo: 'importe', sumar: true },
        { clave: 'monto_cobrado', titulo: 'Vendido', tipo: 'importe', sumar: true },
        { clave: 'descuento', titulo: 'Descuento', tipo: 'importe', sumar: true },
      ],
      filas: await reporteDescuentos(desde, hasta),
      notas: ['Solo ventas confirmadas del período con un precio distinto al de lista.'],
    }),
  },
]
