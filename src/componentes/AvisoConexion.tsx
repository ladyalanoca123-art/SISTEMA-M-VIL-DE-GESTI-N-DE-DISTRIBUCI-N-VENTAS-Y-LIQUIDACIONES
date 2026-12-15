import { useAuth } from '../auth/contexto'

/**
 * Sin conexión, o mientras se vuelve a comprobar la sesión, se avisa que no se
 * puede operar (Capa 1, RNF-04 y 7.5).
 */
export function AvisoConexion() {
  const { enLinea, sesionVerificada } = useAuth()
  if (enLinea && sesionVerificada) return null
  return (
    <div role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      {enLinea
        ? 'Comprobando tu sesión y tus permisos… Mientras tanto no se puede operar.'
        : 'Sin conexión: solo puedes consultar lo guardado. No se pueden confirmar operaciones.'}
    </div>
  )
}
