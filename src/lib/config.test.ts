import { describe, expect, it } from 'vitest'
import { leerConfiguracion } from './config'

describe('configuración', () => {
  it('sin URL o clave no hay configuración', () => {
    expect(leerConfiguracion({})).toBeNull()
    expect(leerConfiguracion({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull()
  })

  it('usa 30 minutos de inactividad si no se define otro valor válido', () => {
    const base = { VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'k' }
    expect(leerConfiguracion(base)?.minutosInactividad).toBe(30)
    expect(leerConfiguracion({ ...base, VITE_MINUTOS_INACTIVIDAD: 'abc' })?.minutosInactividad).toBe(30)
    expect(leerConfiguracion({ ...base, VITE_MINUTOS_INACTIVIDAD: '10' })?.minutosInactividad).toBe(10)
  })
})
