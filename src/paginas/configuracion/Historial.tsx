import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Encabezado } from '../../componentes/Encabezado'
import { Boton, EstadoConsulta, ListaVacia, Selector, Tarjeta, Volver, claseAccionNormal } from '../../componentes/ui'
import { useTiendas, useUsuarios } from '../../datos/consultas'
import { consultarHistorial, TAMANO_PAGINA, type FiltroHistorial, type RegistroHistorial } from '../../datos/historial'
import { formatoFecha } from '../../lib/formato'
import { FiltroPeriodo } from '../reportes/FiltroPeriodo'
import { aTexto, limites, type Periodo } from '../reportes/periodo'
import { cambios, etiquetaRegistro, nombreTabla, TIPOS_OPERACION } from './textosHistorial'

/** Historial de movimientos (RF-37, RF-38): quién hizo qué y cuándo. Solo el administrador; nadie lo puede editar. */
export function Historial() {
  const usuarios = useUsuarios()
  const tiendas = useTiendas()
  const [periodo, setPeriodo] = useState<Periodo>(() => {
    const hoy = aTexto(new Date())
    return { tipo: 'hoy', desde: hoy, hasta: hoy }
  })
  const [usuarioId, setUsuarioId] = useState('')
  const [tiendaId, setTiendaId] = useState('')
  const [tipo, setTipo] = useState('')
  const rango = limites(periodo)
  const filtro: FiltroHistorial | null = rango && {
    desde: rango.desde,
    hasta: rango.hasta,
    usuarioId,
    tiendaId,
    tablas: TIPOS_OPERACION.find((t) => t.clave === tipo)?.tablas ?? null,
  }
  const consulta = useInfiniteQuery({
    queryKey: ['historial', filtro],
    queryFn: ({ pageParam }) => consultarHistorial(filtro!, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (ultima) => (ultima.length === TAMANO_PAGINA ? ultima[ultima.length - 1].id : undefined),
    enabled: filtro !== null,
  })
  const registros = consulta.data?.pages.flat() ?? []

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <Encabezado titulo="Historial de movimientos">Quién hizo qué y cuándo. Nadie puede editarlo ni borrarlo.</Encabezado>
      <FiltroPeriodo periodo={periodo} valido={Boolean(rango)} alCambiar={setPeriodo} />
      <Tarjeta>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Selector etiqueta="Usuario" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
            <option value="">Todos</option>
            {(usuarios.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </Selector>
          <Selector etiqueta="Tienda" value={tiendaId} onChange={(e) => setTiendaId(e.target.value)}>
            <option value="">Todas</option>
            {(tiendas.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </Selector>
          <Selector etiqueta="Tipo de operación" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todas</option>
            {TIPOS_OPERACION.map((t) => (
              <option key={t.clave} value={t.clave}>
                {t.nombre}
              </option>
            ))}
          </Selector>
        </div>
      </Tarjeta>
      <EstadoConsulta cargando={consulta.isLoading} error={consulta.error}>
        {registros.length === 0 ? (
          <ListaVacia>No hay movimientos con estos filtros.</ListaVacia>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Movimientos">
            {registros.map((r) => (
              <Movimiento key={r.id} r={r} />
            ))}
          </ul>
        )}
        {consulta.hasNextPage && (
          <Boton variante="secundario" disabled={consulta.isFetchingNextPage} onClick={() => consulta.fetchNextPage()}>
            {consulta.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
          </Boton>
        )}
      </EstadoConsulta>
    </section>
  )
}

function Movimiento({ r }: { r: RegistroHistorial }) {
  const [abierto, setAbierto] = useState(false)
  const lista = cambios(r.datos_antes, r.datos_despues)
  const etiqueta = etiquetaRegistro(r)
  return (
    <li className="rounded-xl bg-superficie p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-medium text-slate-900">
            {nombreTabla(r.tabla)}
            {etiqueta && ` · ${etiqueta}`}: {r.accion}
          </span>
          <span className="block text-sm text-slate-500">
            {formatoFecha(r.fecha_hora)} · {r.usuario ?? (r.usuario_id ? 'Usuario sin perfil' : 'Sistema')}
          </span>
          {r.motivo && <span className="block text-sm text-slate-700">Motivo: {r.motivo}</span>}
        </span>
      </div>
      {lista.length > 0 && (
        <button
          type="button"
          className={`${claseAccionNormal} mt-2`}
          aria-expanded={abierto}
          onClick={() => setAbierto((x) => !x)}
        >
          {abierto ? 'Ocultar detalle' : `Ver detalle (${lista.length})`}
        </button>
      )}
      {abierto && (
        <table className="mt-2 w-full table-fixed text-left text-xs">
          <thead className="text-slate-500">
            <tr>
              <th className="w-1/3 py-1 font-medium">Campo</th>
              {r.datos_antes && <th className="py-1 font-medium">Antes</th>}
              {r.datos_despues && <th className="py-1 font-medium">Después</th>}
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.campo} className="border-t border-slate-100 align-top">
                <td className="py-1 pr-2 break-words text-slate-600">{c.campo}</td>
                {r.datos_antes && <td className="py-1 pr-2 break-words">{c.antes}</td>}
                {r.datos_despues && <td className="py-1 break-words">{c.despues}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  )
}
