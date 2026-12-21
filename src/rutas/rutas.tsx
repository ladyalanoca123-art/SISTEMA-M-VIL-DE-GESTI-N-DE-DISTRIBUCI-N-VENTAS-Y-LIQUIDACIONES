import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router'
import { Layout } from '../componentes/Layout'
import { Configuracion } from '../paginas/Configuracion'
import { Historial } from '../paginas/configuracion/Historial'
import { Negocio } from '../paginas/configuracion/Negocio'
import { Parametros } from '../paginas/configuracion/Parametros'
import { Proveedores } from '../paginas/configuracion/Proveedores'
import { Respaldo } from '../paginas/configuracion/Respaldo'
import { Usuarios } from '../paginas/configuracion/Usuarios'
import { Inicio } from '../paginas/Inicio'
import { Ingresar } from '../paginas/Ingresar'
import { NoEncontrada } from '../paginas/NoEncontrada'
import { NuevaContrasena } from '../paginas/NuevaContrasena'
import { DetalleLiquidacion } from '../paginas/liquidaciones/DetalleLiquidacion'
import { Liquidaciones, NuevaLiquidacion } from '../paginas/liquidaciones/Liquidaciones'
import { PaginaReporte } from '../paginas/reportes/PaginaReporte'
import { Reportes } from '../paginas/reportes/Reportes'
import { DetalleDistribucion } from '../paginas/ventas/DetalleDistribucion'
import { EditarDistribucion, NuevaDistribucion } from '../paginas/ventas/FormularioDistribucion'
import { DetalleDevolucion, DetalleVenta } from '../paginas/ventas/DetalleVenta'
import { NuevaDevolucion, NuevaVenta } from '../paginas/ventas/FormularioVenta'
import { Ventas } from '../paginas/ventas/Ventas'
import { DetalleProducto } from '../paginas/productos/DetalleProducto'
import { NuevoProducto } from '../paginas/productos/NuevoProducto'
import { Productos } from '../paginas/productos/Productos'
import { RecuperarContrasena } from '../paginas/RecuperarContrasena'
import { SeccionConfiguracionPendiente } from '../paginas/SeccionConfiguracionPendiente'
import { SinPermiso } from '../paginas/SinPermiso'
import { FichaTienda } from '../paginas/tiendas/FichaTienda'
import { EditarTienda, NuevaTienda } from '../paginas/tiendas/FormularioTienda'
import { Tiendas } from '../paginas/tiendas/Tiendas'
import { RequiereAdministrador, RequiereSesion, SoloSinSesion } from './guardas'
import { SECCIONES_CONFIGURACION } from './secciones'

/** Pantallas de Configuración ya construidas. Las demás muestran en qué capa se completan. */
const PANTALLAS_CONFIGURACION: Record<string, ReactNode> = {
  productos: <Productos />,
  proveedores: <Proveedores />,
  usuarios: <Usuarios />,
  negocio: <Negocio />,
  parametros: <Parametros />,
  historial: <Historial />,
  respaldo: <Respaldo />,
}

const pantallaDe = (ruta: string) => {
  const seccion = SECCIONES_CONFIGURACION.find((s) => s.ruta === ruta)!
  return PANTALLAS_CONFIGURACION[ruta] ?? <SeccionConfiguracionPendiente seccion={seccion} />
}

export const rutas: RouteObject[] = [
  {
    element: <SoloSinSesion />,
    children: [
      { path: '/ingresar', element: <Ingresar /> },
      { path: '/recuperar', element: <RecuperarContrasena /> },
    ],
  },
  { path: '/nueva-contrasena', element: <NuevaContrasena /> },
  {
    element: <RequiereSesion />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <Inicio /> },
          { path: 'ventas', element: <Ventas /> },
          { path: 'ventas/distribuciones/nueva', element: <NuevaDistribucion /> },
          { path: 'ventas/distribuciones/:id', element: <DetalleDistribucion /> },
          { path: 'ventas/distribuciones/:id/editar', element: <EditarDistribucion /> },
          { path: 'ventas/ventas/nueva', element: <NuevaVenta /> },
          { path: 'ventas/ventas/:id', element: <DetalleVenta /> },
          { path: 'ventas/devoluciones/nueva', element: <NuevaDevolucion /> },
          { path: 'ventas/devoluciones/:id', element: <DetalleDevolucion /> },
          { path: 'tiendas', element: <Tiendas /> },
          { path: 'tiendas/:id', element: <FichaTienda /> },
          { path: 'reportes', element: <Reportes /> },
          { path: 'reportes/:tipo', element: <PaginaReporte /> },
          { path: 'configuracion', element: <Configuracion /> },
          ...SECCIONES_CONFIGURACION.filter((s) => !s.soloAdministrador).map((s) => ({
            path: `configuracion/${s.ruta}`,
            element: pantallaDe(s.ruta),
          })),
          { path: 'configuracion/productos/:id', element: <DetalleProducto /> },
          {
            element: <RequiereAdministrador />,
            children: [
              { path: 'tiendas/nueva', element: <NuevaTienda /> },
              { path: 'tiendas/:id/editar', element: <EditarTienda /> },
              { path: 'configuracion/productos/nuevo', element: <NuevoProducto /> },
              { path: 'reportes/liquidaciones', element: <Liquidaciones /> },
              { path: 'reportes/liquidaciones/nueva', element: <NuevaLiquidacion /> },
              { path: 'reportes/liquidaciones/:id', element: <DetalleLiquidacion /> },
              ...SECCIONES_CONFIGURACION.filter((s) => s.soloAdministrador).map((s) => ({
                path: `configuracion/${s.ruta}`,
                element: pantallaDe(s.ruta),
              })),
            ],
          },
          { path: 'sin-permiso', element: <SinPermiso /> },
          { path: '*', element: <NoEncontrada /> },
        ],
      },
    ],
  },
]
