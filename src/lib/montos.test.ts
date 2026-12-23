import { expect, it } from 'vitest'
import { colorMonto } from './montos'

it('verde lo cobrado, dorado lo pendiente', () => {
  expect(colorMonto('cobrado', 10)).toBe('text-emerald-700')
  expect(colorMonto('pendiente', 10)).toBe('text-dorado-700')
})

it('sin color si es cero, negativo, sin dato o sin significado', () => {
  for (const v of [0, -5, null, undefined]) expect(colorMonto('cobrado', v)).toBe('')
  expect(colorMonto(undefined, 10)).toBe('')
})
