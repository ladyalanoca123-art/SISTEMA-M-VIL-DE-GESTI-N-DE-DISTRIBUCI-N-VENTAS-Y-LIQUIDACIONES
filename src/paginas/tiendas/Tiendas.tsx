import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Buscador, EnlaceBoton, EstadoConsulta, Insignia, ListaVacia } from '../../componentes/ui'
import { useTiendas } from '../../datos/consultas'
import { coincide } from '../../lib/formato'

export function Tiendas() {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const { data, isLoading, error } = useTiendas()
  const [busqueda, setBusqueda] = useState('')
  const [verInactivas, setVerInactivas] = useState(false)

  const lista = useMemo(
    () =>
      (data ?? []).filter(
        (t) => (verInactivas || t.activo) && coincide(busqueda, [t.nombre, t.responsable, t.zona, t.direccion, t.telefono, t.notas]),
      ),
    [data, busqueda, verInactivas],
  )

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Encabezado titulo="Tiendas" />
        {admin && <EnlaceBoton to="/tiendas/nueva">+ Nueva</EnlaceBoton>}
      </div>
      <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar por nombre, apodo, responsable o zona" />
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={verInactivas} onChange={(e) => setVerInactivas(e.target.checked)} />
        Mostrar también las inactivas
      </label>
      <EstadoConsulta cargando={isLoading} error={error}>
        {lista.length === 0 ? (
          <ListaVacia>{busqueda ? 'Ninguna tienda coincide con la búsqueda.' : 'Todavía no hay tiendas registradas.'}</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-white" aria-label="Lista de tiendas">
            {lista.map((t) => (
              <li key={t.id}>
                <Link to={`/tiendas/${t.id}`} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50">
                  <span>
                    <span className="block font-medium text-slate-900">{t.nombre}</span>
                    <span className="block text-sm text-slate-500">{[t.responsable, t.zona].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    {t.credito_autorizado && <Insignia tono="verde">Crédito</Insignia>}
                    {!t.activo && <Insignia tono="gris">Inactiva</Insignia>}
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
