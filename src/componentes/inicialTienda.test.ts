import { expect, it } from 'vitest'
import { COLORES_TIENDA, colorDeTienda, inicialDe } from './inicialTienda'

it('toma la primera letra o número del nombre, en mayúscula', () => {
  expect(inicialDe('doña Rosa')).toBe('D')
  expect(inicialDe('  "ñandú"')).toBe('Ñ')
  expect(inicialDe('24 horas')).toBe('2')
  expect(inicialDe('...')).toBe('?')
})

it('el color depende solo del identificador y usa toda la paleta', () => {
  const ids = Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
  expect(colorDeTienda(ids[0])).toBe(colorDeTienda(ids[0]))
  expect(new Set(ids.map(colorDeTienda)).size).toBe(COLORES_TIENDA.length)
})
