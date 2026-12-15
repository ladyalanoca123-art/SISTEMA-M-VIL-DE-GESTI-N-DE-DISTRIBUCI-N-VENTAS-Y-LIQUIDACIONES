import type { RouteObject } from 'react-router'
import { Layout } from '../componentes/Layout'
import { Configuracion } from '../paginas/Configuracion'
import { Inicio } from '../paginas/Inicio'
import { Ingresar } from '../paginas/Ingresar'
import { NoEncontrada } from '../paginas/NoEncontrada'
import { NuevaContrasena } from '../paginas/NuevaContrasena'
import { PaginaPendiente } from '../paginas/PaginaPendiente'
import { RecuperarContrasena } from '../paginas/RecuperarContrasena'
import { SeccionConfiguracionPendiente } from '../paginas/SeccionConfiguracionPendiente'
import { SinPermiso } from '../paginas/SinPermiso'
import { RequiereAdministrador, RequiereSesion, SoloSinSesion } from './guardas'
import { SECCIONES_CONFIGURACION } from './secciones'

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
          { path: 'ventas', element: <PaginaPendiente titulo="Ventas" capa="4 y 5" /> },
          { path: 'tiendas', element: <PaginaPendiente titulo="Tiendas" capa="3" /> },
          { path: 'reportes', element: <PaginaPendiente titulo="Reportes" capa="8" /> },
          { path: 'configuracion', element: <Configuracion /> },
          ...SECCIONES_CONFIGURACION.filter((s) => !s.soloAdministrador).map((s) => ({
            path: `configuracion/${s.ruta}`,
            element: <SeccionConfiguracionPendiente seccion={s} />,
          })),
          {
            element: <RequiereAdministrador />,
            children: SECCIONES_CONFIGURACION.filter((s) => s.soloAdministrador).map((s) => ({
              path: `configuracion/${s.ruta}`,
              element: <SeccionConfiguracionPendiente seccion={s} />,
            })),
          },
          { path: 'sin-permiso', element: <SinPermiso /> },
          { path: '*', element: <NoEncontrada /> },
        ],
      },
    ],
  },
]
