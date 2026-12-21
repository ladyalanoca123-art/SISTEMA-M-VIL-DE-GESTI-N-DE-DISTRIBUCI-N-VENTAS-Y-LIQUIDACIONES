import { describe, expect, it } from 'vitest'
import { debeGuardarse, MAX_EDAD } from './cacheConsultas'

const q = (clave: string, status: 'success' | 'error', edad = 0, ahora = 1_000_000_000) => ({
  queryKey: [clave],
  state: { status, dataUpdatedAt: ahora - edad },
})

describe('copias de consultas en el celular', () => {
  const ahora = 1_000_000_000
  it('guarda solo listas operativas', () => {
    expect(debeGuardarse(q('tiendas', 'success') as never, ahora)).toBe(true)
    expect(debeGuardarse(q('productos', 'success') as never, ahora)).toBe(true)
  })
  it('nunca guarda costos, reportes, liquidaciones, historial ni usuarios', () => {
    for (const clave of ['precios', 'reportes', 'liquidaciones', 'historial', 'usuarios', 'respaldo', 'proveedores', 'inicio'])
      expect(debeGuardarse(q(clave, 'success') as never, ahora)).toBe(false)
  })
  it('no guarda errores ni copias caducadas (más de 24 horas)', () => {
    expect(debeGuardarse(q('tiendas', 'error') as never, ahora)).toBe(false)
    expect(debeGuardarse(q('tiendas', 'success', MAX_EDAD + 1) as never, ahora)).toBe(false)
  })
})
