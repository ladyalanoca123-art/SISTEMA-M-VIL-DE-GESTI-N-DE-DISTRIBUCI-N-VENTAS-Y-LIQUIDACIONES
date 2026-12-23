import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useAuth } from '../auth/contexto'
import { avisarExito } from '../componentes/avisoExito'

/**
 * Guarda un cambio y refresca las consultas afectadas.
 * Cuando la base de datos confirma, sale el aviso verde con el texto `exito` (null = sin aviso).
 * Sin sesión verificada (sin conexión o comprobando permisos) no se envía nada (Capa 1, 7.5).
 */
export function useGuardar<V, R = void>(
  accion: (v: V) => Promise<R>,
  invalidar: QueryKey[],
  exito: string | null | ((v: V) => string) = 'Guardado exitosamente',
) {
  const { sesionVerificada } = useAuth()
  const qc = useQueryClient()
  const mutacion = useMutation({
    mutationFn: async (v: V) => {
      if (!sesionVerificada) throw new Error('Sin conexión o sesión sin verificar. No se guardó nada.')
      return accion(v)
    },
    onSuccess: (_r, v) => {
      const texto = typeof exito === 'function' ? exito(v) : exito
      if (texto) avisarExito(texto)
      return Promise.all(invalidar.map((queryKey) => qc.invalidateQueries({ queryKey })))
    },
  })
  return {
    ...mutacion,
    puedeGuardar: sesionVerificada && !mutacion.isPending,
    mensajeError: mutacion.error instanceof Error ? mutacion.error.message : null,
  }
}
