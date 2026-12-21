/** Períodos del filtro de fechas. Las fechas van del inicio de "desde" al inicio del día siguiente a "hasta". */
export type TipoPeriodo = 'hoy' | 'mes' | 'mes_anterior' | 'personalizado'

export interface Periodo {
  tipo: TipoPeriodo
  /** AAAA-MM-DD, solo para el personalizado. */
  desde: string
  hasta: string
}

export const aTexto = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const dia = (d: Date) => d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })

/** Límites del período en ISO (hasta excluido) y su texto, en la hora del celular. */
export function limites(p: Periodo, ahora = new Date()): { desde: string; hasta: string; texto: string } | null {
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1)
  let desde: Date
  let hasta: Date
  if (p.tipo === 'hoy') {
    desde = inicioHoy
    hasta = manana
  } else if (p.tipo === 'mes') {
    desde = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
    hasta = manana
  } else if (p.tipo === 'mes_anterior') {
    desde = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1)
    hasta = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
  } else {
    if (!p.desde || !p.hasta || p.hasta < p.desde) return null
    const [a, m, d] = p.desde.split('-').map(Number)
    const [a2, m2, d2] = p.hasta.split('-').map(Number)
    desde = new Date(a, m - 1, d)
    hasta = new Date(a2, m2 - 1, d2 + 1)
  }
  const ultimo = new Date(hasta.getTime() - 1)
  const texto = desde.toDateString() === ultimo.toDateString() ? dia(desde) : `${dia(desde)} al ${dia(ultimo)}`
  return { desde: desde.toISOString(), hasta: hasta.toISOString(), texto }
}
