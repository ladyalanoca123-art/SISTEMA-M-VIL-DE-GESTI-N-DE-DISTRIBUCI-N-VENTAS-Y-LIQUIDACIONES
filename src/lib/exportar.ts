import type { DatosNegocio } from '../datos/tipos'
import { formatoCantidad, formatoFecha, formatoImporte } from './formato'
import { nombreArchivo, totales, type Columna, type Reporte, type Valor } from './reporte'

export function textoCelda(c: Columna, v: Valor, moneda: string): string {
  if (v === null || v === undefined || v === '') return '—'
  switch (c.tipo) {
    case 'importe':
      return formatoImporte(Number(v), moneda)
    case 'cantidad':
      return formatoCantidad(Number(v))
    case 'entero':
      return String(v)
    case 'fecha':
      return formatoFecha(String(v))
    default:
      return String(v)
  }
}

/** Reporte en PDF (jsPDF se carga solo al exportar). Horizontal si tiene muchas columnas. */
export async function reporteEnPdf(r: Reporte, negocio: DatosNegocio): Promise<File> {
  const { jsPDF } = await import('jspdf')
  const horizontal = r.columnas.length > 5
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: horizontal ? 'landscape' : 'portrait' })
  const moneda = negocio.moneda ?? ''
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const m = 12
  const util = ancho - 2 * m
  // La primera columna de texto lleva más espacio.
  const pesos = r.columnas.map((c, i) => (c.tipo === 'texto' && i === 0 ? 2.2 : c.tipo === 'texto' ? 1.4 : 1))
  const total = pesos.reduce((a, b) => a + b, 0)
  const anchos = pesos.map((p) => (p / total) * util)
  const x0 = anchos.map((_, i) => m + anchos.slice(0, i).reduce((a, b) => a + b, 0))
  const derecha = (c: Columna) => c.tipo !== 'texto' && c.tipo !== 'fecha'
  let y = 14

  const encabezado = () => {
    doc.setFont('helvetica', 'bold').setFontSize(8)
    r.columnas.forEach((c, i) => {
      const t = doc.splitTextToSize(c.titulo, anchos[i] - 2)[0] as string
      if (derecha(c)) doc.text(t, x0[i] + anchos[i] - 1, y, { align: 'right' })
      else doc.text(t, x0[i], y)
    })
    doc.line(m, y + 1.5, ancho - m, y + 1.5)
    doc.setFont('helvetica', 'normal')
  }
  const fila = (valores: Record<string, unknown>, negrita = false) => {
    y += 5
    if (y > alto - 14) {
      doc.addPage()
      y = 14
      encabezado()
      y += 5
    }
    doc.setFont('helvetica', negrita ? 'bold' : 'normal').setFontSize(8)
    r.columnas.forEach((c, i) => {
      const t = doc.splitTextToSize(textoCelda(c, (valores[c.clave] ?? null) as Valor, moneda), anchos[i] - 2)[0] as string
      if (derecha(c)) doc.text(t, x0[i] + anchos[i] - 1, y, { align: 'right' })
      else doc.text(t, x0[i], y)
    })
  }

  doc.setFont('helvetica', 'bold').setFontSize(13)
  doc.text(negocio.nombre || r.titulo, m, y)
  doc.setFontSize(11)
  doc.text(r.titulo, m, (y += 7))
  doc.setFont('helvetica', 'normal').setFontSize(9)
  doc.text(r.subtitulo, m, (y += 5))
  doc.text(`Generado el ${formatoFecha(new Date().toISOString())}`, ancho - m, y, { align: 'right' })
  y += 8
  encabezado()
  if (r.filas.length === 0) {
    doc.text('Sin datos en este período.', m, (y += 6))
  }
  for (const f of r.filas) fila(f)
  const t = totales(r)
  if (t) {
    y += 1.5
    doc.line(m, y, ancho - m, y)
    fila({ ...t, [r.columnas[0].clave]: 'Total' }, true)
  }
  for (const n of r.notas ?? []) {
    doc.setFont('helvetica', 'normal').setFontSize(7)
    for (const l of doc.splitTextToSize(n, util) as string[]) {
      y += 4.5
      if (y > alto - 10) {
        doc.addPage()
        y = 14
      }
      doc.text(l, m, y)
    }
  }
  return new File([doc.output('blob')], nombreArchivo(r, 'pdf'), { type: 'application/pdf' })
}

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Reporte en Excel (.xlsx). Números como números, para poder sumar en Excel. */
export async function reporteEnExcel(r: Reporte): Promise<File> {
  const { default: escribir } = await import('write-excel-file/universal-single-thread')
  const formato = (c: Columna) => (c.tipo === 'importe' ? '#,##0.00' : c.tipo === 'cantidad' ? '#,##0.###' : undefined)
  const celda = (c: Columna, v: Valor) => {
    if (v === null || v === undefined || v === '') return null
    if (c.tipo === 'importe' || c.tipo === 'cantidad' || c.tipo === 'entero') return { value: Number(v), type: Number, format: formato(c) }
    if (c.tipo === 'fecha') return { value: new Date(String(v)), type: Date, format: 'dd/mm/yyyy hh:mm' }
    return { value: String(v), type: String }
  }
  const filas = [
    [{ value: r.titulo, type: String, fontWeight: 'bold' as const }],
    [{ value: r.subtitulo, type: String }],
    [],
    r.columnas.map((c) => ({ value: c.titulo, type: String, fontWeight: 'bold' as const })),
    ...r.filas.map((f) => r.columnas.map((c) => celda(c, (f[c.clave] ?? null) as Valor))),
  ]
  const t = totales(r)
  if (t) {
    filas.push(
      r.columnas.map((c, i) =>
        i === 0
          ? { value: 'Total', type: String, fontWeight: 'bold' as const }
          : c.clave in t
            ? { value: t[c.clave], type: Number, format: formato(c), fontWeight: 'bold' as const }
            : null,
      ),
    )
  }
  for (const n of r.notas ?? []) filas.push([], [{ value: n, type: String }])
  const blob = await escribir(filas as never, { columns: r.columnas.map((c) => ({ width: c.tipo === 'texto' ? 28 : 16 })) }).toBlob()
  return new File([blob], nombreArchivo(r, 'xlsx'), { type: TIPO_XLSX })
}
