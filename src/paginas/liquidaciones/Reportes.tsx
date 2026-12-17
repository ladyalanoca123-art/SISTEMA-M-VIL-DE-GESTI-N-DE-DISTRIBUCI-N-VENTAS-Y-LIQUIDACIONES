import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'

/** Reportes. Las liquidaciones llegan en la Capa 7; los demás reportes, en la Capa 8. */
export function Reportes() {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  return (
    <section className="flex flex-col gap-4">
      <Encabezado titulo="Reportes" />
      {admin && (
        <ul className="divide-y divide-slate-200 rounded-xl bg-white" aria-label="Reportes disponibles">
          <li>
            <Link to="/reportes/liquidaciones" className="block px-4 py-3 hover:bg-slate-50">
              <span className="block font-medium text-slate-900">Liquidaciones y pagos a la empresa</span>
              <span className="block text-sm text-slate-500">Cuánto corresponde a cada proveedor y cuánto es ganancia.</span>
            </Link>
          </li>
        </ul>
      )}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-500">
        Los reportes de ventas, cobros, deudas, productos y ganancias se completan en la Capa 8.
      </div>
    </section>
  )
}
