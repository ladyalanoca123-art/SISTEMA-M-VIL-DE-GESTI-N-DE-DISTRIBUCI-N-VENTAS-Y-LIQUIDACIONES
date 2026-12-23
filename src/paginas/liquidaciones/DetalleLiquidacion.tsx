import { useState } from 'react'
import { useParams } from 'react-router'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, Entrada, EstadoConsulta, Selector, Tarjeta, Volver, claseAccionPeligro } from '../../componentes/ui'
import { leerDatosNegocio } from '../../datos/catalogos'
import { claves, useCatalogo, useLiquidacion, useMoneda } from '../../datos/consultas'
import {
  anularLiquidacion,
  anularPagoEmpresa,
  cerrarLiquidacion,
  registrarPagoEmpresa,
  type LiquidacionCompleta,
  type PagoEmpresa,
} from '../../datos/liquidaciones'
import { useGuardar } from '../../datos/useGuardar'
import { formatoCantidad, formatoFecha, formatoImporte, leerImporte, numeroDocumento } from '../../lib/formato'
import { colorMonto } from '../../lib/montos'
import { crearPdfLiquidacion, resumenPorProducto } from '../../lib/pdfLiquidacion'
import { InsigniaLiquidacion } from './Liquidaciones'
import { TEXTO_BASE, textoGanancia, textoPeriodo } from './textos'

const INVALIDAR = [claves.liquidaciones, claves.ventas, claves.distribuciones]

export function DetalleLiquidacion() {
  const { id = '' } = useParams()
  const moneda = useMoneda()
  const { data: l, isLoading, error } = useLiquidacion(id)
  return (
    <section className="flex flex-col gap-4">
      <Volver to="/reportes/liquidaciones" texto="Liquidaciones" />
      <EstadoConsulta cargando={isLoading} error={error}>
        {l && (
          <>
            <div className="flex items-start justify-between gap-2">
              <Encabezado titulo={numeroDocumento('LIQ', l.numero)}>
                {l.proveedores?.nombre} · {textoPeriodo(l.desde, l.hasta)}
              </Encabezado>
              <InsigniaLiquidacion l={l} />
            </div>
            {l.estado === 'abierta' && (
              <Mensaje tipo="aviso">
                Revísala. Al cerrarla, sus ventas o entregas ya no se pueden anular y se pueden registrar pagos a la empresa.
              </Mensaje>
            )}
            {l.estado === 'anulada' && (
              <Mensaje tipo="aviso">Anulada: {l.motivo_anulacion}. Sus documentos quedaron libres para otra liquidación.</Mensaje>
            )}
            <Totales l={l} moneda={moneda} />
            <PorProducto l={l} moneda={moneda} />
            {l.estado === 'cerrada' && <PagosEmpresa l={l} moneda={moneda} />}
            {l.estado !== 'anulada' && <BotonPdf l={l} />}
            {l.estado === 'abierta' && <Cerrar id={l.id} />}
            {l.estado !== 'anulada' && <Anular l={l} />}
          </>
        )}
      </EstadoConsulta>
    </section>
  )
}

function Totales({ l, moneda }: { l: LiquidacionCompleta; moneda: string }) {
  const t = l.totales
  return (
    <Tarjeta titulo="Resumen">
      <p className="mb-2 text-sm text-slate-600">
        {TEXTO_BASE[l.base_calculo]} · {textoGanancia(l.tipo_ganancia, l.porcentaje_comision)} · {t?.lineas ?? 0} líneas
      </p>
      {l.observacion && <p className="mb-2 text-sm text-slate-600">Observación: {l.observacion}</p>}
      <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
        <dt className="text-slate-500">Monto base</dt>
        <dd className="text-right">{formatoImporte(t?.total_base, moneda)}</dd>
        <dt className="font-semibold">Para la empresa</dt>
        <dd className="text-right text-lg font-bold" aria-label="Para la empresa">
          {formatoImporte(t?.total_empresa, moneda)}
        </dd>
        <dt className="text-slate-500">Ganancia</dt>
        <dd className={`text-right font-semibold ${colorMonto('cobrado', t?.total_ganancia)}`} aria-label="Ganancia">
          {formatoImporte(t?.total_ganancia, moneda)}
        </dd>
        {l.estado === 'cerrada' && (
          <>
            <dt className="text-slate-500">Pagado a la empresa</dt>
            <dd className="text-right">{formatoImporte(t?.pagado, moneda)}</dd>
            <dt className="font-semibold">Saldo por pagar</dt>
            <dd className="text-right font-bold text-amber-700" aria-label="Saldo por pagar">
              {formatoImporte(t?.saldo, moneda)}
            </dd>
          </>
        )}
      </dl>
    </Tarjeta>
  )
}

