import { IconoVisto } from '../../componentes/iconos'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, Entrada, EstadoConsulta, ListaVacia, Selector, Tarjeta, claseAccionPeligro } from '../../componentes/ui'
import { leerDatosNegocio } from '../../datos/catalogos'
import { claves, useCatalogo, useCobros, useMaxPagos, useMoneda, usePagosDeVenta, useVentas } from '../../datos/consultas'
import { anularPago, leerNumeroCobro, puedeRegistrarPagos, puedeVerPagos, registrarPago, type PagoDeVenta } from '../../datos/pagos'
import { useGuardar } from '../../datos/useGuardar'
import type { VentaConLineas } from '../../datos/ventas'
import type { ResumenPago } from '../../lib/pdfPago'
import { formatoFecha, formatoImporte, leerImporte, numeroDocumento } from '../../lib/formato'
import { colorMonto } from '../../lib/montos'
import { InsigniaPago } from './comunes'

const TEXTO_ESTADO = { pendiente: 'Pendiente', pago_parcial: 'Pago parcial', pagado: 'Pagado' } as const

/** Pagos de una venta: resumen, historial, registrar y anular (RF-24, RF-52, RF-53). */
export function PanelPagos({ venta }: { venta: VentaConLineas }) {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const moneda = useMoneda()
  const pagos = usePagosDeVenta(venta.id)
  const medios = useCatalogo('medios_pago')
  const maxPagos = useMaxPagos()
  const [registrando, setRegistrando] = useState(false)
  const [resumen, setResumen] = useState<ResumenPago | null>(null)
  const estado = venta.ventas_estado_pago
  if (!estado) return null

  const nombreMedio = (id: string) => medios.data?.find((m) => m.id === id)?.nombre ?? ''
  const vigentes = (pagos.data ?? []).filter((p) => p.estado === 'confirmado')
  const alMaximo = maxPagos.data != null && vigentes.length >= maxPagos.data
  const puedeRegistrar = puedeRegistrarPagos(usuario) && venta.estado === 'confirmada' && estado.saldo > 0

  return (
    <Tarjeta titulo="Pagos" acciones={<InsigniaPago estado={estado.estado_pago} />}>
      <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
        <dt className="text-slate-500">Importe de la venta</dt>
        <dd className="text-right">{formatoImporte(venta.total, moneda)}</dd>
        <dt className="text-slate-500">Pagado</dt>
        <dd className={`text-right ${colorMonto('cobrado', estado.pagado)}`}>{formatoImporte(estado.pagado, moneda)}</dd>
        <dt className="font-semibold">Saldo pendiente</dt>
        <dd
          className={`text-right text-lg font-bold ${colorMonto('pendiente', estado.saldo) || 'text-emerald-700'}`}
          aria-label="Saldo pendiente"
        >
          {formatoImporte(estado.saldo, moneda)}
        </dd>
      </dl>

      {resumen && <ResumenDelPago r={resumen} moneda={moneda} alCerrar={() => setResumen(null)} />}

      <EstadoConsulta cargando={pagos.isLoading} error={pagos.error}>
        {(pagos.data ?? []).length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-200 text-sm" aria-label="Historial de pagos">
            {(pagos.data ?? []).map((p) => (
              <FilaPago key={p.aplicacion_id} p={p} moneda={moneda} medio={nombreMedio(p.medio_pago_id)} admin={admin} />
            ))}
          </ul>
        )}
      </EstadoConsulta>

      {puedeRegistrar && !registrando && (
        <div className="mt-3 flex flex-col gap-1">
          <Boton disabled={alMaximo} onClick={() => setRegistrando(true)}>
            Registrar pago
          </Boton>
          {alMaximo && <p className="text-sm text-slate-600">Esta venta ya tiene el máximo de {maxPagos.data} pagos.</p>}
          {maxPagos.data != null && !alMaximo && (
            <p className="text-xs text-slate-500">
              Pago {vigentes.length + 1} de {maxPagos.data} como máximo.
            </p>
          )}
        </div>
      )}
      {registrando && (
        <FormularioPago
          venta={venta}
          saldo={estado.saldo}
          pagado={estado.pagado}
          numeroPago={vigentes.length + 1}
          alTerminar={(r) => {
            setRegistrando(false)
            if (r) setResumen({ ...r, medio: nombreMedio(r.medio) })
          }}
        />
      )}
    </Tarjeta>
  )
}

