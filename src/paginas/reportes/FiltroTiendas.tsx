import { useMemo, useState } from 'react'
import { Boton, Buscador, Casilla, EstadoConsulta, Tarjeta, claseAccionNormal } from '../../componentes/ui'
import { useTiendas } from '../../datos/consultas'
import { coincide } from '../../lib/formato'

/** Elegir una o varias tiendas. Sin ninguna marcada, el reporte suma todas. */
export function FiltroTiendas({ elegidas, alCambiar }: { elegidas: string[]; alCambiar: (ids: string[]) => void }) {
  const { data, isLoading, error } = useTiendas()
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const lista = useMemo(
    () => (data ?? []).filter((t) => coincide(busqueda, [t.nombre, t.responsable, t.direccion])),
    [data, busqueda],
  )
  const nombres = (data ?? []).filter((t) => elegidas.includes(t.id)).map((t) => t.nombre)
  const marcar = (id: string, marcada: boolean) => alCambiar(marcada ? [...elegidas, id] : elegidas.filter((x) => x !== id))

  return (
    <Tarjeta>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-marino-900" role="status">
            {elegidas.length === 0 ? 'Todas las tiendas' : elegidas.length === 1 ? '1 tienda elegida' : `${elegidas.length} tiendas elegidas`}
          </p>
          {nombres.length > 0 && <p className="truncate text-sm text-slate-500">{nombres.join(', ')}</p>}
        </div>
        <Boton
          variante={abierto ? 'principal' : 'secundario'}
          className="shrink-0"
          aria-expanded={abierto}
          onClick={() => {
            setAbierto(!abierto)
            setBusqueda('')
          }}
        >
          {abierto ? 'Listo' : 'Elegir tiendas'}
        </Boton>
      </div>
      {elegidas.length > 0 && (
        <button type="button" className={`${claseAccionNormal} mt-2`} onClick={() => alCambiar([])}>
          Quitar selección y ver todas
        </button>
      )}
      {abierto && (
        <div className="mt-3">
          <EstadoConsulta cargando={isLoading} error={error}>
            <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar por nombre, responsable o dirección" />
            {lista.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                {busqueda ? 'Ninguna tienda coincide con la búsqueda.' : 'Todavía no hay tiendas registradas.'}
              </p>
            ) : (
              <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto" aria-label="Tiendas para elegir">
                {lista.map((t) => (
                  <li key={t.id} className="py-1">
                    <Casilla
                      id={`tienda-${t.id}`}
                      etiqueta={t.nombre}
                      ayuda={[t.responsable, t.direccion, t.activo ? '' : 'Inactiva'].filter(Boolean).join(' · ')}
                      checked={elegidas.includes(t.id)}
                      onChange={(e) => marcar(t.id, e.target.checked)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </EstadoConsulta>
        </div>
      )}
    </Tarjeta>
  )
}
