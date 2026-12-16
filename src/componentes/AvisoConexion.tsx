import { useAuth } from '../auth/contexto'
import { IconoAviso } from './iconos'

/**
 * Sin conexión, o mientras se vuelve a comprobar la sesión, se avisa que no se
 * puede operar (Capa 1, RNF-04 y 7.5).
 */
export function AvisoConexion() {
  const { enLinea, sesionVerificada } = useAuth()
  if (enLinea && sesionVerificada) return null
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-dorado-200 bg-dorado-50 px-4 py-2.5 text-center text-sm font-medium text-dorado-700"
    >
      <IconoAviso className="size-4 shrink-0" />
      {enLinea
        ? 'Comprobando tu sesión y tus permisos… Mientras tanto no se puede operar.'
        : 'Sin conexión: solo puedes consultar lo guardado. No se pueden confirmar operaciones.'}
    </div>
  )
}
