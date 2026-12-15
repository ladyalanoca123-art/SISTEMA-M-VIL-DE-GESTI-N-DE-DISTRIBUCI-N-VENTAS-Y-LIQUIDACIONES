import { Link } from 'react-router'
import { Encabezado } from '../componentes/Encabezado'
import type { SeccionConfiguracion } from '../rutas/secciones'

export function SeccionConfiguracionPendiente({ seccion }: { seccion: SeccionConfiguracion }) {
  return (
    <section>
      <Link to="/configuracion" className="text-sm text-teal-700 underline">
        ← Configuración
      </Link>
      <Encabezado titulo={seccion.titulo} />
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-500">
        Esta sección se completa en la Capa {seccion.capa}.
      </div>
    </section>
  )
}
