import { describe, expect, it } from 'vitest'
import { cambios, etiquetaRegistro } from './textosHistorial'

describe('historial', () => {
  it('muestra solo los campos que cambiaron, sin los técnicos', () => {
    expect(
      cambios(
        { nombre: 'A', activo: true, version: 1, actualizado_en: 'x' },
        { nombre: 'A', activo: false, version: 2, actualizado_en: 'y' },
      ),
    ).toEqual([{ campo: 'activo', antes: 'true', despues: 'false' }])
  })
  it('en una creación lista los campos con valor', () => {
    expect(cambios(null, { nombre: 'B', zona: null })).toEqual([{ campo: 'nombre', antes: '', despues: 'B' }])
  })
  it('nombra el registro por su nombre o número', () => {
    expect(etiquetaRegistro({ datos_antes: null, datos_despues: { nombre: 'Tienda 1' } })).toBe('Tienda 1')
    expect(etiquetaRegistro({ datos_antes: { numero: 12 }, datos_despues: null })).toBe('N.º 12')
    expect(etiquetaRegistro({ datos_antes: null, datos_despues: { metodo: 'password' } })).toBeNull()
  })
})
