import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ConAuth, OPERADOR, valorAuth } from '../test/authFalso'
import { Avisos, Inicio, ResumenHoy } from './Inicio'

function abrirInicio() {
  const router = createMemoryRouter([{ path: '/', element: <Inicio /> }])
  render(
    <ConAuth valor={valorAuth({ estado: 'con_sesion', usuario: OPERADOR, sesionVerificada: true })}>
      <RouterProvider router={router} />
    </ConAuth>,
  )
}

describe('Inicio', () => {
  it('sin movimientos registrados no muestra cantidades inventadas', async () => {
    abrirInicio()
    expect(await screen.findByRole('heading', { name: 'Hola, Omar' })).toBeInTheDocument()
    expect(screen.getByText('Todavía no hay movimientos registrados')).toBeInTheDocument()
    expect(screen.queryByText(/Bs\s?\d/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Avisos importantes' })).not.toBeInTheDocument()
  })

  it('tiene accesos rápidos a las secciones existentes', async () => {
    abrirInicio()
    expect(await screen.findByRole('link', { name: /Registrar venta/ })).toHaveAttribute('href', '/ventas')
    expect(screen.getByRole('link', { name: /Consultar tiendas/ })).toHaveAttribute('href', '/tiendas')
    expect(screen.getByRole('link', { name: /Consultar reportes/ })).toHaveAttribute('href', '/reportes')
  })

  it('cuando hay datos, los muestra en bolivianos con nombres claros', () => {
    render(<ResumenHoy resumen={{ ventasDelDia: 1250.5, pagosDelDia: 300, tiendas: null }} />)
    expect(screen.getByText('Ventas del día')).toBeInTheDocument()
    expect(screen.getByText('Bs 1.250,50')).toBeInTheDocument()
    expect(screen.getByText('Bs 300,00')).toBeInTheDocument()
    expect(screen.queryByText('Tiendas registradas')).not.toBeInTheDocument()
  })

  it('muestra los avisos que se le pasan', () => {
    render(<Avisos avisos={[{ id: '1', texto: 'Pago pendiente de la tienda X' }]} />)
    expect(screen.getByText('Pago pendiente de la tienda X')).toBeInTheDocument()
  })
})
