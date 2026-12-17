import type { LiquidacionCompleta } from '../datos/liquidaciones'
import type { DatosNegocio } from '../datos/tipos'
import { TEXTO_BASE, textoGanancia, textoPeriodo } from '../paginas/liquidaciones/textos'
import { formatoCantidad, formatoFecha, formatoImporte, numeroDocumento } from './formato'

export interface ResumenProducto {
  producto_id: string
  codigo: string
  nombre: string
  unidad: string
  cantidad: number
  base: number
  empresa: number
  ganancia: number
}

/** Agrupa las líneas de la liquidación por producto. */
export function resumenPorProducto(l: LiquidacionCompleta): ResumenProducto[] {
  const mapa = new Map<string, ResumenProducto>()
  for (const x of l.detalle_liquidacion) {
    const r = mapa.get(x.producto_id) ?? {
      producto_id: x.producto_id,
      codigo: x.productos?.codigo ?? '',
      nombre: x.productos?.nombre ?? '',
      unidad: x.productos?.unidad ?? '',
      cantidad: 0,
      base: 0,
      empresa: 0,
      ganancia: 0,
    }
    r.cantidad += x.cantidad
    r.base = Math.round((r.base + x.monto_base) * 100) / 100
    r.empresa = Math.round((r.empresa + x.importe_empresa) * 100) / 100
    r.ganancia = Math.round((r.ganancia + x.ganancia) * 100) / 100
    mapa.set(x.producto_id, r)
  }
  return [...mapa.values()].sort((a, b) => a.codigo.localeCompare(b.codigo))
}

/** PDF de la liquidación (Capa 7): para enviarlo a la empresa o guardarlo. Solo de liquidaciones no anuladas. */
export async function crearPdfLiquidacion(l: LiquidacionCompleta, negocio: DatosNegocio): Promise<File> {
  if (l.estado === 'anulada') throw new Error('Una liquidación anulada no genera PDF')
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const moneda = negocio.moneda ?? ''
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const m = 14
  let y = 16
  const t = l.totales

  doc.setFont('helvetica', 'bold').setFontSize(14)
  doc.text(negocio.nombre || 'Liquidación', m, y)
  doc.setFont('helvetica', 'normal').setFontSize(8)
  const datos = [negocio.identificacion_fiscal, negocio.telefono, negocio.direccion].filter(Boolean).join(' · ')
  if (datos) doc.text(datos, m, (y += 5))

  doc.setFont('helvetica', 'bold').setFontSize(12)
  doc.text(`Liquidación ${l.estado === 'abierta' ? '(borrador para revisar)' : ''}`, m, (y += 10))
  doc.text(numeroDocumento('LIQ', l.numero), ancho - m, y, { align: 'right' })
  doc.setFont('helvetica', 'normal').setFontSize(9)
  doc.text(`Proveedor: ${l.proveedores?.nombre ?? ''}`, m, (y += 6))
  doc.text(`Período: ${textoPeriodo(l.desde, l.hasta)}`, m, (y += 5))
  doc.text(`Base: ${TEXTO_BASE[l.base_calculo]} · Ganancia: ${textoGanancia(l.tipo_ganancia, l.porcentaje_comision)}`, m, (y += 5))
  if (l.cerrado_en) doc.text(`Cerrada el ${formatoFecha(l.cerrado_en)}`, m, (y += 5))

  const col = [m, m + 82, m + 104, m + 132, m + 160]
  y += 9
  doc.setFont('helvetica', 'bold').setFontSize(8)
  doc.text('Producto', col[0], y)
  doc.text('Cantidad', col[1] + 18, y, { align: 'right' })
  doc.text('Monto base', col[2] + 24, y, { align: 'right' })
  doc.text('Para la empresa', col[3] + 26, y, { align: 'right' })
  doc.text('Ganancia', ancho - m, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  for (const r of resumenPorProducto(l)) {
    y += 5.5
    if (y > alto - 30) {
      doc.addPage()
      y = 16
    }
    doc.text(doc.splitTextToSize(`${r.codigo} · ${r.nombre}`, 78)[0] as string, col[0], y)
    doc.text(`${formatoCantidad(r.cantidad)} ${r.unidad}`, col[1] + 18, y, { align: 'right' })
    doc.text(formatoImporte(r.base, moneda), col[2] + 24, y, { align: 'right' })
    doc.text(formatoImporte(r.empresa, moneda), col[3] + 26, y, { align: 'right' })
    doc.text(formatoImporte(r.ganancia, moneda), ancho - m, y, { align: 'right' })
  }
  doc.line(m, (y += 3), ancho - m, y)
  const filas: [string, number][] = [
    ['Monto base', t?.total_base ?? 0],
    ['Para la empresa', t?.total_empresa ?? 0],
    ['Ganancia', t?.total_ganancia ?? 0],
    ['Pagado a la empresa', t?.pagado ?? 0],
    ['Saldo por pagar', t?.saldo ?? 0],
  ]
  for (const [nombre, valor] of filas) {
    const resaltar = nombre === 'Para la empresa' || nombre === 'Saldo por pagar'
    doc.setFont('helvetica', resaltar ? 'bold' : 'normal').setFontSize(resaltar ? 11 : 9)
    y += 6
    doc.text(nombre, ancho - m - 60, y)
    doc.text(formatoImporte(valor, moneda), ancho - m, y, { align: 'right' })
  }
  const pagos = l.pagos_empresa.filter((p) => p.estado === 'confirmado')
  if (pagos.length > 0) {
    doc.setFont('helvetica', 'bold').setFontSize(9)
    doc.text('Pagos a la empresa', m, (y += 10))
    doc.setFont('helvetica', 'normal').setFontSize(8)
    for (const p of pagos) {
      doc.text(`${formatoFecha(p.fecha)} · ${p.medios_pago?.nombre ?? ''}${p.referencia ? ` · ${p.referencia}` : ''}`, m, (y += 5))
      doc.text(formatoImporte(p.monto, moneda), ancho - m, y, { align: 'right' })
    }
  }
  return new File([doc.output('blob')], `${numeroDocumento('LIQ', l.numero)}.pdf`, { type: 'application/pdf' })
}
