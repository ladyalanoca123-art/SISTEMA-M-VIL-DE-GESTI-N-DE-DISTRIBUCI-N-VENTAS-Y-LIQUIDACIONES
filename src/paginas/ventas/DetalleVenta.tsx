import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EstadoConsulta, Tarjeta, Volver } from '../../componentes/ui'
import { claves, useDevolucion, useMoneda, useVenta } from '../../datos/consultas'
import { useGuardar } from '../../datos/useGuardar'
import { anularDevolucion, anularVenta } from '../../datos/ventas'
import { formatoCantidad, formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { InsigniaEstado, InsigniaPago } from './comunes'

export function DetalleVenta() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const moneda = useMoneda()
  const { data: v, isLoading, error } = useVenta(id)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/ventas?tipo=ventas" texto="Ventas" />
      <EstadoConsulta cargando={isLoading} error={error}>
        {v && (
          <>
            <div className="flex items-start justify-between gap-2">
              <Encabezado titulo={numeroDocumento('VEN', v.numero)}>
                Venta {v.condicion_pago === 'credito' ? 'al crédito' : 'al contado'} · {formatoFecha(v.confirmado_en ?? v.creado_en)}
              </Encabezado>
              <span className="flex flex-col items-end gap-1">
                <InsigniaEstado estado={v.estado} />
                {v.estado === 'confirmada' && <InsigniaPago estado={v.ventas_estado_pago?.estado_pago} />}
              </span>
            </div>
            {v.estado === 'anulada' && (
              <Mensaje tipo="aviso">
                Anulada el {formatoFecha(v.anulado_en)}. Motivo: {v.motivo_anulacion}
              </Mensaje>
            )}
            {v.distribucion_id && (
              <p className="text-sm text-slate-600">
                Nació de la{' '}
                <Link className="text-teal-700 underline" to={`/ventas/distribuciones/${v.distribucion_id}`}>
                  distribución
                </Link>{' '}
                a una tienda que debe todo lo entregado.
              </p>
            )}
            <div className="rounded-xl bg-teal-700 p-4 text-white">
              <p className="text-sm opacity-80">Tienda</p>
              <p className="text-2xl font-bold">{v.tiendas?.nombre}</p>
            </div>
            <Tarjeta titulo="Detalle">
              <ul className="divide-y divide-slate-100" aria-label="Detalle de la venta">
                {v.detalle_venta.map((l) => (
                  <li key={l.id} className="py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-slate-900">{l.productos?.nombre}</span>
                      <span className="font-semibold">{formatoImporte(l.subtotal, moneda)}</span>
                    </div>
                    <p className="text-sm text-slate-500">
                      {l.productos?.codigo} · {formatoCantidad(l.cantidad)} {l.productos?.unidad} ×{' '}
                      {formatoImporte(l.precio_unitario, moneda)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3">
                <span className="font-semibold">Total vendido</span>
                <span className="text-2xl font-bold" aria-label="Total">
                  {formatoImporte(v.total, moneda)}
                </span>
              </div>
              {v.observacion && <p className="mt-3 text-sm text-slate-600">Observación: {v.observacion}</p>}
            </Tarjeta>

            {v.estado === 'confirmada' && v.ventas_estado_pago && (
              <Tarjeta titulo="Pago">
                <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
                  <dt className="text-slate-500">Importe de la venta</dt>
                  <dd className="text-right">{formatoImporte(v.total, moneda)}</dd>
                  <dt className="text-slate-500">Pagado</dt>
                  <dd className="text-right">{formatoImporte(v.ventas_estado_pago.pagado, moneda)}</dd>
                  <dt className="font-semibold">Saldo pendiente</dt>
                  <dd className="text-right font-semibold" aria-label="Saldo pendiente">
                    {formatoImporte(v.ventas_estado_pago.saldo, moneda)}
                  </dd>
                </dl>
                {v.cobros
                  .filter((c) => c.estado === 'confirmado')
                  .map((c) => (
                    <p key={c.numero} className="mt-2 text-sm text-slate-600">
                      Cobro {numeroDocumento('COB', c.numero)}: {formatoImporte(c.monto, moneda)} · {c.medios_pago?.nombre}
                      {c.referencia && ` · ${c.referencia}`}
                    </p>
                  ))}
                {v.condicion_pago === 'credito' && (
                  <p className="mt-2 text-sm text-slate-500">Los pagos en cuotas se registran desde la Capa 6.</p>
                )}
              </Tarjeta>
            )}

            {v.estado === 'confirmada' && admin && !v.distribucion_id && (
              <PanelAnular
                titulo="Anular venta"
                aviso={
                  v.condicion_pago === 'contado'
                    ? 'Se anulan juntos la venta y su cobro, y la mercadería vuelve a la tienda.'
                    : 'La venta deja de sumar en la deuda y la mercadería vuelve a la tienda.'
                }
                accion={(m) => anularVenta(v.id, m)}
                invalidar={[claves.ventas, claves.mercaderia]}
              />
            )}
            {v.estado === 'confirmada' && admin && v.distribucion_id && (
              <p className="text-sm text-slate-500">Para anular esta venta, anula su distribución.</p>
            )}
          </>
        )}
      </EstadoConsulta>
    </section>
  )
}

export function DetalleDevolucion() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const moneda = useMoneda()
  const { data: d, isLoading, error } = useDevolucion(id)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/ventas?tipo=devoluciones" texto="Devoluciones" />
      <EstadoConsulta cargando={isLoading} error={error}>
        {d && (
          <>
            <div className="flex items-start justify-between gap-2">
              <Encabezado titulo={numeroDocumento('DEV', d.numero)}>Devolución · {formatoFecha(d.confirmado_en ?? d.creado_en)}</Encabezado>
              <InsigniaEstado estado={d.estado} />
            </div>
            {d.estado === 'anulada' && (
              <Mensaje tipo="aviso">
                Anulada el {formatoFecha(d.anulado_en)}. Motivo: {d.motivo_anulacion}
              </Mensaje>
            )}
            <div className="rounded-xl bg-teal-700 p-4 text-white">
              <p className="text-sm opacity-80">Tienda</p>
              <p className="text-2xl font-bold">{d.tiendas?.nombre}</p>
            </div>
            <Tarjeta titulo="Detalle">
              <ul className="divide-y divide-slate-100" aria-label="Detalle de la devolución">
                {d.detalle_devolucion.map((l) => (
                  <li key={l.id} className="py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-slate-900">{l.productos?.nombre}</span>
                      <span>{formatoImporte(l.subtotal, moneda)}</span>
                    </div>
                    <p className="text-sm text-slate-500">
                      {formatoCantidad(l.cantidad)} {l.productos?.unidad} · Motivo: {l.motivos_devolucion?.nombre}
                    </p>
                  </li>
                ))}
              </ul>
              {d.observacion && <p className="mt-3 text-sm text-slate-600">Observación: {d.observacion}</p>}
            </Tarjeta>
            {d.estado === 'confirmada' && admin && (
              <PanelAnular
                titulo="Anular devolución"
                aviso="La mercadería vuelve a contar como en poder de la tienda."
                accion={(m) => anularDevolucion(d.id, m)}
                invalidar={[claves.devoluciones, claves.mercaderia]}
              />
            )}
          </>
        )}
      </EstadoConsulta>
    </section>
  )
}

/** Anular con motivo obligatorio (solo el administrador, 3.2). */
function PanelAnular({
  titulo,
  aviso,
  accion,
  invalidar,
}: {
  titulo: string
  aviso: string
  accion: (motivo: string) => Promise<void>
  invalidar: readonly (readonly string[])[]
}) {
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const anular = useGuardar(
    accion,
    invalidar.map((k) => [...k]),
  )
  if (!abierto) {
    return (
      <Boton variante="peligro" onClick={() => setAbierto(true)}>
        {titulo}
      </Boton>
    )
  }
  return (
    <Tarjeta titulo={titulo}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          anular.mutateAsync(motivo.trim()).then(
            () => setAbierto(false),
            () => {},
          )
        }}
      >
        <p className="text-sm text-slate-600">{aviso} Anular corrige un registro equivocado.</p>
        {anular.mensajeError && <Mensaje tipo="error">{anular.mensajeError}</Mensaje>}
        <AreaTexto etiqueta="Motivo (obligatorio)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <div className="flex gap-2">
          <Boton variante="secundario" className="flex-1" onClick={() => setAbierto(false)}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="peligro" className="flex-1" disabled={!anular.puedeGuardar || motivo.trim() === ''}>
            Anular
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}
