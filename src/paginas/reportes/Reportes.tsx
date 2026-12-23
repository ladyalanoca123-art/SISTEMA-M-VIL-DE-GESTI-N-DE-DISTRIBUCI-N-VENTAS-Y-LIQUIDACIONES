import { useDevolucionesActivas } from '../../datos/consultas'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { IconoFlechaDerecha } from '../../componentes/iconos'
import { puedeVerPagos } from '../../datos/pagos'
import { REPORTES } from './definiciones'
import { usePermisoReporte } from './permisos'

export function Reportes() {
  const { usuario } = useAuth()
  const permitido = usePermisoReporte()
  const admin = esAdministrador(usuario)
  const conDevoluciones = useDevolucionesActivas()
  const visibles = REPORTES.filter((r) => permitido(r.permiso) && (r.tipo !== 'devoluciones' || conDevoluciones))
  const ocultos = !admin || !puedeVerPagos(usuario)
  return (
    <section className="flex flex-col gap-4">
      <Encabezado titulo="Reportes">Elige un reporte. Todos se pueden exportar en PDF y Excel.</Encabezado>
      <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Reportes disponibles">
        {visibles.map((r) => (
          <li key={r.tipo}>
            <Link to={`/reportes/${r.tipo}`} className="flex min-h-18 items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50">
              <span>
                <span className="block text-[17px] font-semibold text-marino-900">{r.titulo}</span>
                <span className="block text-sm text-slate-500">{r.descripcion}</span>
              </span>
              <IconoFlechaDerecha className="size-6 shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
        {admin && (
          <li>
            <Link to="/reportes/liquidaciones" className="flex min-h-18 items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50">
              <span>
                <span className="block text-[17px] font-semibold text-marino-900">Liquidaciones y pagos a la empresa</span>
                <span className="block text-sm text-slate-500">Cuánto corresponde a cada proveedor y cuánto es ganancia.</span>
              </span>
              <IconoFlechaDerecha className="size-6 shrink-0 text-slate-400" />
            </Link>
          </li>
        )}
      </ul>
      {ocultos && (
        <p className="text-sm text-slate-500">
          Algunos reportes (deudas, pagos, ganancias o liquidaciones) necesitan un permiso que tu usuario no tiene.
        </p>
      )}
    </section>
  )
}
