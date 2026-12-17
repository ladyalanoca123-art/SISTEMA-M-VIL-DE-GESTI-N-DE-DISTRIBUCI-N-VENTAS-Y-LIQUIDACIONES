import type { DatosNegocio } from '../datos/tipos'
import { formatoFecha, formatoImporte, numeroDocumento } from './formato'

/** Los 6 datos que se muestran después de cada pago (RF-52). */
export interface ResumenPago {
  cobroId: string
  numeroCobro: number
  numeroPago: number | null
  fecha: string
  tienda: string
  numeroVenta: number
  medio: string
  referencia: string | null
  importeOriginal: number
  pagadoAntes: number
  pagoActual: number
  totalPagado: number
  saldo: number
  estado: string
}

/** Comprobante de pago en PDF para compartir por WhatsApp (RF-27). Solo de pagos confirmados. */
export async function crearComprobantePago(r: ResumenPago, negocio: DatosNegocio): Promise<File> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a6' })
  const moneda = negocio.moneda ?? ''
  const ancho = doc.internal.pageSize.getWidth()
  const m = 8
  let y = 12

  doc.setFont('helvetica', 'bold').setFontSize(12)
  doc.text(negocio.nombre || 'Comprobante de pago', m, y)
  doc.setFont('helvetica', 'normal').setFontSize(7)
  const datos = [negocio.identificacion_fiscal, negocio.telefono, negocio.direccion].filter(Boolean).join(' · ')
  if (datos) doc.text(doc.splitTextToSize(datos, ancho - 2 * m) as string[], m, (y += 4))

  doc.setFont('helvetica', 'bold').setFontSize(10)
  doc.text('Comprobante de pago', m, (y += 8))
  doc.text(numeroDocumento('COB', r.numeroCobro), ancho - m, y, { align: 'right' })
  doc.setFont('helvetica', 'normal').setFontSize(8)
  doc.text(`Tienda: ${r.tienda}`, m, (y += 6))
  doc.text(`Venta: ${numeroDocumento('VEN', r.numeroVenta)}${r.numeroPago ? ` · Pago n.º ${r.numeroPago}` : ''}`, m, (y += 4.5))
  doc.text(`Fecha: ${formatoFecha(r.fecha)}`, m, (y += 4.5))
  doc.text(`Medio de pago: ${r.medio}${r.referencia ? ` · ${r.referencia}` : ''}`, m, (y += 4.5))

  y += 3
  const filas: [string, number][] = [
    ['Importe original de la venta', r.importeOriginal],
    ['Pagado anteriormente', r.pagadoAntes],
    ['Este pago', r.pagoActual],
    ['Total pagado', r.totalPagado],
    ['Saldo pendiente', r.saldo],
  ]
  for (const [nombre, valor] of filas) {
    const resaltar = nombre === 'Este pago' || nombre === 'Saldo pendiente'
    doc.setFont('helvetica', resaltar ? 'bold' : 'normal').setFontSize(resaltar ? 10 : 9)
    y += 6
    doc.text(nombre, m, y)
    doc.text(formatoImporte(valor, moneda), ancho - m, y, { align: 'right' })
  }
  doc.setFont('helvetica', 'bold').setFontSize(10)
  doc.text(`Estado: ${r.estado}`, m, (y += 8))

  return new File([doc.output('blob')], `${numeroDocumento('COB', r.numeroCobro)}.pdf`, { type: 'application/pdf' })
}
