import { describe, expect, it } from 'vitest'
import { formatoBs, formatoFechaLarga } from './formato'

describe('formatos', () => {
  it('muestra los importes en bolivianos', () => {
    expect(formatoBs(1234.5)).toBe('Bs 1.234,50')
    expect(formatoBs(0)).toBe('Bs 0,00')
  })

  it('muestra la fecha completa en español', () => {
    expect(formatoFechaLarga(new Date(2026, 11, 16))).toBe('Miércoles, 16 de diciembre de 2026')
  })
})
