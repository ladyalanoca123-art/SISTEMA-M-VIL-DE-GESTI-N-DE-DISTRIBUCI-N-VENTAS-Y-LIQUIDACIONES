import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import {
  AreaTexto,
  Boton,
  EnlaceBoton,
  Entrada,
  EstadoConsulta,
  Insignia,
  ListaVacia,
  Selector,
  Tarjeta,
  Volver,
} from '../../componentes/ui'
import { claves, useConfigLiquidacion, useLiquidaciones, useMoneda, usePorPagarEmpresa, useProveedores } from '../../datos/consultas'
import { generarLiquidacion, productosSinCosto, type Liquidacion } from '../../datos/liquidaciones'
import { useGuardar } from '../../datos/useGuardar'
import { formatoImporte, leerImporte, numeroDocumento } from '../../lib/formato'
import { AYUDA_BASE, TEXTO_BASE, TEXTO_ESTADO, TEXTO_PAGO, textoGanancia, textoPeriodo } from './textos'

export function InsigniaLiquidacion({ l }: { l: Liquidacion }) {
  if (l.estado === 'anulada') return <Insignia tono="gris">Anulada</Insignia>
  if (l.estado === 'abierta') return <Insignia tono="ambar">Abierta</Insignia>
  const pago = l.totales?.estado_pago
  return <Insignia tono={pago === 'pagada' ? 'verde' : 'ambar'}>{pago ? TEXTO_PAGO[pago] : TEXTO_ESTADO.cerrada}</Insignia>
}