function FilaPago({ p, moneda, medio, admin }: { p: PagoDeVenta; moneda: string; medio: string; admin: boolean }) {
  const [anulando, setAnulando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const anular = useGuardar((m: string) => anularPago(p.cobro_id, m), [claves.pagos, claves.ventas], 'Pago anulado')
  const anulado = p.estado === 'anulado'
  return (
    <li className="py-2">
      <div className="flex items-start justify-between gap-2">
        <span>
          <span className={`block font-medium ${anulado ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
            {p.es_contado ? 'Pago de contado' : p.numero_pago ? `Pago n.º ${p.numero_pago}` : 'Pago anulado'}
          </span>
          <span className="block text-slate-500">
            {formatoFecha(p.fecha)} · {medio}
            {p.referencia && ` · ${p.referencia}`}
          </span>
          {anulado && <span className="block text-slate-500">Anulado: {p.motivo_anulacion}</span>}
        </span>
        <span className={`font-semibold ${anulado ? 'text-slate-400 line-through' : colorMonto('cobrado', p.monto)}`}>{formatoImporte(p.monto, moneda)}</span>
      </div>
      {admin && !anulado && !p.es_contado && !anulando && (
        <button type="button" className={`${claseAccionPeligro} mt-2`} onClick={() => setAnulando(true)}>
          Anular este pago
        </button>
      )}
      {anulando && (
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            anular.mutateAsync(motivo.trim()).then(
              () => setAnulando(false),
              () => {},
            )
          }}
        >
          {anular.mensajeError && <Mensaje tipo="error">{anular.mensajeError}</Mensaje>}
          <AreaTexto etiqueta="Motivo de la anulación (obligatorio)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-2">
            <Boton variante="secundario" className="flex-1" onClick={() => setAnulando(false)}>
              Cancelar
            </Boton>
            <Boton type="submit" variante="peligro" className="flex-1" disabled={!anular.puedeGuardar || motivo.trim() === ''}>
              Anular pago
            </Boton>
          </div>
        </form>
      )}
    </li>
  )
}

function FormularioPago({
  venta,
  saldo,
  pagado,
  numeroPago,
  alTerminar,
}: {
  venta: VentaConLineas
  saldo: number
  pagado: number
  numeroPago: number
  alTerminar: (r: ResumenPago | null) => void
}) {
  const moneda = useMoneda()
  const medios = useCatalogo('medios_pago')
  const activos = (medios.data ?? []).filter((m) => m.activo)
  const [clave] = useState(() => crypto.randomUUID())
  const [texto, setTexto] = useState('')
  const [medio, setMedio] = useState('')
  const [referencia, setReferencia] = useState('')
  const guardar = useGuardar(registrarPago, [claves.pagos, claves.ventas], null)

  const monto = leerImporte(texto)
  const error =
    texto.trim() === ''
      ? null
      : !Number.isFinite(monto) || monto <= 0
        ? 'Escribe un monto mayor a cero.'
        : Math.abs(monto * 100 - Math.round(monto * 100)) > 1e-6
          ? 'Máximo 2 decimales.'
          : monto > saldo
            ? `El pago no puede superar el saldo (${formatoImporte(saldo, moneda)}).`
            : null
  const listo = texto.trim() !== '' && !error && medio !== ''
  const saldoNuevo = listo ? Math.round((saldo - monto) * 100) / 100 : null

  return (
    <form
      className="mt-3 flex flex-col gap-3 border-t border-slate-200 pt-3"
      aria-label="Registrar pago"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!listo) return
        try {
          const cobroId = await guardar.mutateAsync({ clave, ventaId: venta.id, monto, medioPagoId: medio, referencia })
          const totalPagado = Math.round((pagado + monto) * 100) / 100
          alTerminar({
            numeroCobro: 0,
            numeroPago,
            fecha: new Date().toISOString(),
            tienda: venta.tiendas?.nombre ?? '',
            numeroVenta: venta.numero,
            medio,
            referencia: referencia.trim() || null,
            importeOriginal: venta.total,
            pagadoAntes: pagado,
            pagoActual: monto,
            totalPagado,
            saldo: Math.round((venta.total - totalPagado) * 100) / 100,
            estado: venta.total - totalPagado <= 0 ? TEXTO_ESTADO.pagado : TEXTO_ESTADO.pago_parcial,
            cobroId,
          })
        } catch {
          // El mensaje se muestra arriba del formulario.
        }
      }}
    >
      <p className="font-semibold text-slate-900">Pago n.º {numeroPago}</p>
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Entrada
            etiqueta="Monto del pago"
            inputMode="decimal"
            value={texto}
            error={error ?? undefined}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        <Boton variante="secundario" onClick={() => setTexto(String(saldo).replace('.', ','))}>
          Todo el saldo
        </Boton>
      </div>
      <Selector etiqueta="Medio de pago" value={medio} onChange={(e) => setMedio(e.target.value)}>
        <option value="">Elegir…</option>
        {activos.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nombre}
          </option>
        ))}
      </Selector>
      <Entrada etiqueta="Referencia (opcional)" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
      {saldoNuevo !== null && (
        <p className="text-sm text-slate-700">
          Después de este pago el saldo quedará en <strong className={colorMonto('pendiente', saldoNuevo)}>{formatoImporte(saldoNuevo, moneda)}</strong>.
        </p>
      )}
      <div className="flex gap-2">
        <Boton variante="secundario" className="flex-1" onClick={() => alTerminar(null)}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="guardar" className="flex-1" disabled={!listo || !guardar.puedeGuardar}>
          {guardar.isPending ? 'Enviando…' : 'Confirmar pago'}
        </Boton>
      </div>
    </form>
  )
}

/** Resumen después de cada pago con los 6 datos de RF-52 y el comprobante PDF. */
function ResumenDelPago({ r, moneda, alCerrar }: { r: ResumenPago; moneda: string; alCerrar: () => void }) {
  const { data: numeroCobroLeido } = useQuery({ queryKey: ['pagos', 'numero', r.cobroId], queryFn: () => leerNumeroCobro(r.cobroId) })
  const numeroCobro = numeroCobroLeido ?? 0
  const [pdf, setPdf] = useState<'listo' | 'generando' | 'error'>('listo')
  return (
    <section className="mt-3 rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-4 text-sm" aria-label="Resumen del pago">
      <p className="mb-3 flex items-center gap-2.5 text-lg font-semibold text-emerald-800">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-exito text-white">
          <IconoVisto className="size-6" strokeWidth={3} />
        </span>
        Pago registrado exitosamente
      </p>
      <dl className="grid grid-cols-[1fr_auto] gap-y-1">
        <dt>Importe original de la venta</dt>
        <dd className="text-right">{formatoImporte(r.importeOriginal, moneda)}</dd>
        <dt>Pagado anteriormente</dt>
        <dd className="text-right">{formatoImporte(r.pagadoAntes, moneda)}</dd>
        <dt className="font-semibold">Este pago</dt>
        <dd className={`text-right font-semibold ${colorMonto('cobrado', r.pagoActual)}`}>{formatoImporte(r.pagoActual, moneda)}</dd>
        <dt>Total pagado</dt>
        <dd className="text-right">{formatoImporte(r.totalPagado, moneda)}</dd>
        <dt className="font-semibold">Saldo pendiente</dt>
        <dd className={`text-right font-semibold ${colorMonto('pendiente', r.saldo)}`}>{formatoImporte(r.saldo, moneda)}</dd>
        <dt>Estado</dt>
        <dd className="text-right">{r.estado}</dd>
      </dl>
      <div className="mt-3 flex gap-2">
        <Boton
          variante="secundario"
          className="flex-1"
          disabled={pdf === 'generando' || !numeroCobro}
          onClick={async () => {
            setPdf('generando')
            try {
              const [{ crearComprobantePago }, { compartirODescargar }, negocio] = await Promise.all([
                import('../../lib/pdfPago'),
                import('../../lib/pdfDistribucion'),
                leerDatosNegocio(),
              ])
              await compartirODescargar(await crearComprobantePago({ ...r, numeroCobro }, negocio))
              setPdf('listo')
            } catch {
              setPdf('error')
            }
          }}
        >
          {pdf === 'generando' ? 'Generando…' : 'Comprobante PDF'}
        </Boton>
        <Boton variante="secundario" className="flex-1" onClick={alCerrar}>
          Cerrar
        </Boton>
      </div>
      {pdf === 'error' && <Mensaje tipo="error">No se pudo generar el comprobante.</Mensaje>}
    </section>
  )
}

/** Lista de cobros (pestaña Cobros de Ventas). */
export function ListaCobros() {
  const { usuario } = useAuth()
  const moneda = useMoneda()
  const permitido = puedeVerPagos(usuario)
  const { data, isLoading, error } = useCobros(undefined, permitido)
  if (!permitido) {
    return <ListaVacia>No tienes permiso para ver pagos y deudas.</ListaVacia>
  }
  return (
    <EstadoConsulta cargando={isLoading} error={error}>
      {(data ?? []).length === 0 ? (
        <ListaVacia>Todavía no hay cobros.</ListaVacia>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Lista de cobros">
          {(data ?? []).map((c) => {
            const venta = c.aplicacion_cobro[0]?.venta_id
            const contenido = (
              <>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900">{c.tiendas?.nombre}</span>
                  <span className="block text-sm text-slate-500">
                    {numeroDocumento('COB', c.numero)} · {formatoFecha(c.fecha)} · {c.medios_pago?.nombre}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`font-semibold ${c.estado === 'anulado' ? 'text-slate-400 line-through' : colorMonto('cobrado', c.monto)}`}>
                    {formatoImporte(c.monto, moneda)}
                  </span>
                  <span className="text-xs text-slate-500">
                    {c.estado === 'anulado' ? 'Anulado' : c.venta_contado_id ? 'Contado' : 'Pago de crédito'}
                  </span>
                </span>
              </>
            )
            return (
              <li key={c.id}>
                {venta ? (
                  <Link to={`/ventas/ventas/${venta}`} className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50">
                    {contenido}
                  </Link>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">{contenido}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </EstadoConsulta>
  )
}

/** Deuda de una tienda (RF-54): saldo total, ventas con saldo y últimos pagos. Solo para quien puede ver pagos. */
export function DeudaDeTienda({ tiendaId }: { tiendaId: string }) {
  const { usuario } = useAuth()
  const moneda = useMoneda()
  const permitido = puedeVerPagos(usuario)
  const ventas = useVentas(tiendaId)
  const cobros = useCobros(tiendaId, permitido)
  if (!permitido) return null

  const conSaldo = (ventas.data ?? []).filter((v) => v.estado === 'confirmada' && (v.ventas_estado_pago?.saldo ?? 0) > 0)
  const deuda = conSaldo.reduce((s, v) => s + (v.ventas_estado_pago?.saldo ?? 0), 0)
  const ultimos = (cobros.data ?? []).filter((c) => c.estado === 'confirmado').slice(0, 10)

  return (
    <Tarjeta titulo="Deuda y pagos">
      <EstadoConsulta cargando={ventas.isLoading} error={ventas.error}>
        <p className="text-sm text-slate-500">Saldo pendiente de esta tienda</p>
        <p className={`text-2xl font-bold ${colorMonto('pendiente', deuda) || 'text-slate-900'}`} aria-label="Deuda de la tienda">
          {formatoImporte(deuda, moneda)}
        </p>
        {conSaldo.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 text-sm" aria-label="Ventas con saldo">
            {conSaldo.map((v) => (
              <li key={v.id}>
                <Link to={`/ventas/ventas/${v.id}`} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <span className="block font-medium text-slate-900">{numeroDocumento('VEN', v.numero)}</span>
                    <span className="block text-slate-500">
                      {formatoFecha(v.confirmado_en ?? v.creado_en)} · Total {formatoImporte(v.total, moneda)}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className={`font-semibold ${colorMonto('pendiente', v.ventas_estado_pago?.saldo)}`}>{formatoImporte(v.ventas_estado_pago?.saldo ?? 0, moneda)}</span>
                    <InsigniaPago estado={v.ventas_estado_pago?.estado_pago} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
      <h3 className="mt-4 text-sm font-semibold text-slate-700">Últimos pagos</h3>
      <EstadoConsulta cargando={cobros.isLoading} error={cobros.error}>
        {ultimos.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay pagos de esta tienda.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" aria-label="Pagos de la tienda">
            {ultimos.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <span className="block font-medium text-slate-900">{numeroDocumento('COB', c.numero)}</span>
                  <span className="block text-slate-500">
                    {formatoFecha(c.fecha)} · {c.medios_pago?.nombre} · {c.venta_contado_id ? 'Contado' : 'Pago de crédito'}
                  </span>
                </span>
                <span className={`font-semibold ${colorMonto('cobrado', c.monto)}`}>{formatoImporte(c.monto, moneda)}</span>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
    </Tarjeta>
  )
}
