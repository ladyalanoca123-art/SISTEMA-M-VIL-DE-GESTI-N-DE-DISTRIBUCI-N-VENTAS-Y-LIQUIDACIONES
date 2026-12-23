import { Link } from 'react-router'
import { EstadoVacio, Encabezado } from '../componentes/Encabezado'
import { IconoBandeja, IconoFlechaIzquierda } from '../componentes/iconos'
import type { SeccionConfiguracion } from '../rutas/secciones'

export function SeccionConfiguracionPendiente({ seccion }: { seccion: SeccionConfiguracion }) {
  return (
    <section>
      <Link
        to="/configuracion"
        className="mb-3 inline-flex items-center gap-1 rounded-lg py-1 pr-2 text-sm font-medium text-marino-700 transition-colors hover:text-marino-900"
      >
        <IconoFlechaIzquierda className="size-4" />
        Configuración
      </Link>
      <Encabezado titulo={seccion.titulo} />
      <EstadoVacio icono={<IconoBandeja className="size-7" />} titulo="Esta sección está en preparación">
        Pronto podrás usarla desde aquí (Capa {seccion.capa}).
      </EstadoVacio>
    </section>
  )
}
