import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useAuth } from '../auth/contexto'

/**
 * Guarda un cambio y refresca las consultas afectadas.
 * Sin sesión verificada (sin conexión o comprobando permisos) no se envía nada (Capa 1, 7.5).
 */
export function useGuardar<V, R = void>(accion: (v: V) => Promise<R>, invalidar: QueryKey[]) {
  const { sesionVerificada } = useAuth()
  const qc = useQueryClient()
  const mutacion = useMutation({
    mutationFn: async (v: V) => {
      if (!sesionVerificada) throw new Error('Sin conexión o sesión sin verificar. No se guardó nada.')
      return accion(v)
    },
    onSuccess: () => Promise.all(invalidar.map((queryKey) => qc.invalidateQueries({ queryKey }))),
  })
  return {
    ...mutacion,
    puedeGuardar: sesionVerificada && !mutacion.isPending,
    mensajeError: mutacion.error instanceof Error ? mutacion.error.message : null,
  }
}
