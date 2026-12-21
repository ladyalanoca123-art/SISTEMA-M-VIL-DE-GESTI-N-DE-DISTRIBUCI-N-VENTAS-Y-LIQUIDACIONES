import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { puedeVerPagos } from '../../datos/pagos'
import type { Permiso } from './definiciones'

export function usePermisoReporte(): (p: Permiso) => boolean {
  const { usuario } = useAuth()
  return (p) => (p === 'todos' ? Boolean(usuario?.activo) : p === 'pagos' ? puedeVerPagos(usuario) : esAdministrador(usuario))
}
