import type { SupabaseClient } from '@supabase/supabase-js'
import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAVE_ULTIMA_ACTIVIDAD } from '../lib/datosLocales'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './contexto'
import type { Perfil } from './tipos'

type Escucha = (evento: string, sesion: unknown) => void

const OPERADOR: Perfil = {
  id: 'u1',
  nombre: 'Omar',
  rol: 'operador',
  activo: true,
  puede_vender_credito: false,
  puede_registrar_pagos: false,
  puede_ver_deudas: false,
  puede_dar_descuentos: false,
}
const sesion = (id = 'u1') => ({ user: { id }, access_token: 't', refresh_token: 'r' })

function clienteFalso(opciones: { perfil?: Perfil | null; errorPerfil?: string; refresco?: 'ok' | 'error' } = {}) {
  let escucha: Escucha = () => {}
  const cliente = {
    auth: {
      onAuthStateChange: vi.fn((fn: Escucha) => {
        escucha = fn
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      signOut: vi.fn(async () => ({ error: null })),
      signInWithPassword: vi.fn(async () => ({ error: null })),
      refreshSession: vi.fn(async () =>
        opciones.refresco === 'error'
          ? { data: { session: null }, error: { message: 'Invalid Refresh Token: Refresh Token Not Found' } }
          : { data: { session: sesion() }, error: null },
      ),
    },
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            opciones.errorPerfil
              ? { data: null, error: { message: opciones.errorPerfil } }
              : { data: opciones.perfil === undefined ? OPERADOR : opciones.perfil, error: null },
        }),
      }),
    })),
  }
  return { cliente, emitir: (evento: string, s: unknown) => act(() => escucha(evento, s)) }
}

function Estado() {
  const { estado, usuario, aviso, sesionVerificada } = useAuth()
  return (
    <div>
      <p data-testid="estado">{estado}</p>
      <p data-testid="usuario">{usuario?.nombre ?? '-'}</p>
      <p data-testid="verificada">{String(sesionVerificada)}</p>
      <p data-testid="aviso">{aviso ?? '-'}</p>
    </div>
  )
}

function montar(cliente: unknown, minutos = 30) {
  render(
    <AuthProvider cliente={cliente as SupabaseClient} minutosInactividad={minutos}>
      <Estado />
    </AuthProvider>,
  )
}

const texto = (id: string) => screen.getByTestId(id).textContent

describe('AuthProvider', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  })

  it('con sesión válida lee el perfil y habilita la sesión verificada', async () => {
    const { cliente, emitir } = clienteFalso()
    montar(cliente)
    expect(texto('estado')).toBe('cargando')
    emitir('INITIAL_SESSION', sesion())
    await waitFor(() => expect(texto('estado')).toBe('con_sesion'))
    expect(texto('usuario')).toBe('Omar')
    expect(texto('verificada')).toBe('true')
  })

  it('un usuario desactivado se cierra y se borran sus datos locales', async () => {
    const { cliente, emitir } = clienteFalso({ perfil: { ...OPERADOR, activo: false } })
    localStorage.setItem('sdv.copia', 'datos')
    montar(cliente)
    emitir('INITIAL_SESSION', sesion())
    await waitFor(() => expect(texto('estado')).toBe('sin_sesion'))
    expect(cliente.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(localStorage.getItem('sdv.copia')).toBeNull()
    expect(texto('aviso')).toMatch(/no está activo/)
  })

  it('si pasó el tiempo de inactividad, al abrir la app se cierra la sesión', async () => {
    const { cliente, emitir } = clienteFalso()
    localStorage.setItem(CLAVE_ULTIMA_ACTIVIDAD, String(Date.now() - 31 * 60_000))
    montar(cliente, 30)
    emitir('INITIAL_SESSION', sesion())
    await waitFor(() => expect(texto('estado')).toBe('sin_sesion'))
    expect(cliente.auth.signOut).toHaveBeenCalled()
    expect(texto('aviso')).toMatch(/inactividad/)
  })

  it('al reconectar, si el token de renovación ya no vale se pide ingresar de nuevo', async () => {
    const { cliente, emitir } = clienteFalso({ refresco: 'error' })
    montar(cliente)
    emitir('INITIAL_SESSION', sesion())
    await waitFor(() => expect(texto('estado')).toBe('con_sesion'))

    await act(async () => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(texto('verificada')).toBe('false')
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(texto('estado')).toBe('sin_sesion'))
    expect(cliente.auth.refreshSession).toHaveBeenCalled()
    expect(texto('aviso')).toMatch(/Ingresa de nuevo/)
  })

  it('al reconectar con sesión válida vuelve a leer los permisos antes de habilitar', async () => {
    const { cliente, emitir } = clienteFalso()
    montar(cliente)
    emitir('INITIAL_SESSION', sesion())
    await waitFor(() => expect(texto('verificada')).toBe('true'))
    const lecturas = cliente.from.mock.calls.length

    await act(async () => {
      window.dispatchEvent(new Event('offline'))
    })
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(texto('verificada')).toBe('true'))
    expect(cliente.from.mock.calls.length).toBeGreaterThan(lecturas)
  })

  it('sin conexión al abrir, usa la copia del perfil pero no verifica la sesión', async () => {
    const { cliente, emitir } = clienteFalso({ errorPerfil: 'TypeError: Failed to fetch' })
    localStorage.setItem('sdv.propietario', 'u1')
    localStorage.setItem('sdv.perfil', JSON.stringify(OPERADOR))
    montar(cliente)
    emitir('INITIAL_SESSION', sesion())
    await waitFor(() => expect(texto('estado')).toBe('con_sesion'))
    expect(texto('verificada')).toBe('false')
  })

  it('si entra otro usuario se borran los datos del anterior', async () => {
    const { cliente, emitir } = clienteFalso()
    localStorage.setItem('sdv.propietario', 'otro')
    localStorage.setItem('sdv.copia', 'del otro')
    montar(cliente)
    emitir('INITIAL_SESSION', sesion('u1'))
    await waitFor(() => expect(texto('estado')).toBe('con_sesion'))
    expect(localStorage.getItem('sdv.copia')).toBeNull()
  })
})
