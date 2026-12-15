import { describe, expect, it } from 'vitest'
import {
  asegurarPropietario,
  borrarDatosDeLaApp,
  borrarTodo,
  CLAVE_PROPIETARIO,
  inactividadVencida,
  registrarActividad,
} from './datosLocales'

describe('datos locales', () => {
  it('al cambiar de usuario se borran los datos del anterior', async () => {
    await asegurarPropietario('usuario-1')
    localStorage.setItem('sdv.borrador', 'del usuario 1')
    sessionStorage.setItem('x', '1')

    expect(await asegurarPropietario('usuario-2')).toBe(true)
    expect(localStorage.getItem('sdv.borrador')).toBeNull()
    expect(sessionStorage.getItem('x')).toBeNull()
    expect(localStorage.getItem(CLAVE_PROPIETARIO)).toBe('usuario-2')
  })

  it('el mismo usuario conserva sus datos', async () => {
    await asegurarPropietario('usuario-1')
    localStorage.setItem('sdv.borrador', 'mío')
    expect(await asegurarPropietario('usuario-1')).toBe(false)
    expect(localStorage.getItem('sdv.borrador')).toBe('mío')
  })

  it('borrar los datos de la app no toca la sesión ni datos ajenos', async () => {
    localStorage.setItem('sdv.copia', '1')
    localStorage.setItem('sb-proyecto-auth-token', 'token')
    localStorage.setItem('otra-app', 'x')
    await borrarDatosDeLaApp()
    expect(localStorage.getItem('sdv.copia')).toBeNull()
    expect(localStorage.getItem('sb-proyecto-auth-token')).toBe('token')
    expect(localStorage.getItem('otra-app')).toBe('x')
  })

  it('al cerrar sesión se borra todo lo de la app, incluida la sesión', async () => {
    localStorage.setItem('sdv.copia', '1')
    localStorage.setItem('sb-proyecto-auth-token', 'token')
    await borrarTodo()
    expect(localStorage.getItem('sdv.copia')).toBeNull()
    expect(localStorage.getItem('sb-proyecto-auth-token')).toBeNull()
  })

  it('la inactividad vence pasado el tiempo configurado', () => {
    const ahora = 1_000_000_000
    expect(inactividadVencida(30, ahora)).toBe(false)
    registrarActividad(ahora - 29 * 60_000)
    expect(inactividadVencida(30, ahora)).toBe(false)
    registrarActividad(ahora - 31 * 60_000)
    expect(inactividadVencida(30, ahora)).toBe(true)
  })
})
