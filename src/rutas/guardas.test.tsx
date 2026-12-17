import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { ValorAuth } from '../auth/tipos'
import { ADMIN, ConAuth, OPERADOR, valorAuth } from '../test/authFalso'
import { rutas } from './rutas'

function abrir(ruta: string, valor: ValorAuth) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] })
  const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={consultas}>
      <ConAuth valor={valor}>
        <RouterProvider router={router} />
      </ConAuth>
    </QueryClientProvider>,
  )
  return router
}

describe('rutas protegidas', () => {
  it('sin sesión, cualquier pantalla de la app lleva a Ingresar y no muestra datos', async () => {
    const router = abrir('/tiendas', valorAuth({ estado: 'sin_sesion' }))
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/ingresar')
    expect(screen.queryByRole('navigation', { name: 'Barra inferior' })).not.toBeInTheDocument()
  })

  it('mientras se comprueba la sesión no se muestra ninguna pantalla', () => {
    abrir('/', valorAuth({ estado: 'cargando' }))
    expect(screen.getByRole('status')).toHaveTextContent('Cargando')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('con sesión se ven las 5 pestañas', async () => {
    abrir('/', valorAuth({ estado: 'con_sesion', usuario: OPERADOR, sesionVerificada: true }))
    const barra = await screen.findByRole('navigation', { name: 'Barra inferior' })
    for (const nombre of ['Inicio', 'Ventas', 'Tiendas', 'Reportes', 'Configuración']) {
      expect(barra).toHaveTextContent(nombre)
    }
  })

  it('con sesión, Ingresar vuelve a Inicio', async () => {
    const router = abrir('/ingresar', valorAuth({ estado: 'con_sesion', usuario: ADMIN, sesionVerificada: true }))
    expect(await screen.findByRole('heading', { name: /Hola, Ana/ })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('el operador no accede a las pantallas de administrador de Configuración', async () => {
    const router = abrir('/configuracion/usuarios', valorAuth({ estado: 'con_sesion', usuario: OPERADOR, sesionVerificada: true }))
    expect(await screen.findByRole('heading', { name: 'Sin permiso' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sin-permiso')
  })

  it('el operador solo ve Productos y Mi cuenta en Configuración', async () => {
    abrir('/configuracion', valorAuth({ estado: 'con_sesion', usuario: OPERADOR, sesionVerificada: true }))
    const lista = await screen.findByRole('list', { name: 'Secciones de configuración' })
    expect(lista).toHaveTextContent('Productos y precios')
    expect(lista).not.toHaveTextContent('Usuarios y permisos')
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
  })

  it('el administrador accede a Usuarios y permisos', async () => {
    abrir('/configuracion/usuarios', valorAuth({ estado: 'con_sesion', usuario: ADMIN, sesionVerificada: true }))
    expect(await screen.findByRole('heading', { name: 'Usuarios y permisos' })).toBeInTheDocument()
  })

  it('durante la recuperación de contraseña se pide la contraseña nueva', async () => {
    const router = abrir('/', valorAuth({ estado: 'con_sesion', usuario: OPERADOR, recuperandoContrasena: true }))
    expect(await screen.findByRole('heading', { name: 'Nueva contraseña' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/nueva-contrasena')
  })

  it('sin conexión se avisa que no se pueden confirmar operaciones', async () => {
    abrir('/', valorAuth({ estado: 'con_sesion', usuario: OPERADOR, enLinea: false }))
    expect(await screen.findByText(/No se pueden confirmar operaciones/)).toBeInTheDocument()
  })
})
