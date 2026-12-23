import { describe, expect, it } from 'vitest'
import { limites } from '../paginas/reportes/periodo'
import { reporteEnExcel, reporteEnPdf } from './exportar'
import { nombreArchivo, soloTiendas, totales, type Reporte } from './reporte'

const reporte: Reporte = {
  titulo: 'Reporte por tienda',
  subtitulo: '1 dic 2026 al 15 dic 2026',
  columnas: [
    { clave: 'tienda', titulo: 'Tienda', tipo: 'texto' },
    { clave: 'vendido', titulo: 'Vendido', tipo: 'importe', sumar: true },
    { clave: 'cantidad', titulo: 'Cantidad', tipo: 'cantidad', sumar: true },
    { clave: 'deuda', titulo: 'Deuda', tipo: 'importe', sumar: true },
  ],
  filas: [
    { tienda: 'Doña Rosa', vendido: 0.1, cantidad: 1.125, deuda: null },
    { tienda: 'Norte', vendido: 0.2, cantidad: 2.25, deuda: 10 },
  ],
  notas: ['Nota de prueba'],
}
const negocio = { nombre: 'Mi negocio', identificacion_fiscal: '', telefono: '', direccion: '', moneda: 'Bs' }

describe('reportes', () => {
  it('suma las columnas sin errores de redondeo e ignora los vacíos', () => {
    expect(totales(reporte)).toEqual({ vendido: 0.3, cantidad: 3.375, deuda: 10 })
  })

  it('deja solo las tiendas elegidas y recalcula el total', () => {
    const tiendas = [
      { id: 'a', nombre: 'Doña Rosa' },
      { id: 'b', nombre: 'Norte' },
      { id: 'c', nombre: 'Sur' },
    ]
    const r = { ...reporte, filas: reporte.filas.map((f, i) => ({ ...f, tienda_id: tiendas[i].id })) }
    expect(soloTiendas(r, [], tiendas)).toBe(r)
    const elegido = soloTiendas(r, ['b', 'c'], tiendas)
    expect(elegido.filas.map((f) => f.tienda)).toEqual(['Norte'])
    expect(totales(elegido)).toEqual({ vendido: 0.2, cantidad: 2.25, deuda: 10 })
    expect(elegido.subtitulo).toBe('1 dic 2026 al 15 dic 2026 · 2 tiendas elegidas')
    expect(elegido.notas).toContain('Elegidas sin datos en este período: Sur.')
  })

  it('arma un nombre de archivo sin acentos ni espacios', () => {
    expect(nombreArchivo(reporte, 'pdf')).toBe('reporte-por-tienda-1-dic-2026-al-15-dic-2026.pdf')
  })

  it('exporta a Excel (.xlsx) y a PDF', async () => {
    const excel = await reporteEnExcel(reporte)
    expect(excel.name.endsWith('.xlsx')).toBe(true)
    const bytes = new Uint8Array(await excel.arrayBuffer())
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('PK')
    const pdf = await reporteEnPdf(reporte, negocio)
    expect(new TextDecoder('latin1').decode(await pdf.arrayBuffer()).startsWith('%PDF')).toBe(true)
  })

  it('calcula los períodos en la hora local, con el final excluido', () => {
    const ahora = new Date(2026, 2, 15, 10, 30)
    const mesAnterior = limites({ tipo: 'mes_anterior', desde: '', hasta: '' }, ahora)!
    expect(new Date(mesAnterior.desde)).toEqual(new Date(2026, 1, 1))
    expect(new Date(mesAnterior.hasta)).toEqual(new Date(2026, 2, 1))
    const hoy = limites({ tipo: 'hoy', desde: '', hasta: '' }, ahora)!
    expect(new Date(hoy.hasta).getTime() - new Date(hoy.desde).getTime()).toBe(86_400_000)
    const elegido = limites({ tipo: 'personalizado', desde: '2026-03-01', hasta: '2026-03-03' }, ahora)!
    expect(new Date(elegido.hasta)).toEqual(new Date(2026, 2, 4))
    expect(limites({ tipo: 'personalizado', desde: '2026-03-05', hasta: '2026-03-01' }, ahora)).toBeNull()
  })
})
