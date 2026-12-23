/** Avisos verdes de "guardado": los emite useGuardar y los muestra AvisoExito, aunque se cambie de pantalla. */
type Oyente = (texto: string) => void
const oyentes = new Set<Oyente>()

export const MS_AVISO = 5000

export function avisarExito(texto: string) {
  oyentes.forEach((o) => o(texto))
}

export function escucharExitos(o: Oyente) {
  oyentes.add(o)
  return () => {
    oyentes.delete(o)
  }
}
