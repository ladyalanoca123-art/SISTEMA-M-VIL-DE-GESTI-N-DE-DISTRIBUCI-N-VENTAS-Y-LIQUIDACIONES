import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Buscador, EnlaceBoton, EstadoConsulta, Insignia, ListaVacia, Volver } from '../../componentes/ui'
import { useMoneda, useProductos } from '../../datos/consultas'
import { coincide, formatoImporte } from '../../lib/formato'

export function Productos() {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const moneda = useMoneda()
  const { data, isLoading, error } = useProductos()
  const [busqueda, setBusqueda] = useState('')
  const [verInactivos, setVerInactivos] = useState(false)

  const lista = useMemo(
    () =>
      (data ?? []).filter(
        (p) => (verInactivos || p.activo) && coincide(busqueda, [p.codigo, p.codigo_barras, p.nombre, p.categoria, p.unidad]),
      ),
    [data, busqueda, verInactivos],
  )

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <div className="flex items-center justify-between">
        <Encabezado titulo="Productos y precios" />
        {admin && <EnlaceBoton to="/configuracion/productos/nuevo">+ Nuevo</EnlaceBoton>}
      </div>
      <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar por código, código de barras o nombre" />
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
        Mostrar también los inactivos
      </label>
      <EstadoConsulta cargando={isLoading} error={error}>
        {lista.length === 0 ? (
          <ListaVacia>{busqueda ? 'Ningún producto coincide con la búsqueda.' : 'Todavía no hay productos.'}</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Lista de productos">
            {lista.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/configuracion/productos/${p.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">{p.nombre}</span>
                    <span className="block text-sm text-slate-500">
                      {p.codigo} · {p.unidad}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-semibold text-slate-900">{formatoImporte(p.precio_actual, moneda)}</span>
                    {!p.activo && <Insignia tono="gris">Inactivo</Insignia>}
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
