import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Encabezado } from '../../componentes/Encabezado'
import { Buscador, EnlaceBoton, EstadoConsulta, ListaVacia } from '../../componentes/ui'
import { useDistribuciones, useMoneda } from '../../datos/consultas'
import type { EstadoDocumento } from '../../datos/distribuciones'
import { coincide, formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { InsigniaEstado } from './comunes'

const PESTANAS = [
  { nombre: 'Distribuciones', lista: true },
  { nombre: 'Ventas', capa: 5 },
  { nombre: 'Devoluciones', capa: 5 },
  { nombre: 'Cobros', capa: 6 },
]

export function Ventas() {
  const moneda = useMoneda()
  const { data, isLoading, error } = useDistribuciones()
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<EstadoDocumento | 'todas'>('todas')

  const lista = useMemo(
    () =>
      (data ?? []).filter(
        (d) =>
          (estado === 'todas' || d.estado === estado) &&
          coincide(busqueda, [d.tiendas?.nombre, numeroDocumento('DIS', d.numero), d.observacion]),
      ),
    [data, busqueda, estado],
  )

  return (
    <section className="flex flex-col gap-4">
      <Encabezado titulo="Ventas" />
      <nav aria-label="Tipo de operación" className="-mt-2 flex gap-1 overflow-x-auto">
        {PESTANAS.map((p) =>
          p.lista ? (
            <span
              key={p.nombre}
              aria-current="page"
              className="rounded-full bg-teal-700 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-white"
            >
              {p.nombre}
            </span>
          ) : (
            <span
              key={p.nombre}
              title={`Llega en la Capa ${p.capa}`}
              className="rounded-full bg-slate-200 px-3 py-1.5 text-sm whitespace-nowrap text-slate-500"
            >
              {p.nombre}
            </span>
          ),
        )}
      </nav>

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-600">Mercadería que se deja en cada tienda.</p>
        <EnlaceBoton to="/ventas/distribuciones/nueva">+ Nueva</EnlaceBoton>
      </div>

      <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar por tienda o número" />
      <label className="flex items-center gap-2 text-sm text-slate-600">
        Estado
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoDocumento | 'todas')}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
        >
          <option value="todas">Todas</option>
          <option value="borrador">Borradores</option>
          <option value="confirmada">Confirmadas</option>
          <option value="anulada">Anuladas</option>
        </select>
      </label>

      <EstadoConsulta cargando={isLoading} error={error}>
        {lista.length === 0 ? (
          <ListaVacia>{busqueda || estado !== 'todas' ? 'Ninguna distribución coincide.' : 'Todavía no hay distribuciones.'}</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-white" aria-label="Lista de distribuciones">
            {lista.map((d) => (
              <li key={d.id}>
                <Link to={`/ventas/distribuciones/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">{d.tiendas?.nombre}</span>
                    <span className="block text-sm text-slate-500">
                      {numeroDocumento('DIS', d.numero)} · {formatoFecha(d.confirmado_en ?? d.creado_en)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`font-semibold ${d.estado === 'anulada' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                      {formatoImporte(d.total, moneda)}
                    </span>
                    <InsigniaEstado estado={d.estado} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
    </section>
  )
}
