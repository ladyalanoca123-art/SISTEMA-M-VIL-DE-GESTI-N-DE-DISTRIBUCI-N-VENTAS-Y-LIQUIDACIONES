import { Insignia } from '../../componentes/ui'
import type { EstadoDocumento } from '../../datos/distribuciones'

export function InsigniaEstado({ estado }: { estado: EstadoDocumento }) {
  if (estado === 'confirmada') return <Insignia tono="verde">Confirmada</Insignia>
  if (estado === 'borrador') return <Insignia tono="ambar">Borrador</Insignia>
  return <Insignia tono="gris">Anulada</Insignia>
}
