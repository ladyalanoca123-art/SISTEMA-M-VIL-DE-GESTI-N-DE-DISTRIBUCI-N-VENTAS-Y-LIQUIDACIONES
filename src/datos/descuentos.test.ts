import { describe, expect, it } from 'vitest'
import { aplicarDescuento, errorDescuento, textoDescuento } from './descuentos'

describe('descuentos', () => {
  it('aplica monto y porcentaje con redondeo a 2 decimales, igual que la base de datos', () => {
    expect(aplicarDescuento(10, null)).toBe(10)
    expect(aplicarDescuento(10, { tipo: 'monto', valor: 0 })).toBe(10)
    expect(aplicarDescuento(10, { tipo: 'monto', valor: 1.5 })).toBe(8.5)
    expect(aplicarDescuento(10, { tipo: 'porcentaje', valor: 10 })).toBe(9)
    expect(aplicarDescuento(7.29, { tipo: 'porcentaje', valor: 15 })).toBe(6.2)
    expect(aplicarDescuento(1.25, { tipo: 'porcentaje', valor: 50 })).toBe(0.63)
  })

  it('rechaza descuentos que no se pueden enviar', () => {
    expect(errorDescuento(10, { tipo: 'monto', valor: 2 })).toBeNull()
    expect(errorDescuento(10, { tipo: 'monto', valor: 10 })).toMatch(/cero/)
    expect(errorDescuento(10, { tipo: 'porcentaje', valor: 100 })).toMatch(/menor a 100/)
    expect(errorDescuento(10, { tipo: 'monto', valor: 1.234 })).toMatch(/2 decimales/)
    expect(errorDescuento(10, { tipo: 'monto', valor: -1 })).toMatch(/positivo/)
  })

  it('describe el descuento', () => {
    expect(textoDescuento({ tipo: 'porcentaje', valor: 7.5 }, 'Bs')).toBe('7,5 %')
    expect(textoDescuento({ tipo: 'monto', valor: 2 }, 'Bs')).toBe('Bs 2,00 por unidad')
  })
})
