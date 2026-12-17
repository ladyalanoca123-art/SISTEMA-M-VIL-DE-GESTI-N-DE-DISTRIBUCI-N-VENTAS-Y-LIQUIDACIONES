import type { DistribucionConLineas } from '../datos/distribuciones'
import type { DatosNegocio } from '../datos/tipos'
import { formatoCantidad, formatoFecha, formatoImporte, numeroDocumento } from './formato'

/**
 * Comprobante de entrega en PDF (Capa 4). Solo para distribuciones confirmadas:
 * un borrador no es una operación y no genera documento (Capa 1, 7.5).
 * jsPDF se carga solo cuando se pide el comprobante.
 */
export async function crearComprobanteEntrega(d: DistribucionConLineas, negocio: DatosNegocio): Promise<File> {
  if (d.estado !== 'confirmada') throw new Error('Solo una distribución confirmada tiene comprobante.')
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a5' })
  const moneda = negocio.moneda ?? ''
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const margen = 10
  let y = 14

  doc.setFont('helvetica', 'bold').setFontSize(13)
  doc.text(negocio.nombre || 'Comprobante de entrega', margen, y)
  doc.setFont('helvetica', 'normal').setFontSize(8)
  const datosNegocio = [negocio.identificacion_fiscal, negocio.telefono, negocio.direccion].filter(Boolean).join(' · ')
  if (datosNegocio) doc.text(datosNegocio, margen, (y += 5))

  doc.setFont('helvetica', 'bold').setFontSize(11)
  doc.text('Comprobante de entrega', margen, (y += 9))
  doc.text(numeroDocumento('DIS', d.numero), ancho - margen, y, { align: 'right' })
  doc.setFont('helvetica', 'normal').setFontSize(9)
  doc.text(`Tienda: ${d.tiendas?.nombre ?? ''}`, margen, (y += 6))
  doc.text(`Fecha: ${formatoFecha(d.confirmado_en)}`, margen, (y += 5))

  // Columnas: código, descripción, cantidad, precio, subtotal.
  const col = { codigo: margen, nombre: margen + 20, cantidad: ancho - 58, precio: ancho - 34, subtotal: ancho - margen }
  y += 8
  doc.setFont('helvetica', 'bold').setFontSize(8)
  doc.text('Código', col.codigo, y)
  doc.text('Descripción', col.nombre, y)
  doc.text('Cant.', col.cantidad, y, { align: 'right' })
  doc.text('Precio', col.precio, y, { align: 'right' })
  doc.text('Subtotal', col.subtotal, y, { align: 'right' })
  doc.line(margen, y + 1.5, ancho - margen, y + 1.5)
  doc.setFont('helvetica', 'normal')

  for (const l of d.detalle_distribucion) {
    const nombre = doc.splitTextToSize(l.productos?.nombre ?? '', col.cantidad - col.nombre - 12) as string[]
    if (y + 5 * nombre.length > alto - 30) {
      doc.addPage()
      y = 14
    }
    y += 5
    doc.text(l.productos?.codigo ?? '', col.codigo, y)
    doc.text(nombre, col.nombre, y)
    doc.text(`${formatoCantidad(l.cantidad)} ${l.productos?.unidad ?? ''}`, col.cantidad, y, { align: 'right' })
    doc.text(formatoImporte(l.precio_unitario), col.precio, y, { align: 'right' })
    doc.text(formatoImporte(l.subtotal), col.subtotal, y, { align: 'right' })
    y += 4 * (nombre.length - 1)
  }

  doc.line(margen, (y += 2.5), ancho - margen, y)
  doc.setFont('helvetica', 'bold').setFontSize(11)
  doc.text(`Total: ${formatoImporte(d.total, moneda)}`, ancho - margen, (y += 6), { align: 'right' })

  doc.setFont('helvetica', 'normal').setFontSize(8)
  if (d.observacion) {
    const obs = doc.splitTextToSize(`Observación: ${d.observacion}`, ancho - 2 * margen) as string[]
    doc.text(obs, margen, (y += 7))
    y += 4 * (obs.length - 1)
  }
  if (y > alto - 25) {
    doc.addPage()
    y = 14
  }
  doc.line(margen, alto - 18, margen + 55, alto - 18)
  doc.text('Recibí conforme', margen, alto - 14)

  const nombreArchivo = `${numeroDocumento('DIS', d.numero)}.pdf`
  return new File([doc.output('blob')], nombreArchivo, { type: 'application/pdf' })
}

/** Comparte el PDF (WhatsApp u otra app) si el celular lo permite; si no, lo descarga. */
export async function compartirODescargar(archivo: File): Promise<'compartido' | 'descargado'> {
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: archivo.name })
      return 'compartido'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'compartido'
    }
  }
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = archivo.name
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'descargado'
}