export function Liquidaciones() {
  const moneda = useMoneda()
  const { data, isLoading, error } = useLiquidaciones()
  const porPagar = usePorPagarEmpresa()
  const proveedores = useProveedores()
  const nombre = (id: string) => proveedores.data?.find((p) => p.id === id)?.nombre ?? ''
  const [verAnuladas, setVerAnuladas] = useState(false)
  const lista = (data ?? []).filter((l) => verAnuladas || l.estado !== 'anulada')

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/reportes" texto="Reportes" />
      <div className="flex items-center justify-between">
        <Encabezado titulo="Liquidaciones" />
        <EnlaceBoton to="/reportes/liquidaciones/nueva">+ Nueva</EnlaceBoton>
      </div>
      <Tarjeta titulo="Por pagar a la empresa">
        <EstadoConsulta cargando={porPagar.isLoading} error={porPagar.error}>
          {(porPagar.data ?? []).filter((p) => p.por_pagar > 0).length === 0 ? (
            <p className="text-sm text-slate-500">No hay liquidaciones cerradas pendientes de pago.</p>
          ) : (
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm" aria-label="Por pagar a cada empresa">
              {(porPagar.data ?? [])
                .filter((p) => p.por_pagar > 0)
                .map((p) => (
                  <div key={p.proveedor_id} className="contents">
                    <dt className="text-slate-600">{nombre(p.proveedor_id)}</dt>
                    <dd className="text-right font-semibold text-amber-700">{formatoImporte(p.por_pagar, moneda)}</dd>
                  </div>
                ))}
            </dl>
          )}
        </EstadoConsulta>
      </Tarjeta>
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={verAnuladas} onChange={(e) => setVerAnuladas(e.target.checked)} />
        Mostrar también las anuladas
      </label>
      <EstadoConsulta cargando={isLoading} error={error}>
        {lista.length === 0 ? (
          <ListaVacia>Todavía no hay liquidaciones.</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Lista de liquidaciones">
            {lista.map((l) => (
              <li key={l.id}>
                <Link
                  to={`/reportes/liquidaciones/${l.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">
                      {numeroDocumento('LIQ', l.numero)} · {l.proveedores?.nombre}
                    </span>
                    <span className="block text-sm text-slate-500">
                      {textoPeriodo(l.desde, l.hasta)} · {TEXTO_BASE[l.base_calculo]}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`font-semibold ${l.estado === 'anulada' ? 'text-slate-400 line-through' : ''}`}>
                      {formatoImporte(l.totales?.total_empresa ?? 0, moneda)}
                    </span>
                    <InsigniaLiquidacion l={l} />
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

const hoy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Inicio del día local en ISO. */
const inicioDelDia = (fecha: string, sumarDias = 0) => {
  const d = new Date(`${fecha}T00:00:00`)
  d.setDate(d.getDate() + sumarDias)
  return d.toISOString()
}

export function NuevaLiquidacion() {
  const navegar = useNavigate()
  const proveedores = useProveedores()
  const config = useConfigLiquidacion()
  const activos = useMemo(() => (proveedores.data ?? []).filter((p) => p.activo), [proveedores.data])
  const [elegido, setElegido] = useState('')
  const proveedorId = elegido || (activos.length === 1 ? activos[0].id : '')
  const conf = config.data?.find((c) => c.id === proveedorId)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState(hoy())
  const [observacion, setObservacion] = useState('')
  const [clave, setClave] = useState(() => crypto.randomUUID())
  const [costos, setCostos] = useState<Record<string, string>>({})
  const guardar = useGuardar(generarLiquidacion, [claves.liquidaciones], 'Liquidación registrada exitosamente')
  const sinCosto = productosSinCosto(guardar.error)

  const errorPeriodo =
    desde && hasta && hasta < desde
      ? 'La fecha final debe ser igual o posterior a la inicial.'
      : hasta > hoy()
        ? 'No puede terminar en el futuro.'
        : undefined
  const falta = !conf?.base_liquidacion || !conf?.tipo_ganancia
  const costosListos = (sinCosto ?? []).every((p) => {
    const v = leerImporte(costos[p.producto_id] ?? '')
    return Number.isFinite(v) && v >= 0 && (costos[p.producto_id] ?? '').trim() !== ''
  })
  const listo = proveedorId && desde && hasta && !errorPeriodo && !falta && costosListos

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/reportes/liquidaciones" texto="Liquidaciones" />
      <Encabezado titulo="Nueva liquidación" />
      <Tarjeta>
        <form
          className="flex flex-col gap-3"
          aria-label="Nueva liquidación"
          onSubmit={(e) => {
            e.preventDefault()
            if (!listo) return
            const valores = Object.fromEntries(Object.entries(costos).map(([k, v]) => [k, leerImporte(v)]))
            guardar
              .mutateAsync({ clave, proveedorId, desde: inicioDelDia(desde), hasta: inicioDelDia(hasta, 1), costos: valores, observacion })
              .then(
                (id) => navegar(`/reportes/liquidaciones/${id}`),
                () => setClave(crypto.randomUUID()),
              )
          }}
        >
          <EstadoConsulta cargando={proveedores.isLoading || config.isLoading} error={proveedores.error ?? config.error}>
            {activos.length > 1 && (
              <Selector etiqueta="Proveedor" value={proveedorId} onChange={(e) => setElegido(e.target.value)}>
                <option value="">Elegir…</option>
                {activos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Selector>
            )}
            {activos.length === 0 && <Mensaje tipo="aviso">Primero registra un proveedor en Configuración.</Mensaje>}
            {conf && falta && (
              <Mensaje tipo="aviso">
                Falta definir cómo se liquida con este proveedor.{' '}
                <Link className="underline" to="/configuracion/proveedores">
                  Defínelo en Configuración, Proveedores.
                </Link>
              </Mensaje>
            )}
            {conf?.base_liquidacion && conf.tipo_ganancia && (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                <strong>{TEXTO_BASE[conf.base_liquidacion]}</strong> · {textoGanancia(conf.tipo_ganancia, conf.porcentaje_comision)}.{' '}
                {AYUDA_BASE[conf.base_liquidacion]}
              </p>
            )}
          </EstadoConsulta>
          <div className="grid grid-cols-2 gap-2">
            <Entrada etiqueta="Desde" type="date" value={desde} max={hoy()} onChange={(e) => setDesde(e.target.value)} />
            <Entrada etiqueta="Hasta (incluido)" type="date" value={hasta} max={hoy()} onChange={(e) => setHasta(e.target.value)} />
          </div>
          {errorPeriodo && <p className="text-sm text-red-700">{errorPeriodo}</p>}
          <AreaTexto etiqueta="Observación (opcional)" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
          {guardar.mensajeError && <Mensaje tipo={sinCosto ? 'aviso' : 'error'}>{guardar.mensajeError}</Mensaje>}
          {sinCosto?.map((p) => (
            <Entrada
              key={p.producto_id}
              etiqueta={`Costo de la empresa por unidad de ${p.codigo} · ${p.nombre}`}
              inputMode="decimal"
              value={costos[p.producto_id] ?? ''}
              onChange={(e) => setCostos((c) => ({ ...c, [p.producto_id]: e.target.value }))}
            />
          ))}
          <p className="text-xs text-slate-500">
            La liquidación se crea abierta para que la revises. Solo entran documentos confirmados del período que todavía no estén en otra
            liquidación.
          </p>
          <Boton type="submit" variante="guardar" disabled={!listo || !guardar.puedeGuardar}>
            {guardar.isPending ? 'Calculando…' : 'Calcular liquidación'}
          </Boton>
        </form>
      </Tarjeta>
    </section>
  )
}
