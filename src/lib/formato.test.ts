import { describe, expect, it } from 'vitest'
import { coincide, formatoBs, formatoCantidad, formatoFechaLarga, leerImporte, numeroDocumento, subtotal } from './formato'

describe('cálculos de líneas', () => {
  it('Cantidad × Precio se redondea a 2 decimales igual que la base de datos', () => {
    expect(subtotal(3, 7.29)).toBe(21.87)
    expect(subtotal(2.5, 3.33)).toBe(8.33)
    expect(subtotal(0.125, 10.1)).toBe(1.26)
    expect(subtotal(3, 0.1)).toBe(0.3)
  })

  it('los totales no acumulan errores de coma flotante', () => {
    const total = Math.round([0.1, 0.2, 0.3].reduce((s, v) => s + subtotal(1, v) * 100, 0)) / 100
    expect(total).toBe(0.6)
  })
})

describe('formatos', () => {
  it('numera los documentos con 6 cifras', () => {
    expect(numeroDocumento('DIS', 123)).toBe('DIS-000123')
  })
  it('muestra cantidades sin decimales innecesarios', () => {
    expect(formatoCantidad(3)).toBe('3')
    expect(formatoCantidad(2.5)).toBe('2,5')
  })
  it('acepta coma o punto al escribir números', () => {
    expect(leerImporte('2,5')).toBe(2.5)
    expect(leerImporte('7.29')).toBe(7.29)
    expect(leerImporte('')).toBeNaN()
  })
  it('busca sin importar tildes ni mayúsculas', () => {
    expect(coincide('dona rosa', ['Doña Rosa'])).toBe(true)
    expect(coincide('mercado', ['Doña Rosa'])).toBe(false)
  })
})

describe('formatos de Inicio', () => {
  it('muestra los importes en bolivianos', () => {
    expect(formatoBs(1234.5)).toBe('Bs 1.234,50')
    expect(formatoBs(0)).toBe('Bs 0,00')
  })
  it('muestra la fecha completa en español', () => {
    expect(formatoFechaLarga(new Date(2026, 11, 16))).toBe('Miércoles, 16 de diciembre de 2026')
  })
})
