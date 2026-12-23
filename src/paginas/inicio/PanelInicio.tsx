import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import type { ComponentType, SVGProps } from 'react'
import { IconoAviso, IconoMas, IconoMoneda, IconoReportes, IconoTiendas } from '../../componentes/iconos'
import { EstadoConsulta, Tarjeta } from '../../componentes/ui'
import { useMoneda, usePorPagarEmpresa, useVentasAparte } from '../../datos/consultas'
import { puedeVerPagos } from '../../datos/pagos'
import { alertasInicio, reporteGanancias, reporteGeneral, ultimosMovimientos, type Movimiento } from '../../datos/reportes'
import { formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { colorMonto, type TonoMonto } from '../../lib/montos'
import { limites } from '../reportes/periodo'

/** Inicio (Capa 1, 5): botones principales, indicadores del día y del mes, alertas y últimos movimientos. */
export function PanelInicio() {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const verPagos = puedeVerPagos(usuario)
  const ventasAparte = useVentasAparte()
  return (
    <div className="flex flex-col gap-6">
      {/* Dos botones por fila; si queda uno solo al final, ocupa todo el ancho. */}
      <section aria-labelledby="titulo-accesos" className="[&>div]:grid-cols-2 [&>div>:last-child:nth-child(odd)]:col-span-2">
        <h2 id="titulo-accesos" className="mb-3 text-lg font-semibold text-marino-900">
          ¿Qué quieres hacer?
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {ventasAparte && <Acceso to="/ventas/ventas/nueva" texto="Vender" detalle="Registrar una venta" Icono={IconoMas} principal />}
          <Acceso
            to="/ventas/distribuciones/nueva"
            texto="Distribuir"
            detalle={ventasAparte ? 'Dejar mercadería en una tienda' : 'Entregar un pedido y registrar su venta'}
            Icono={ventasAparte ? IconoTiendas : IconoMas}
            principal={!ventasAparte}
          />
          {verPagos && <Acceso to="/reportes/deudas" texto="Ver deudas" detalle="Tiendas con saldo pendiente" Icono={IconoMoneda} />}
          <Acceso to="/reportes" texto="Reportes" detalle="Resúmenes de tu trabajo" Icono={IconoReportes} />
        </div>
      </section>
      <Indicadores titulo="Hoy" periodo="hoy" verPagos={verPagos} admin={false} />
      <Indicadores titulo="Este mes" periodo="mes" verPagos={verPagos} admin={admin} />
      <Alertas />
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
  const tarjetas: [string, number | null | undefined, TonoMonto?][] = [
    ['Vendido al contado', g?.vendido_contado],
    ['Vendido al crédito', g?.vendido_credito],
  ]
  if (verPagos) tarjetas.push(['Cobrado', g?.cobrado, 'cobrado'])
  if (verPagos && periodo === 'mes') tarjetas.push(['Pendiente de cobro', g?.pendiente_cobro, 'pendiente'])
  if (admin) tarjetas.push(['Por pagar a la empresa', porPagar.data ? Math.round(totalPorPagar * 100) / 100 : undefined])
  if (admin) tarjetas.push(['Ganancia', ganancias.data ? Math.round(ganancia * 100) / 100 : undefined, 'cobrado'])

  return (
    <section aria-label={titulo}>
      <h2 className="mb-3 text-base font-semibold text-marino-900">{titulo}</h2>
      <EstadoConsulta cargando={general.isLoading} error={general.error}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tarjetas.map(([nombre, valor, tono]) => (
            <div key={nombre} className="rounded-2xl border border-slate-200/80 bg-superficie p-4 shadow-suave">
              <dt className="text-sm font-medium text-slate-500">{nombre}</dt>
              <dd className={`mt-1 text-xl font-semibold tracking-tight tabular-nums ${colorMonto(tono, valor) || 'text-marino-900'}`}>
                {valor === undefined ? '…' : formatoImporte(valor, moneda)}
              </dd>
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
      <ul className="flex flex-col gap-2 text-[15px]" aria-label="Alertas">
        {data.map((a, i) => (
          <li key={i} className="flex items-start gap-2 rounded-xl border border-dorado-200 bg-dorado-50 px-3 py-3.5 text-dorado-700">
            <IconoAviso className="mt-0.5 size-4 shrink-0" />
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
                  <Link to={`${t.ruta}${m.documento_id}`} className="-mx-2 flex items-center justify-between gap-2 rounded-lg px-2 py-3.5 transition-colors hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-marino-900">
                        {t.nombre} {numeroDocumento(t.prefijo, m.numero)} · {m.tienda}
                      </span>
                      <span className="block text-slate-500">
                        {formatoFecha(m.fecha)}
                        {m.detalle && ` · ${m.detalle === 'contado' ? 'Contado' : 'Crédito'}`}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${(m.tipo === 'pago' && colorMonto('cobrado', m.monto)) || 'text-marino-900'}`}
                    >
                      {formatoImporte(m.monto, moneda)}
                    </span>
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

function Acceso({
  to,
  texto,
  detalle,
  Icono,
  principal = false,
}: {
  to: string
  texto: string
  detalle: string
  Icono: ComponentType<SVGProps<SVGSVGElement>>
  principal?: boolean
}) {
  return (
    <Link
      to={to}
      className={`flex min-h-40 flex-col justify-between gap-4 rounded-3xl border-2 p-4 shadow-suave transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] sm:p-5 ${
        principal ? 'border-marca bg-marca text-white' : 'border-slate-200 bg-superficie text-marino-900 hover:border-marino-200'
      }`}
    >
      <span className={`flex size-16 shrink-0 items-center justify-center rounded-2xl ${principal ? 'bg-dorado-400 text-menu' : 'bg-marino-100 text-marino-800'}`}>
        <Icono className="size-9" />
      </span>
      <span>
        <span className="block text-xl leading-tight font-bold">{texto}</span>
        <span className={`mt-1 block text-[15px] leading-snug ${principal ? 'text-menu-suave' : 'text-slate-600'}`}>{detalle}</span>
      </span>
    </Link>
  )
}
