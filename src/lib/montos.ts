/** Qué significa un monto: dinero que ya entró (o ganancia), o dinero que falta cobrar. */
export type TonoMonto = 'cobrado' | 'pendiente'

/** Verde lo cobrado y la ganancia; dorado lo que falta cobrar. Un monto en cero, negativo o sin dato no lleva color. */
export function colorMonto(tono: TonoMonto | undefined, valor: number | null | undefined): string {
  if (!tono || !valor || valor <= 0) return ''
  return tono === 'cobrado' ? 'text-emerald-700' : 'text-dorado-700'
}
