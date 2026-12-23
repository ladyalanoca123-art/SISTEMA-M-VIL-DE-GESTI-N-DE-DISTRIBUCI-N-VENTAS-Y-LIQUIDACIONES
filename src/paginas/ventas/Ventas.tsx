import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Encabezado } from '../../componentes/Encabezado'
import { Buscador, EnlaceBoton, EstadoConsulta, ListaVacia } from '../../componentes/ui'
import { useDevoluciones, useDevolucionesActivas, useDistribuciones, useMoneda, useVentas, useVentasAparte } from '../../datos/consultas'
import type { EstadoDocumento } from '../../datos/distribuciones'
import { coincide, formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { InsigniaEstado, InsigniaPago } from './comunes'
import { ListaCobros } from './Pagos'

type TipoLista = 'distribuciones' | 'ventas' | 'devoluciones' | 'cobros'

const PESTANAS: { tipo: TipoLista; nombre: string }[] = [
  { tipo: 'distribuciones', nombre: 'Distribuciones' },
  { tipo: 'ventas', nombre: 'Ventas' },
  { tipo: 'devoluciones', nombre: 'Devoluciones' },
  { tipo: 'cobros', nombre: 'Cobros' },
]

const DESCRIPCION: Record<TipoLista, { texto: string; nueva: string; prefijo: string; vacia: string }> = {
  distribuciones: {
    texto: 'Mercadería que se deja en cada tienda.',
    nueva: '/ventas/distribuciones/nueva',
    prefijo: 'DIS',
    vacia: 'Todavía no hay distribuciones.',
  },
  ventas: {
    texto: 'Lo que vendió cada tienda, al contado o al crédito.',
    nueva: '/ventas/ventas/nueva',
    prefijo: 'VEN',
    vacia: 'Todavía no hay ventas.',
  },
  devoluciones: {
    texto: 'Mercadería que una tienda devuelve, con su motivo.',
    nueva: '/ventas/devoluciones/nueva',
    prefijo: 'DEV',
    vacia: 'Todavía no hay devoluciones.',
  },
  cobros: {
    texto: 'Dinero recibido. Para registrar un pago, abre la venta al crédito.',
    nueva: '',
    prefijo: 'COB',
    vacia: 'Todavía no hay cobros.',
  },
}

interface Fila {
  id: string
  numero: number
  estado: EstadoDocumento
  total: number
  tienda: string
  fecha: string
  extra?: ReactNode
}

export function Ventas() {
  const [parametros, setParametros] = useSearchParams()
  const tipo = (
    ['ventas', 'devoluciones', 'cobros'].includes(parametros.get('tipo') ?? '') ? parametros.get('tipo') : 'distribuciones'
  ) as TipoLista
  const d = DESCRIPCION[tipo]
  const conDevoluciones = useDevolucionesActivas()
  // Si todas las tiendas pagan cada entrega, la venta nace al distribuir.
  const ventasAparte = useVentasAparte()
  const nueva = tipo === 'ventas' && !ventasAparte ? DESCRIPCION.distribuciones.nueva : d.nueva
  // Si las devoluciones están desactivadas, la pestaña se muestra solo si se pidió (para ver las ya registradas).
  const pestanas = PESTANAS.filter((p) => p.tipo !== 'devoluciones' || conDevoluciones || tipo === 'devoluciones')

  return (
    <section className="flex flex-col gap-4">
      <Encabezado titulo="Ventas" />
      <nav aria-label="Tipo de operación" className="-mt-2 flex flex-wrap gap-2">
        {pestanas.map((p) => (
          <button
            key={p.tipo}
            type="button"
            aria-current={tipo === p.tipo ? 'page' : undefined}
            onClick={() => setParametros(p.tipo === 'distribuciones' ? {} : { tipo: p.tipo }, { replace: true })}
            className={`min-h-13 flex-auto rounded-2xl px-4 py-2 text-base font-semibold whitespace-nowrap ${
              tipo === p.tipo ? 'bg-marca text-white' : 'bg-superficie text-slate-700 ring-1 ring-slate-300'
            }`}
          >
            {p.nombre}
          </button>
        ))}
      </nav>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-600">{d.texto}</p>
        {nueva && (tipo !== 'devoluciones' || conDevoluciones) && <EnlaceBoton to={nueva}>+ Nueva</EnlaceBoton>}
      </div>
      {tipo === 'distribuciones' && <ListaDistribuciones />}
      {tipo === 'ventas' && <ListaVentas />}
      {tipo === 'devoluciones' && <ListaDevoluciones />}
      {tipo === 'cobros' && <ListaCobros />}
    </section>
  )
}

function ListaDistribuciones() {
  const { data, isLoading, error } = useDistribuciones()
  const filas = (data ?? []).map((x) => ({
    id: x.id,
    numero: x.numero,
    estado: x.estado,
    total: x.total,
    tienda: x.tiendas?.nombre ?? '',
    fecha: x.confirmado_en ?? x.creado_en,
  }))
  return <Lista tipo="distribuciones" filas={filas} cargando={isLoading} error={error} />
}

function ListaVentas() {
  const { data, isLoading, error } = useVentas()
  const filas = (data ?? []).map((x) => ({
    id: x.id,
    numero: x.numero,
    estado: x.estado,
    total: x.total,
    tienda: x.tiendas?.nombre ?? '',
    fecha: x.confirmado_en ?? x.creado_en,
    extra: (
      <>
        <span className="text-xs text-slate-500">{x.condicion_pago === 'credito' ? 'Crédito' : 'Contado'}</span>
        {x.estado === 'confirmada' && <InsigniaPago estado={x.ventas_estado_pago?.estado_pago} />}
      </>
    ),
  }))
  return <Lista tipo="ventas" filas={filas} cargando={isLoading} error={error} />
}

function ListaDevoluciones() {
  const { data, isLoading, error } = useDevoluciones()
  const filas = (data ?? []).map((x) => ({
    id: x.id,
    numero: x.numero,
    estado: x.estado,
    total: x.total,
    tienda: x.tiendas?.nombre ?? '',
    fecha: x.confirmado_en ?? x.creado_en,
  }))
  return <Lista tipo="devoluciones" filas={filas} cargando={isLoading} error={error} />
}

function Lista({ tipo, filas, cargando, error }: { tipo: Exclude<TipoLista, 'cobros'>; filas: Fila[]; cargando: boolean; error: unknown }) {
  const moneda = useMoneda()
  const d = DESCRIPCION[tipo]
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<EstadoDocumento | 'todas'>('todas')
  const lista = useMemo(
    () =>
      filas.filter(
        (f) => (estado === 'todas' || f.estado === estado) && coincide(busqueda, [f.tienda, numeroDocumento(d.prefijo, f.numero)]),
      ),
    [filas, busqueda, estado, d.prefijo],
  )
  return (
    <>
      <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar por tienda o número" />
      <label className="flex items-center gap-3 text-base text-slate-700">
        Estado
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoDocumento | 'todas')}
          className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-superficie px-3 py-2"
        >
          <option value="todas">Todas</option>
          {tipo === 'distribuciones' && <option value="borrador">Borradores</option>}
          <option value="confirmada">Confirmadas</option>
          <option value="anulada">Anuladas</option>
        </select>
      </label>
      <EstadoConsulta cargando={cargando} error={error}>
        {lista.length === 0 ? (
          <ListaVacia>{busqueda || estado !== 'todas' ? 'Nada coincide con la búsqueda.' : d.vacia}</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label={`Lista de ${tipo}`}>
            {lista.map((f) => (
              <li key={f.id}>
                <Link to={`/ventas/${tipo}/${f.id}`} className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">{f.tienda}</span>
                    <span className="block text-sm text-slate-500">
                      {numeroDocumento(d.prefijo, f.numero)} · {formatoFecha(f.fecha)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`font-semibold ${f.estado === 'anulada' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                      {formatoImporte(f.total, moneda)}
                    </span>
                    <InsigniaEstado estado={f.estado} />
                    {f.extra}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
    </>
  )
}