function PorProducto({ l, moneda }: { l: LiquidacionCompleta; moneda: string }) {
  const filas = resumenPorProducto(l)
  const prefijo = l.base_calculo === 'entregado' ? 'DIS' : 'VEN'
  const documentos = [...new Set(l.detalle_liquidacion.map((x) => x.documento_numero))].sort((a, b) => a - b)
  return (
    <Tarjeta titulo="Por producto">
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full text-sm" aria-label="Liquidación por producto">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1 font-medium">Producto</th>
              <th className="py-1 text-right font-medium">Base</th>
              <th className="py-1 text-right font-medium">Empresa</th>
              <th className="py-1 text-right font-medium">Ganancia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filas.map((r) => (
              <tr key={r.producto_id}>
                <td className="py-2 pr-2">
                  <span className="block font-medium text-slate-900">{r.nombre}</span>
                  <span className="block text-xs text-slate-500">
                    {r.codigo} · {formatoCantidad(r.cantidad)} {r.unidad}
                  </span>
                </td>
                <td className="py-2 text-right">{formatoImporte(r.base, moneda)}</td>
                <td className="py-2 text-right">{formatoImporte(r.empresa, moneda)}</td>
                <td className={`py-2 text-right ${colorMonto('cobrado', r.ganancia)}`}>{formatoImporte(r.ganancia, moneda)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">Documentos incluidos: {documentos.map((n) => numeroDocumento(prefijo, n)).join(', ')}</p>
    </Tarjeta>
  )
}

function PagosEmpresa({ l, moneda }: { l: LiquidacionCompleta; moneda: string }) {
  const [registrando, setRegistrando] = useState(false)
  const saldo = l.totales?.saldo ?? 0
  return (
    <Tarjeta titulo="Pagos a la empresa">
      {l.pagos_empresa.length === 0 ? (
        <p className="text-sm text-slate-500">Todavía no hay pagos a la empresa.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm" aria-label="Pagos a la empresa">
          {l.pagos_empresa.map((p) => (
            <FilaPagoEmpresa key={p.id} p={p} moneda={moneda} />
          ))}
        </ul>
      )}
      {saldo > 0 && !registrando && (
        <Boton className="mt-3 w-full" onClick={() => setRegistrando(true)}>
          Registrar pago a la empresa
        </Boton>
      )}
      {registrando && <FormularioPagoEmpresa l={l} saldo={saldo} alTerminar={() => setRegistrando(false)} />}
    </Tarjeta>
  )
}

function FilaPagoEmpresa({ p, moneda }: { p: PagoEmpresa; moneda: string }) {
  const [anulando, setAnulando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const anular = useGuardar((m: string) => anularPagoEmpresa(p.id, m), INVALIDAR, 'Pago anulado')
  const anulado = p.estado === 'anulado'
  return (
    <li className="py-2">
      <div className="flex items-start justify-between gap-2">
        <span>
          <span className={`block font-medium ${anulado ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{formatoFecha(p.fecha)}</span>
          <span className="block text-slate-500">
            {p.medios_pago?.nombre}
            {p.referencia && ` · ${p.referencia}`}
          </span>
          {anulado && <span className="block text-slate-500">Anulado: {p.motivo_anulacion}</span>}
        </span>
        <span className={`font-semibold ${anulado ? 'text-slate-400 line-through' : ''}`}>{formatoImporte(p.monto, moneda)}</span>
      </div>
      {!anulado && !anulando && (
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

function FormularioPagoEmpresa({ l, saldo, alTerminar }: { l: LiquidacionCompleta; saldo: number; alTerminar: () => void }) {
  const moneda = useMoneda()
  const medios = useCatalogo('medios_pago')
  const activos = (medios.data ?? []).filter((m) => m.activo)
  const [clave] = useState(() => crypto.randomUUID())
  const [texto, setTexto] = useState('')
  const [medio, setMedio] = useState('')
  const [referencia, setReferencia] = useState('')
  const guardar = useGuardar(registrarPagoEmpresa, INVALIDAR, 'Pago registrado exitosamente')
  const monto = leerImporte(texto)
  const error =
    texto.trim() === ''
      ? undefined
      : !Number.isFinite(monto) || monto <= 0
        ? 'Escribe un monto mayor a cero.'
        : Math.abs(monto * 100 - Math.round(monto * 100)) > 1e-6
          ? 'Máximo 2 decimales.'
          : monto > saldo
            ? `No puede superar el saldo (${formatoImporte(saldo, moneda)}).`
            : undefined
  const listo = texto.trim() !== '' && !error && medio !== ''
  return (
    <form
      className="mt-3 flex flex-col gap-3 border-t border-slate-200 pt-3"
      aria-label="Registrar pago a la empresa"
      onSubmit={(e) => {
        e.preventDefault()
        if (!listo) return
        guardar.mutateAsync({ clave, liquidacionId: l.id, monto, medioPagoId: medio, referencia }).then(alTerminar, () => {})
      }}
    >
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Entrada
            etiqueta="Monto pagado a la empresa"
            inputMode="decimal"
            value={texto}
            error={error}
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
      <div className="flex gap-2">
        <Boton variante="secundario" className="flex-1" onClick={alTerminar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="guardar" className="flex-1" disabled={!listo || !guardar.puedeGuardar}>
          Confirmar pago
        </Boton>
      </div>
    </form>
  )
}

function BotonPdf({ l }: { l: LiquidacionCompleta }) {
  const [estado, setEstado] = useState<'listo' | 'generando' | 'error'>('listo')
  return (
    <div className="flex flex-col gap-1">
      <Boton
        variante="secundario"
        disabled={estado === 'generando'}
        onClick={async () => {
          setEstado('generando')
          try {
            const [{ compartirODescargar }, negocio] = await Promise.all([import('../../lib/pdfDistribucion'), leerDatosNegocio()])
            await compartirODescargar(await crearPdfLiquidacion(l, negocio))
            setEstado('listo')
          } catch {
            setEstado('error')
          }
        }}
      >
        {estado === 'generando' ? 'Generando…' : 'PDF de la liquidación'}
      </Boton>
      {estado === 'error' && <Mensaje tipo="error">No se pudo generar el PDF.</Mensaje>}
    </div>
  )
}

function Cerrar({ id }: { id: string }) {
  const [confirmando, setConfirmando] = useState(false)
  const cerrar = useGuardar(() => cerrarLiquidacion(id), INVALIDAR, 'Liquidación cerrada exitosamente')
  if (!confirmando) return <Boton onClick={() => setConfirmando(true)}>Cerrar liquidación</Boton>
  return (
    <Tarjeta titulo="¿Cerrar la liquidación?">
      <p className="text-sm text-slate-600">
        Después de cerrarla, sus documentos quedan bloqueados y podrás registrar los pagos a la empresa. Si hubo un error, se puede anular
        mientras no tenga pagos.
      </p>
      {cerrar.mensajeError && <Mensaje tipo="error">{cerrar.mensajeError}</Mensaje>}
      <div className="mt-3 flex gap-2">
        <Boton variante="secundario" className="flex-1" onClick={() => setConfirmando(false)}>
          Cancelar
        </Boton>
        <Boton
          variante="guardar"
          className="flex-1"
          disabled={!cerrar.puedeGuardar}
          onClick={() => cerrar.mutateAsync(undefined).catch(() => {})}
        >
          Sí, cerrar
        </Boton>
      </div>
    </Tarjeta>
  )
}

function Anular({ l }: { l: LiquidacionCompleta }) {
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const anular = useGuardar((m: string) => anularLiquidacion(l.id, m), INVALIDAR, 'Liquidación anulada')
  const conPagos = l.pagos_empresa.some((p) => p.estado === 'confirmado')
  if (!abierto) {
    return (
      <Boton variante="peligro" onClick={() => setAbierto(true)}>
        Anular liquidación
      </Boton>
    )
  }
  return (
    <Tarjeta titulo="Anular liquidación">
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
        <p className="text-sm text-slate-600">
          Sus documentos quedan libres para otra liquidación.
          {conPagos && ' Primero anula sus pagos a la empresa.'}
        </p>
        {anular.mensajeError && <Mensaje tipo="error">{anular.mensajeError}</Mensaje>}
        <AreaTexto etiqueta="Motivo (obligatorio)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <div className="flex gap-2">
          <Boton variante="secundario" className="flex-1" onClick={() => setAbierto(false)}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="peligro" className="flex-1" disabled={!anular.puedeGuardar || motivo.trim() === '' || conPagos}>
            Anular
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}
