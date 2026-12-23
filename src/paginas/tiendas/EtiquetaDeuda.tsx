import { Insignia } from '../../componentes/ui'
import { formatoImporte } from '../../lib/formato'

/** "Debe Bs 120,00" en dorado o "Al día" en verde. Una tienda inactiva sin deuda no lleva etiqueta. */
export function EtiquetaDeuda({ deuda, activa, moneda }: { deuda: number; activa: boolean; moneda: string }) {
  if (deuda > 0)
    return (
      <Insignia tono="dorado">
        <span className="text-sm font-semibold">Debe {formatoImporte(deuda, moneda)}</span>
      </Insignia>
    )
  if (!activa) return null
  return (
    <Insignia tono="verde">
      <span className="text-sm font-semibold">Al día</span>
    </Insignia>
  )
}
