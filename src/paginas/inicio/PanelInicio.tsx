import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { EnlaceBoton, EstadoConsulta, Tarjeta } from '../../componentes/ui'
import { useMoneda, usePorPagarEmpresa } from '../../datos/consultas'
import { puedeVerPagos } from '../../datos/pagos'
import { alertasInicio, reporteGanancias, reporteGeneral, ultimosMovimientos, type Movimiento } from '../../datos/reportes'
import { formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { limites } from '../reportes/periodo'

/** Inicio (Capa 1, 5): indicadores del día y del mes, alertas, accesos rápidos y últimos movimientos. */
export function PanelInicio() {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const verPagos = puedeVerPagos(usuario)
  return (
    <div className="flex flex-col gap-4">
      <Indicadores titulo="Hoy" periodo="hoy" verPagos={verPagos} admin={false} />
      <Indicadores titulo="Este mes" periodo="mes" verPagos={verPagos} admin={admin} />
      <Alertas />
      <Tarjeta titulo="Accesos rápidos">
        <div className="flex flex-wrap gap-2">
          <EnlaceBoton to="/ventas/distribuciones/nueva">Distribuir</EnlaceBoton>
          <EnlaceBoton to="/ventas/ventas/nueva">Vender</EnlaceBoton>
          {verPagos && <EnlaceBoton to="/reportes/deudas">Ver deudas</EnlaceBoton>}
          <EnlaceBoton to="/reportes">Reportes</EnlaceBoton>
        </div>
      </Tarjeta>
      <UltimosMovimientos />
    </div>
  )
}

function Indicadores({ titulo, periodo, verPagos, admin }: { titulo: string; periodo: 'hoy' | 'mes'; verPagos: boolean; admin: boolean }) {
  const moneda = useMoneda()
  const rango = limites({ tipo: periodo, desde: '', hasta: '' })!
  const general = useQuery({
    queryKey: ['reportes', 'inicio', periodo, rango.desde],
    queryFn: () => reporteGeneral(rango.desde, rango.hasta),
  })
  const ganancias = useQuery({
    queryKey: ['reportes', 'inicio', 'ganancias', rango.desde],
    queryFn: () => reporteGanancias(rango.desde, rango.hasta),
    enabled: admin,
  })
  const porPagar = usePorPagarEmpresa()
  const g = general.data
  const ganancia = (ganancias.data ?? []).reduce((s, f) => s + f.ganancia_liquidada + f.ganancia_estimada, 0)
  const totalPorPagar = (porPagar.data ?? []).reduce((s, f) => s + f.por_pagar, 0)
  const tarjetas: [string, number | null | undefined][] = [
    ['Vendido al contado', g?.vendido_contado],
    ['Vendido al crédito', g?.vendido_credito],
  ]
  if (verPagos) tarjetas.push(['Cobrado', g?.cobrado])
  if (verPagos && periodo === 'mes') tarjetas.push(['Pendiente de cobro', g?.pendiente_cobro])
  if (admin) tarjetas.push(['Por pagar a la empresa', porPagar.data ? Math.round(totalPorPagar * 100) / 100 : undefined])
  if (admin) tarjetas.push(['Ganancia', ganancias.data ? Math.round(ganancia * 100) / 100 : undefined])

  return (
    <section aria-label={titulo}>
      <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">{titulo}</h2>
      <EstadoConsulta cargando={general.isLoading} error={general.error}>
        <dl className="grid grid-cols-2 gap-2">
          {tarjetas.map(([nombre, valor]) => (
            <div key={nombre} className="rounded-xl bg-white p-3 shadow-sm">
              <dt className="text-xs text-slate-500">{nombre}</dt>
              <dd className="mt-1 text-lg font-bold text-slate-900">{valor === undefined ? '…' : formatoImporte(valor, moneda)}</dd>
            </div>
          ))}
        </dl>
      </EstadoConsulta>
    </section>
  )
}

function Alertas() {
  const { data } = useQuery({ queryKey: ['reportes', 'inicio', 'alertas'], queryFn: alertasInicio })
  if (!data || data.length === 0) return null
  return (
    <Tarjeta titulo="Alertas">
      <ul className="flex flex-col gap-2 text-sm" aria-label="Alertas">
        {data.map((a, i) => (
          <li key={i} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
            {a.tipo === 'borradores' && (
              <Link to="/ventas" className="underline">
                {a.cantidad === 1
                  ? 'Hay 1 distribución en borrador sin confirmar.'
                  : `Hay ${a.cantidad} distribuciones en borrador sin confirmar.`}
              </Link>
            )}
            {a.tipo === 'liquidaciones_abiertas' && (
              <Link to="/reportes/liquidaciones" className="underline">
                {a.cantidad === 1
                  ? 'Hay 1 liquidación abierta por revisar y cerrar.'
                  : `Hay ${a.cantidad} liquidaciones abiertas por revisar y cerrar.`}
              </Link>
            )}
            {a.tipo === 'deuda_antigua' && (
              <Link to="/reportes/deudas" className="underline">
                {a.detalle} tiene una venta con saldo desde hace {a.cantidad} {a.cantidad === 1 ? 'día' : 'días'}.
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}

const TIPO_MOVIMIENTO: Record<Movimiento['tipo'], { nombre: string; prefijo: string; ruta: string }> = {
  distribucion: { nombre: 'Distribución', prefijo: 'DIS', ruta: '/ventas/distribuciones/' },
  venta: { nombre: 'Venta', prefijo: 'VEN', ruta: '/ventas/ventas/' },
  devolucion: { nombre: 'Devolución', prefijo: 'DEV', ruta: '/ventas/devoluciones/' },
  pago: { nombre: 'Pago', prefijo: 'COB', ruta: '/ventas/ventas/' },
}

function UltimosMovimientos() {
  const moneda = useMoneda()
  const { data, isLoading, error } = useQuery({ queryKey: ['reportes', 'inicio', 'movimientos'], queryFn: ultimosMovimientos })
  return (
    <Tarjeta titulo="Últimos movimientos">
      <EstadoConsulta cargando={isLoading} error={error}>
        {(data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" aria-label="Últimos movimientos">
            {(data ?? []).map((m) => {
              const t = TIPO_MOVIMIENTO[m.tipo]
              return (
                <li key={`${m.tipo}-${m.numero}`}>
                  <Link to={`${t.ruta}${m.documento_id}`} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">
                        {t.nombre} {numeroDocumento(t.prefijo, m.numero)} · {m.tienda}
                      </span>
                      <span className="block text-slate-500">
                        {formatoFecha(m.fecha)}
                        {m.detalle && ` · ${m.detalle === 'contado' ? 'Contado' : 'Crédito'}`}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold">{formatoImporte(m.monto, moneda)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </EstadoConsulta>
    </Tarjeta>
  )
}
