import { EstadoVacio, Encabezado } from '../componentes/Encabezado'
import { IconoBandeja } from '../componentes/iconos'

export function PaginaPendiente({ titulo, capa }: { titulo: string; capa: string }) {
  return (
    <section>
      <Encabezado titulo={titulo} />
      <EstadoVacio icono={<IconoBandeja className="size-7" />} titulo="Esta sección está en preparación">
        Pronto podrás usarla desde aquí (Capa {capa}).
      </EstadoVacio>
    </section>
  )
}
