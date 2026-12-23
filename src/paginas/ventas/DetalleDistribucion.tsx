import { NotaDescuento } from './descuentos'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EnlaceBoton, EstadoConsulta, Tarjeta, Volver } from '../../componentes/ui'
import { leerDatosNegocio } from '../../datos/catalogos'
import { claves, useDistribucion, useMoneda, useVentaDeDistribucion } from '../../datos/consultas'
import { anularDistribucion, descartarBorrador, type DistribucionConLineas } from '../../datos/distribuciones'
import { useGuardar } from '../../datos/useGuardar'
import { formatoCantidad, formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { InsigniaEstado } from './comunes'

export function DetalleDistribucion() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useDistribucion(id)
  return (
    <section className="flex flex-col gap-4">
      <Volver to="/ventas" texto="Ventas" />
      <EstadoConsulta cargando={isLoading} error={error}>
        {data && <Contenido d={data} />}
      </EstadoConsulta>
    </section>
  )
}

function Contenido({ d }: { d: DistribucionConLineas }) {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const moneda = useMoneda()
  const propio = d.creado_por === usuario?.id

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <Encabezado titulo={numeroDocumento('DIS', d.numero)}>Distribución · {formatoFecha(d.confirmado_en ?? d.creado_en)}</Encabezado>
        <InsigniaEstado estado={d.estado} />
      </div>

      {d.estado === 'borrador' && (
        <Mensaje tipo="aviso">
          Borrador: todavía no cuenta como entrega. Revísalo y confírmalo para que la mercadería pase a la tienda.
        </Mensaje>
      )}
      {d.estado === 'anulada' && (
        <Mensaje tipo="aviso">
          Anulada el {formatoFecha(d.anulado_en)}. Motivo: {d.motivo_anulacion}
        </Mensaje>
      )}

      <div className="rounded-xl bg-marino-900 p-4 text-white">
        <p className="text-sm opacity-80">Tienda</p>
        <p className="text-2xl font-bold">{d.tiendas?.nombre}</p>
      </div>

      <Tarjeta titulo="Detalle">
        <ul className="divide-y divide-slate-100" aria-label="Detalle de la distribución">
          {d.detalle_distribucion.map((l) => (
            <li key={l.id} className="py-2">
              <div className="flex justify-between gap-2">
                <span className="font-medium text-slate-900">{l.productos?.nombre}</span>
                <span className="font-semibold">{formatoImporte(l.subtotal, moneda)}</span>
              </div>
              <p className="text-sm text-slate-500">
                {l.productos?.codigo} · {formatoCantidad(l.cantidad)} {l.productos?.unidad} × {formatoImporte(l.precio_unitario, moneda)}
              </p>
              <NotaDescuento lista={l.precio_lista} unitario={l.precio_unitario} cantidad={l.cantidad} moneda={moneda} />
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3">
          <span className="font-semibold">Total</span>
          <span className="text-2xl font-bold" aria-label="Total">
            {formatoImporte(d.total, moneda)}
          </span>
        </div>
        {d.observacion && <p className="mt-3 text-sm text-slate-600">Observación: {d.observacion}</p>}
      </Tarjeta>

      {d.estado !== 'borrador' && <VentaGenerada distribucionId={d.id} />}
      {d.estado === 'borrador' && (propio || admin) && <AccionesBorrador d={d} />}
      {d.estado === 'confirmada' && <BotonComprobante d={d} />}
      {d.estado === 'confirmada' && admin && <PanelAnular d={d} />}
    </>
  )
}

/** En tiendas que deben todo lo entregado, la distribución genera su venta (RF-49). */
function VentaGenerada({ distribucionId }: { distribucionId: string }) {
  const { data } = useVentaDeDistribucion(distribucionId)
  if (!data) return null
  return (
    <p className="text-sm text-slate-600">
      Esta entrega generó la venta{' '}
      <Link className="text-marino-700 underline" to={`/ventas/ventas/${data.id}`}>
        {numeroDocumento('VEN', data.numero)}
      </Link>
      {data.estado === 'anulada' && ' (anulada junto con la distribución)'}.
    </p>
  )
}

function AccionesBorrador({ d }: { d: DistribucionConLineas }) {
  const navegar = useNavigate()
  const descartar = useGuardar(() => descartarBorrador(d.id), [claves.distribuciones], 'Borrador descartado')
  const [seguro, setSeguro] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      {descartar.mensajeError && <Mensaje tipo="error">{descartar.mensajeError}</Mensaje>}
      <EnlaceBoton to={`/ventas/distribuciones/${d.id}/editar`}>Continuar y confirmar</EnlaceBoton>
      {!seguro ? (
        <Boton variante="peligro" onClick={() => setSeguro(true)}>
          Descartar borrador
        </Boton>
      ) : (
        <div className="flex gap-2">
          <Boton variante="secundario" className="flex-1" onClick={() => setSeguro(false)}>
            No
          </Boton>
          <Boton
            variante="peligro"
            className="flex-1"
            disabled={!descartar.puedeGuardar}
            onClick={() =>
              descartar.mutateAsync(undefined).then(
                () => navegar('/ventas', { replace: true }),
                () => {},
              )
            }
          >
            Sí, descartar
          </Boton>
        </div>
      )}
    </div>
  )
}

function BotonComprobante({ d }: { d: DistribucionConLineas }) {
  const [estado, setEstado] = useState<'listo' | 'generando' | 'error'>('listo')
  return (
    <div className="flex flex-col gap-2">
      <Boton
        variante="secundario"
        disabled={estado === 'generando'}
        onClick={async () => {
          setEstado('generando')
          try {
            const [{ crearComprobanteEntrega, compartirODescargar }, negocio] = await Promise.all([
              import('../../lib/pdfDistribucion'),
              leerDatosNegocio(),
            ])
            await compartirODescargar(await crearComprobanteEntrega(d, negocio))
            setEstado('listo')
          } catch {
            setEstado('error')
          }
        }}
      >
        {estado === 'generando' ? 'Generando…' : 'Comprobante PDF'}
      </Boton>
      {estado === 'error' && <Mensaje tipo="error">No se pudo generar el comprobante. Revisa la conexión e inténtalo de nuevo.</Mensaje>}
    </div>
  )
}

/** Anular (RF-17): solo el administrador, con motivo obligatorio. Revierte la mercadería en poder de la tienda. */
function PanelAnular({ d }: { d: DistribucionConLineas }) {
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const anular = useGuardar(
    (m: string) => anularDistribucion(d.id, m),
    [claves.distribuciones, claves.mercaderia, claves.ventas],
    'Distribución anulada',
  )
  if (!abierto) {
    return (
      <Boton variante="peligro" onClick={() => setAbierto(true)}>
        Anular distribución
      </Boton>
    )
  }
  return (
    <Tarjeta titulo="Anular distribución">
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
          Anular corrige un registro equivocado: la entrega deja de contar y, si generó una venta, esa venta también se anula. Si la tienda
          devolvió mercadería, eso se registra como devolución.
        </p>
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
