import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { PantallaCarga } from '../componentes/PantallaCarga'

/** Solo deja pasar a usuarios con sesión. Sin sesión, nunca se muestran datos. */
export function RequiereSesion() {
  const { estado, recuperandoContrasena } = useAuth()
  const ubicacion = useLocation()
  if (estado === 'cargando') return <PantallaCarga />
  if (estado === 'sin_sesion') return <Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname }} />
  if (recuperandoContrasena) return <Navigate to="/nueva-contrasena" replace />
  return <Outlet />
}

/** Pantallas solo para el administrador. La base de datos aplica la misma regla (RLS). */
export function RequiereAdministrador() {
  const { usuario } = useAuth()
  if (!esAdministrador(usuario)) return <Navigate to="/sin-permiso" replace />
  return <Outlet />
}

/** Pantallas de ingreso: con sesión iniciada se vuelve a la app. */
export function SoloSinSesion() {
  const { estado, recuperandoContrasena } = useAuth()
  if (estado === 'cargando') return <PantallaCarga />
  if (estado === 'con_sesion') return <Navigate to={recuperandoContrasena ? '/nueva-contrasena' : '/'} replace />
  return <Outlet />
}
